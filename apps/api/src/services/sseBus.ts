import crypto from "node:crypto";
import type { Response } from "express";
import { USER_ROLES, WORKSPACES, type CrmSseEvent } from "@aivi/shared";
import { findUser, type AuthenticatedUser } from "../middleware/authJwt.js";
import { canViewAttendance, canViewLead } from "../middleware/rbac.js";
import { getPool } from "../db/pool.js";
import { AppError } from "../utils/errors.js";

interface SseClient {
  user: AuthenticatedUser;
  validUntil: number;
  res: Response;
  close: () => void;
}

interface TicketEntry {
  uid: string;
  expiresAt: number;
}

const clients = new Map<string, SseClient>();
const tickets = new Map<string, TicketEntry>();
const TICKET_TTL_MS = 30_000;
const HEARTBEAT_MS = 25_000;

/** Issue a single-use, 30s opaque ticket for native EventSource fallback. */
export function issueSseTicket(uid: string): string {
  const now = Date.now();
  for (const [k, v] of tickets) {
    if (v.expiresAt <= now) tickets.delete(k);
  }
  const ticket = crypto.randomBytes(24).toString("base64url");
  tickets.set(ticket, { uid, expiresAt: now + TICKET_TTL_MS });
  return ticket;
}

/** Consume and immediately invalidate a single-use SSE ticket. */
export function consumeSseTicket(ticket: string): { uid: string } | null {
  const entry = tickets.get(ticket);
  tickets.delete(ticket);
  if (!entry || entry.expiresAt <= Date.now()) return null;
  return { uid: entry.uid };
}

// Start renewal halfway through the lease, independently of transport pings.
// Neither a slow lookup nor a delayed timer extends the hard deadline.
const MAX_AGE_MS = 30_000;

async function loadUser(uid: string): Promise<AuthenticatedUser> {
  const row = await findUser(uid);
  if (!row || row.uid !== uid || row.is_active !== true || !USER_ROLES.includes(row.role) ||
      !Array.isArray(row.assigned_products) ||
      !Array.from(row.assigned_products).every(p => WORKSPACES.some(w => w === p))) {
    throw new AppError(403, "FORBIDDEN", "Access denied.");
  }
  const user = { uid, role: row.role, fullName: row.full_name, email: row.email,
    assignedProducts: row.assigned_products };
  if (!canViewAttendance(user, uid)) throw new AppError(403, "FORBIDDEN", "Access denied.");
  return user;
}

export async function registerSseClient(uid: string, res: Response): Promise<void> {
  const started = Date.now();
  const user = await loadUser(uid);
  if (res.writableEnded || res.destroyed) return;
  if (Date.now() >= started + MAX_AGE_MS) throw new AppError(503, "SERVICE_UNAVAILABLE", "Retry later.");
  const id = crypto.randomUUID();
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  const close = () => {
    clearInterval(heartbeat);
    clearInterval(renewal);
    clients.delete(id);
    if (!res.writableEnded && !res.destroyed) res.end();
  };
  const client = { user, validUntil: started + MAX_AGE_MS, res, close };
  let refreshing = false;
  const renewal = setInterval(async () => {
    const time = Date.now();
    if (time >= client.validUntil || res.writableEnded || res.destroyed) return close();
    if (refreshing) return;
    refreshing = true;
    try {
      const fresh = await loadUser(uid);
      if (!clients.has(id)) return;
      if (Date.now() >= client.validUntil) return close();
      client.user = fresh;
      client.validUntil = time + MAX_AGE_MS;
    } catch { close(); } finally { refreshing = false; }
  }, MAX_AGE_MS / 2);
  renewal.unref();
  const heartbeat = setInterval(() => {
    if (Date.now() >= client.validUntil || res.writableEnded || res.destroyed) return close();
    try { res.write(": ping\n\n"); } catch { close(); }
  }, HEARTBEAT_MS);
  heartbeat.unref();
  clients.set(id, client);
  res.once("close", close);
  res.once("error", close);
  res.write(": connected\n\n");
}

export async function broadcastSseEvent(event: CrmSseEvent): Promise<void> {
  if (!clients.size) return;
  const recipients = [...clients.keys()];
  let lead;
  if (event.type !== "attendance.updated") {
    if (event.type !== "account.stage_changed" && event.type !== "call.logged") return;
    // One current lead lookup per broadcast, including webhook calls. A rep
    // credit or an old event payload alone does not establish visibility.
    try {
      const result = await getPool().query(
        `SELECT workspace, stage, assigned_rep_uid, archived_at, version FROM crm_accounts
         WHERE account_id = $1 AND archived_at IS NULL`, [event.accountId]
      );
      lead = result.rows[0];
      if (!lead || lead.workspace !== event.workspace || lead.archived_at !== null) return;
      if (event.type === "account.stage_changed" && (lead.version !== event.version ||
          lead.stage !== event.toStage || lead.assigned_rep_uid !== event.assignedRepUid)) return;
    } catch { return; } // Already committed. Drop unverifiable notifications.
  }
  const payload = `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
  for (const id of recipients) {
    const client = clients.get(id);
    if (!client) continue;
    if (Date.now() >= client.validUntil || client.res.writableEnded || client.res.destroyed) {
      client.close();
      continue;
    }
    const allowed = event.type === "attendance.updated"
      ? canViewAttendance(client.user, event.uid)
      : canViewLead(client.user, lead);
    if (allowed) {
      try { client.res.write(payload); } catch { client.close(); }
    }
  }
}

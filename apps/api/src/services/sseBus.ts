import crypto from "node:crypto";
import type { Response } from "express";
import type { CrmSseEvent, UserRole } from "@aivi/shared";

interface SseClient {
  id: string;
  uid: string;
  role: UserRole;
  res: Response;
  heartbeat: NodeJS.Timeout;
}

interface TicketEntry {
  uid: string;
  role: UserRole;
  expiresAt: number;
}

const clients = new Map<string, SseClient>();
const tickets = new Map<string, TicketEntry>();
const TICKET_TTL_MS = 30_000;
const HEARTBEAT_MS = 25_000;

/** Issue a single-use, 30s opaque ticket for native EventSource fallback. */
export function issueSseTicket(uid: string, role: UserRole): string {
  const now = Date.now();
  for (const [k, v] of tickets) {
    if (v.expiresAt <= now) tickets.delete(k);
  }
  const ticket = crypto.randomBytes(24).toString("base64url");
  tickets.set(ticket, { uid, role, expiresAt: now + TICKET_TTL_MS });
  return ticket;
}

/** Consume and immediately invalidate a single-use SSE ticket. */
export function consumeSseTicket(ticket: string): { uid: string; role: UserRole } | null {
  const entry = tickets.get(ticket);
  tickets.delete(ticket);
  if (!entry || entry.expiresAt <= Date.now()) return null;
  return { uid: entry.uid, role: entry.role };
}

export function registerSseClient(uid: string, role: UserRole, res: Response): string {
  const id = crypto.randomUUID();
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache, no-transform");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders?.();

  res.write(`: connected\n\n`);
  const heartbeat = setInterval(() => {
    if (!res.writableEnded) res.write(`: ping\n\n`);
  }, HEARTBEAT_MS);
  heartbeat.unref?.();

  clients.set(id, { id, uid, role, res, heartbeat });

  res.on("close", () => {
    clearInterval(heartbeat);
    clients.delete(id);
  });

  return id;
}

function canReceiveEvent(client: SseClient, event: CrmSseEvent): boolean {
  if (client.role === "super_admin" || client.role === "admin") return true;
  if (event.type === "attendance.updated") return event.uid === client.uid;
  if (event.type === "call.logged") return event.repUid === client.uid;
  if (event.type === "account.stage_changed") {
    return (
      event.assignedRepUid === null ||
      event.assignedRepUid === client.uid ||
      event.toStage === 1
    );
  }
  return false;
}

export function broadcastSseEvent(event: CrmSseEvent): void {
  const payload = `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
  for (const client of clients.values()) {
    if (!client.res.writableEnded && canReceiveEvent(client, event)) {
      client.res.write(payload);
    }
  }
}

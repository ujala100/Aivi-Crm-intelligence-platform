import { Router } from "express";
import { accountIdParamSchema, createCallLogSchema } from "@aivi/shared";
import { withTransaction } from "../db/pool.js";
import { canLogCall, canViewLead } from "../middleware/rbac.js";
import { requireFirebaseAuth } from "../middleware/authJwt.js";
import { broadcastSseEvent } from "../services/sseBus.js";
import { AppError, sendSuccess } from "../utils/errors.js";

/**
 * Owner: Adnan (Backend Core & Database Lead; Partner/Backup: Tamaghna)
 * Immutable append-only call/DM/email/whatsapp/meeting logs.
 */
export const callsRouter = Router({ mergeParams: true });
callsRouter.use(requireFirebaseAuth);

// GET /api/crm/accounts/:id/calls
callsRouter.get("/", async (req, res, next) => {
  try {
    const user = res.locals.user!;
    const accountId = accountIdParamSchema.parse((req.params as { id?: string }).id);

    const calls = await withTransaction(async client => {
      const { rows: [acc] } = await client.query(
        `SELECT workspace, stage, assigned_rep_uid, archived_at FROM crm_accounts
         WHERE account_id = $1 AND archived_at IS NULL FOR SHARE`, [accountId]
      );
      if (!acc) throw new AppError(404, "NOT_FOUND", "Account not found.");
      if (!canViewLead(user, acc)) throw new AppError(403, "FORBIDDEN", "Access denied.");
      const callsRes = await client.query(
        `SELECT id, account_id, workspace, rep_uid, contact_name, phone_dialed,
              provider, external_call_id, direction, channel, outcome,
              duration_sec, recording_url, notes, next_callback_at,
              source, created_at
         FROM crm_call_logs
         WHERE account_id = $1 AND workspace = $2
         ORDER BY created_at DESC`,
        [accountId, acc.workspace]
      );
      return callsRes.rows;
    });
    sendSuccess(res, { calls });
  } catch (err) {
    next(err);
  }
});

// POST /api/crm/accounts/:id/calls
callsRouter.post("/", async (req, res, next) => {
  try {
    const user = res.locals.user!;
    const accountId = accountIdParamSchema.parse((req.params as { id?: string }).id);
    const body = createCallLogSchema.parse(req.body);
    const rawIdemKey = req.header("idempotency-key")?.trim();
    if (rawIdemKey !== undefined && (!rawIdemKey || rawIdemKey.length > 200)) {
      throw new AppError(422, "VALIDATION_ERROR", "Invalid request key.");
    }
    const idempotencyKey = rawIdemKey ? `manual:${user.uid}:${rawIdemKey}` : null;

    const txResult = await withTransaction(async (client) => {
      // Serialize account activity updates without a shared-to-exclusive
      // lock upgrade deadlock on simultaneous retries.
      const { rows: [acc] } = await client.query(
        `SELECT workspace, stage, assigned_rep_uid, archived_at FROM crm_accounts
         WHERE account_id = $1 AND archived_at IS NULL FOR UPDATE`, [accountId]
      );
      if (!acc) throw new AppError(404, "NOT_FOUND", "Account not found.");
      if (!canLogCall(user, acc)) throw new AppError(403, "FORBIDDEN", "Access denied.");

      const values = [
        accountId, acc.workspace, user.uid, body.contact_name ?? null, body.phone_dialed ?? null,
        body.direction, body.channel, body.outcome, body.duration_sec, body.recording_url ?? null,
        body.notes ?? null, body.next_callback_at ?? null, idempotencyKey
      ];
      const inserted = await client.query(
        `INSERT INTO crm_call_logs (
           account_id, workspace, rep_uid, contact_name, phone_dialed,
           provider, direction, channel, outcome, duration_sec,
           recording_url, notes, next_callback_at, source, idempotency_key
         ) VALUES (
           $1, $2, $3, $4, $5,
           'manual', $6, $7, $8, $9,
           $10, $11, $12, 'manual', $13
         ) ON CONFLICT (idempotency_key) DO NOTHING RETURNING *`,
        values
      );
      if (!inserted.rows.length) {
        // A fresh READ COMMITTED statement sees the winner even after waiting
        // on a concurrent unique insert. Compare timestamps in PostgreSQL.
        const replay = await client.query(
          `SELECT * FROM crm_call_logs WHERE idempotency_key = $13
             AND account_id = $1 AND workspace = $2 AND rep_uid = $3
             AND provider = 'manual' AND source = 'manual'
             AND contact_name IS NOT DISTINCT FROM $4::text
             AND phone_dialed IS NOT DISTINCT FROM $5::text
             AND direction = $6 AND channel = $7 AND outcome = $8 AND duration_sec = $9
             AND recording_url IS NOT DISTINCT FROM $10::text
             AND notes IS NOT DISTINCT FROM $11::text
             AND next_callback_at IS NOT DISTINCT FROM $12::timestamptz`,
          values
        );
        if (!replay.rows.length) throw new AppError(409, "IDEMPOTENCY_CONFLICT", "Request key conflict.");
        return { call: replay.rows[0], duplicate: true, workspace: acc.workspace };
      }

      // Update account activity timestamp (and callback if supplied)
      await client.query(
        `UPDATE crm_accounts
         SET last_activity_at = NOW(),
             next_callback_at = CASE WHEN $2::timestamptz IS NOT NULL THEN $2::timestamptz ELSE next_callback_at END
         WHERE account_id = $1`,
        [accountId, body.next_callback_at ?? null]
      );

      return { call: inserted.rows[0], duplicate: false, workspace: acc.workspace };
    });

    if (!txResult.duplicate) {
      await broadcastSseEvent({
        type: "call.logged",
        workspace: txResult.workspace,
        accountId,
        repUid: user.uid,
        source: "manual",
        durationSec: body.duration_sec,
        timestamp: new Date().toISOString()
      });
    }

    sendSuccess(
      res,
      { call: txResult.call, duplicate: txResult.duplicate },
      txResult.duplicate ? 200 : 201
    );
  } catch (err) {
    next(err);
  }
});

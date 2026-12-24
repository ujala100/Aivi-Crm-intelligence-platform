import { Router } from "express";
import { accountIdParamSchema, createCallLogSchema, type Workspace } from "@aivi/shared";
import { getPool, withTransaction } from "../db/pool.js";
import { requireFirebaseAuth } from "../middleware/authJwt.js";
import { broadcastSseEvent } from "../services/sseBus.js";
import { assertCanAccessAccount } from "../services/stageBlueprint.js";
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

    const accRes = await getPool().query<{
      workspace: Workspace;
      stage: number;
      assigned_rep_uid: string | null;
    }>(
      `SELECT workspace, stage, assigned_rep_uid
       FROM crm_accounts
       WHERE account_id = $1 AND archived_at IS NULL`,
      [accountId]
    );
    const acc = accRes.rows[0];
    if (!acc) {
      throw new AppError(404, "NOT_FOUND", "Account not found.");
    }
    assertCanAccessAccount(acc, user);
    if (user.role !== "super_admin" && !user.assignedProducts.includes(acc.workspace)) {
      throw new AppError(403, "FORBIDDEN", `You do not have access to the '${acc.workspace}' workspace.`);
    }

    const callsRes = await getPool().query(
      `SELECT id, account_id, workspace, rep_uid, contact_name, phone_dialed,
              provider, external_call_id, direction, channel, outcome,
              duration_sec, recording_url, notes, next_callback_at,
              source, created_at
       FROM crm_call_logs
       WHERE account_id = $1
       ORDER BY created_at DESC`,
      [accountId]
    );

    sendSuccess(res, { calls: callsRes.rows });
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
    const idempotencyKey =
      rawIdemKey && rawIdemKey.length <= 200 ? `manual:${user.uid}:${rawIdemKey}` : null;

    const txResult = await withTransaction(async (client) => {
      const accRes = await client.query<{
        workspace: Workspace;
        stage: number;
        assigned_rep_uid: string | null;
      }>(
        `SELECT workspace, stage, assigned_rep_uid
         FROM crm_accounts
         WHERE account_id = $1 AND archived_at IS NULL
         FOR SHARE`,
        [accountId]
      );
      const acc = accRes.rows[0];
      if (!acc) {
        throw new AppError(404, "NOT_FOUND", "Account not found.");
      }
      assertCanAccessAccount(acc, user);
      if (user.role !== "super_admin" && !user.assignedProducts.includes(acc.workspace)) {
        throw new AppError(403, "FORBIDDEN", `You do not have access to the '${acc.workspace}' workspace.`);
      }

      // Idempotency shortcut for retried requests
      if (idempotencyKey) {
        const dup = await client.query(
          `SELECT * FROM crm_call_logs WHERE idempotency_key = $1`,
          [idempotencyKey]
        );
        if (dup.rows[0]) {
          return { call: dup.rows[0], duplicate: true, workspace: acc.workspace };
        }
      }

      const inserted = await client.query(
        `INSERT INTO crm_call_logs (
           account_id, workspace, rep_uid, contact_name, phone_dialed,
           provider, direction, channel, outcome, duration_sec,
           recording_url, notes, next_callback_at, source, idempotency_key
         ) VALUES (
           $1, $2, $3, $4, $5,
           'manual', $6, $7, $8, $9,
           $10, $11, $12, 'manual', $13
         ) RETURNING *`,
        [
          accountId,
          acc.workspace,
          user.uid,
          body.contact_name ?? null,
          body.phone_dialed ?? null,
          body.direction,
          body.channel,
          body.outcome,
          body.duration_sec,
          body.recording_url ?? null,
          body.notes ?? null,
          body.next_callback_at ?? null,
          idempotencyKey
        ]
      );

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
      broadcastSseEvent({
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

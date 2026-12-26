import { Router } from "express";
import { dialerWebhookPayloadSchema, isTerminalDialerEvent } from "@aivi/shared";
import { standardApiLimiter } from "../middleware/rateLimit.js";
import { requireRoles } from "../middleware/rbac.js";


import { getEnv } from "../config/env.js";
import { getPool, withTransaction } from "../db/pool.js";
import { requireFirebaseAuth } from "../middleware/authJwt.js";
import { verifyWebhookSignature } from "../middleware/hmacVerifier.js";
import { webhookLimiter } from "../middleware/rateLimit.js";
import { decryptSecret } from "../services/cryptoSecrets.js";
import { broadcastSseEvent } from "../services/sseBus.js";
import { AppError, sendSuccess } from "../utils/errors.js";
import { buildWebhookIdempotencyKey, normalizePhone } from "../utils/normalize.js";

const SECRET_KEY = "dialer.webhook_secret";

export const webhooksRouter = Router();

async function loadSecret(): Promise<string> {
  const { rows } = await getPool().query(
    "SELECT config_value FROM crm_config WHERE config_key = $1 AND is_secret",
    [SECRET_KEY]
  );
  if (!rows[0]) throw new AppError(503, "SERVICE_UNAVAILABLE", "Dialer is not configured.");
  return decryptSecret(rows[0].config_value, getEnv().CONFIG_ENCRYPTION_KEY, SECRET_KEY);
}

function parseJson(raw: Buffer): unknown {
  try {
    return JSON.parse(raw.toString("utf8"));
  } catch {
    return null;
  }
}

webhooksRouter.post("/dialer", webhookLimiter, async (req, res, next) => {
  try {
    const rawBody: Buffer = res.locals.rawBody ?? Buffer.alloc(0);
    const signature = req.get("x-aivi-signature");

    // 1. Verify before trusting anything in the body
    const check = verifyWebhookSignature({
      rawBody,
      signatureHeader: signature,
      timestampHeader: req.get("x-aivi-timestamp"),
      secret: await loadSecret(),
      replayWindowSec: getEnv().WEBHOOK_REPLAY_WINDOW_SEC
    });

    if (!check.valid) {
      await getPool().query(
        `INSERT INTO crm_webhook_logs
           (provider, event_type, payload, signature_header, signature_valid,
            replay_check_passed, status, error_message)
         VALUES ('unknown', 'unknown', '{}', $1, FALSE, $2, 'ignored', $3)`,
        [signature?.slice(0, 200) ?? null, check.replayCheckPassed, check.reason]
      );
      throw new AppError(401, "UNAUTHORIZED", "Webhook verification failed.");
    }

    // 2. Validate the payload
    const parsed = dialerWebhookPayloadSchema.safeParse(parseJson(rawBody));
    if (!parsed.success) throw new AppError(400, "VALIDATION_ERROR", "Invalid webhook payload.");

    const p = parsed.data;
    const key = buildWebhookIdempotencyKey(p.provider, p.external_call_id, p.event_type);
    const logValues = [p.provider, p.event_type, p.external_call_id, key, JSON.stringify(p), signature];

    try {
      const result = await withTransaction(async (db) => {
        // 3. Claim the event. No row returned means it is a duplicate.
        const log = await db.query(
          `INSERT INTO crm_webhook_logs
             (provider, event_type, external_call_id, idempotency_key, payload,
              signature_header, signature_valid, replay_check_passed)
           VALUES ($1, $2, $3, $4, $5, $6, TRUE, TRUE)
           ON CONFLICT (idempotency_key) DO UPDATE SET status = 'received'
             WHERE crm_webhook_logs.status = 'failed'
           RETURNING id`,
          logValues
        );
        if (!log.rows[0]) return { status: "duplicate" as const };

        const finish = (status: "processed" | "needs_triage", note: string | null = null) =>
          db.query(
            `UPDATE crm_webhook_logs
                SET status = $2, needs_triage = $3, error_message = $4, processed_at = NOW()
              WHERE id = $1`,
            [log.rows[0].id, status, status === "needs_triage", note]
          );

        // 4. Ringing and answered are only logged
        if (!isTerminalDialerEvent(p.event_type)) {
          await finish("processed");
          return { status: "processed" as const };
        }

        // 5. The lead is the caller for inbound, the number dialled for outbound
        const leadPhone = p.direction === "inbound" ? p.from_phone : p.to_phone;
        const accounts = await db.query(
          `SELECT account_id, workspace FROM crm_accounts
            WHERE phone_normalized = $1 AND archived_at IS NULL LIMIT 2`,
          [normalizePhone(leadPhone)]
        );
        const reps = await db.query(
          `SELECT uid FROM crm_users
            WHERE is_active AND (dialer_agent_id = $1 OR uid = $1) LIMIT 2`,
          [p.rep_uid ?? null]
        );
        if (accounts.rows.length !== 1 || reps.rows.length !== 1) {
          await finish("needs_triage", "Lead or rep could not be matched to exactly one record.");
          return { status: "needs_triage" as const };
        }

        const { account_id, workspace } = accounts.rows[0];
        const repUid: string = reps.rows[0].uid;

        // 6. One call = one call log
        const call = await db.query(
          `INSERT INTO crm_call_logs
             (account_id, workspace, rep_uid, phone_dialed, provider, external_call_id,
              direction, outcome, duration_sec, recording_url, source, idempotency_key)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'dialer_webhook',$11)
           ON CONFLICT (idempotency_key) DO NOTHING
           RETURNING id`,
          [account_id, workspace, repUid, leadPhone, p.provider, p.external_call_id,
           p.direction, p.status, p.duration_sec, p.recording_url ?? null,
           `dialer:${p.provider.toLowerCase()}:${p.external_call_id}`]
        );

        await finish("processed");
        if (!call.rows[0]) return { status: "processed" as const };

        await db.query(
          `UPDATE crm_accounts SET last_activity_at = NOW(), version = version + 1
            WHERE account_id = $1`,
          [account_id]
        );
        return {
          status: "processed" as const,
          event: {
            type: "call.logged" as const,
            workspace,
            accountId: Number(account_id),
            repUid,
            source: "dialer_webhook" as const,
            durationSec: p.duration_sec,
            timestamp: p.timestamp
          }
        };
      });

      // 7. Update screens only after the data is saved
      if ("event" in result && result.event) broadcastSseEvent(result.event);
      sendSuccess(res, { status: result.status });
    } catch (err) {
      // Keep a record of the failure so the provider's retry can process it again
      await getPool().query(
        `INSERT INTO crm_webhook_logs
           (provider, event_type, external_call_id, idempotency_key, payload,
            signature_header, signature_valid, replay_check_passed, status, error_message)
         VALUES ($1, $2, $3, $4, $5, $6, TRUE, TRUE, 'failed', 'Processing error')
         ON CONFLICT (idempotency_key) DO NOTHING`,
        logValues
      );
      throw err;
    }
  } catch (err) {
    next(err);
  }
});

webhooksRouter.get(
  "/logs",
  standardApiLimiter,
  requireFirebaseAuth,
  requireRoles("super_admin", "admin"),
  async (req, res, next) => {
    try {
      const page = Math.max(1, Math.floor(Number(req.query.page)) || 1);
      const pageSize = 50;
      const triageOnly = req.query.needs_triage === "true";

      const { rows } = await getPool().query(
        `SELECT id, provider, event_type, external_call_id, payload, status,
                needs_triage, signature_valid, error_message, received_at, processed_at
           FROM crm_webhook_logs
          WHERE ($1::boolean = FALSE OR needs_triage)
          ORDER BY received_at DESC, id DESC
          LIMIT $2 OFFSET $3`,
        [triageOnly, pageSize, (page - 1) * pageSize]
      );
      sendSuccess(res, { items: rows, page, pageSize });
    } catch (err) {
      next(err);
    }
  }
);
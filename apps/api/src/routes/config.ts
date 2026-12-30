import { Router } from "express";
import { z } from "zod";
import { getEnv } from "../config/env.js";
import { getPool, withTransaction } from "../db/pool.js";
import { requireFirebaseAuth } from "../middleware/authJwt.js";
import { sensitiveActionLimiter } from "../middleware/rateLimit.js";
import { requireRoles } from "../middleware/rbac.js";
import { encryptSecret } from "../services/cryptoSecrets.js";
import { sendSuccess } from "../utils/errors.js";

const SECRET_KEY = "dialer.webhook_secret";
const bodySchema = z.object({ secret: z.string().trim().min(32).max(256) });

export const configRouter = Router();
configRouter.use(requireFirebaseAuth, requireRoles("super_admin", "admin"));

configRouter.get("/dialer", async (req, res, next) => {
  try {
    const { rows } = await getPool().query(
      "SELECT updated_at FROM crm_config WHERE config_key = $1 AND is_secret",
      [SECRET_KEY]
    );
    sendSuccess(res, {
      receiverUrl: `${req.protocol}://${req.get("host")}/api/crm/webhooks/dialer`,
      configured: rows.length > 0,
      secret: rows.length > 0 ? "********" : null,
      updatedAt: rows[0]?.updated_at ?? null
    });
  } catch (err) {
    next(err);
  }
});

configRouter.put("/dialer", sensitiveActionLimiter, async (req, res, next) => {
  try {
    const { secret } = bodySchema.parse(req.body);
    const envelope = encryptSecret(secret, getEnv().CONFIG_ENCRYPTION_KEY, SECRET_KEY);
    const uid = res.locals.user!.uid;

    await withTransaction(async (db) => {
      await db.query(
        `INSERT INTO crm_config (config_key, config_value, is_secret, updated_by_uid)
         VALUES ($1, $2, TRUE, $3)
         ON CONFLICT (config_key) DO UPDATE
           SET config_value = $2, is_secret = TRUE, updated_by_uid = $3`,
        [SECRET_KEY, envelope, uid]
      );
      await db.query(
        `INSERT INTO crm_activity_logs (actor_uid, action_type)
         VALUES ($1, 'dialer_secret_rotated')`,
        [uid]
      );
    });

    sendSuccess(res, { configured: true, secret: "********" });
  } catch (err) {
    next(err);
  }
});
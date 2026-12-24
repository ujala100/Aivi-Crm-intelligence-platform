import { Router } from "express";
import { getPool } from "../db/pool.js";
import { requireFirebaseAuth } from "../middleware/authJwt.js";
import { requireRoles } from "../middleware/rbac.js";
import { sendSuccess } from "../utils/errors.js";

export const healthRouter = Router();

/** Public liveness & DB connectivity check. */
healthRouter.get("/", async (_req, res) => {
  try {
    await getPool().query("SELECT 1");
    sendSuccess(res, { status: "ok", db: "connected", uptimeSec: Math.round(process.uptime()) });
  } catch {
    res.status(503).json({
      ok: false,
      error: {
        code: "SERVICE_UNAVAILABLE",
        message: "Database connectivity check failed.",
        requestId: String(res.locals.requestId ?? "unknown")
      }
    });
  }
});

/** Admin-only data integrity report (Owner: Adnan). */
healthRouter.get(
  "/integrity",
  requireFirebaseAuth,
  requireRoles("super_admin", "admin"),
  async (_req, res, next) => {
    try {
      const [dupPhones, dupDomains, inactiveOwners, stageCounts] = await Promise.all([
        getPool().query<{ workspace: string; phone_normalized: string; count: string }>(
          `SELECT workspace, phone_normalized, COUNT(*)::text AS count
           FROM crm_accounts
           WHERE archived_at IS NULL AND phone_normalized IS NOT NULL
           GROUP BY workspace, phone_normalized
           HAVING COUNT(*) > 1
           LIMIT 50`
        ),
        getPool().query<{ workspace: string; website_domain: string; count: string }>(
          `SELECT workspace, website_domain, COUNT(*)::text AS count
           FROM crm_accounts
           WHERE archived_at IS NULL AND website_domain IS NOT NULL
           GROUP BY workspace, website_domain
           HAVING COUNT(*) > 1
           LIMIT 50`
        ),
        getPool().query<{ count: string }>(
          `SELECT COUNT(*)::text AS count
           FROM crm_accounts a
           JOIN crm_users u ON u.uid = a.assigned_rep_uid
           WHERE a.archived_at IS NULL AND u.is_active = FALSE`
        ),
        getPool().query<{ workspace: string; stage: number; count: string }>(
          `SELECT workspace, stage, COUNT(*)::text AS count
           FROM crm_accounts
           WHERE archived_at IS NULL
           GROUP BY workspace, stage
           ORDER BY workspace, stage`
        )
      ]);

      sendSuccess(res, {
        duplicatePhones: dupPhones.rows,
        duplicateDomains: dupDomains.rows,
        accountsWithInactiveOwner: Number(inactiveOwners.rows[0]?.count ?? 0),
        activeStageCounts: stageCounts.rows
      });
    } catch (err) {
      next(err);
    }
  }
);

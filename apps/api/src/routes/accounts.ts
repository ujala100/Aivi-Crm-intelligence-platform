import crypto from "node:crypto";
import { Router } from "express";
import {
  PRICING_SLABS,
  STAGES,
  accountIdParamSchema,
  accountsQuerySchema,
  bulkAssignSchema,
  createAccountSchema,
  importAccountsSchema,
  mapLegacyStage,
  reclaimStalledSchema,
  transitionStageSchema,
  updateAccountSchema,
  workspaceSchema,
  type StageCode,
  type Workspace
} from "@aivi/shared";
import { getPool, withTransaction } from "../db/pool.js";
import { requireFirebaseAuth, type AuthenticatedUser } from "../middleware/authJwt.js";
import { canAccessWorkspace, canAttemptTransition, canClaimOpenPoolLead, canEditLead, canViewLead, requireRoles } from "../middleware/rbac.js";
import { broadcastSseEvent } from "../services/sseBus.js";
import {
  appendAssociateScope,
  evaluateStageTransition,
  type LockedAccountSnapshot
} from "../services/stageBlueprint.js";
import { buildCsvRow } from "../utils/csvEscape.js";
import { AppError, sendSuccess } from "../utils/errors.js";
import { normalizeDomain, normalizePhone } from "../utils/normalize.js";

/**
 * Owner: Adnan (Backend Core & Database Lead; Partner/Backup: Tamaghna)
 * Full implementation of FRD §2 account & pipeline endpoints.
 */
export const accountsRouter = Router();
accountsRouter.use(requireFirebaseAuth);

const SORT_SQL_ALLOWLIST = {
  last_activity_desc: "last_activity_at DESC, account_id DESC",
  created_desc: "created_at DESC, account_id DESC",
  deal_value_desc: "deal_value_inr DESC, account_id DESC",
  next_callback_asc: "next_callback_at ASC NULLS LAST, account_id DESC"
} as const;

function assertWorkspaceAccess(user: AuthenticatedUser, workspace: Workspace): void {
  if (!canAccessWorkspace(user, workspace)) {
    throw new AppError(
      403,
      "FORBIDDEN",
      `You do not have access to the '${workspace}' workspace.`
    );
  }
}

function getDefaultPricingSlab(workspace: Workspace): string {
  const slabs = PRICING_SLABS[workspace];
  return slabs.find((s) => s.isDefault)?.key ?? slabs[0]?.key ?? "custom";
}

function buildFilterClause(
  user: AuthenticatedUser,
  query: {
    workspace: Workspace;
    stage?: string;
    q?: string;
    assigned_rep_uid?: string;
    rotting?: "true" | "false";
    callback_due?: "overdue" | "today" | "upcoming";
  },
  includeStageFilter = true
): { whereSql: string; params: unknown[] } {
  const conditions: string[] = ["workspace = $1", "archived_at IS NULL"];
  const params: unknown[] = [query.workspace];

  appendAssociateScope(conditions, params, user);

  if (includeStageFilter && query.stage) {
    const parsedStages = query.stage
      .split(",")
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 0 && n <= 10);
    if (parsedStages.length > 0) {
      params.push(parsedStages);
      conditions.push(`stage = ANY($${params.length}::smallint[])`);
    }
  }

  if (query.assigned_rep_uid) {
    if (query.assigned_rep_uid === "unassigned") {
      conditions.push("assigned_rep_uid IS NULL");
    } else {
      params.push(query.assigned_rep_uid);
      conditions.push(`assigned_rep_uid = $${params.length}`);
    }
  }

  if (query.rotting === "true") {
    conditions.push("stage BETWEEN 1 AND 9");
    conditions.push("last_activity_at < NOW() - INTERVAL '7 days'");
  }

  if (query.callback_due === "overdue") {
    conditions.push("next_callback_at IS NOT NULL AND next_callback_at < NOW()");
  } else if (query.callback_due === "today") {
    conditions.push(
      "next_callback_at IS NOT NULL AND (next_callback_at AT TIME ZONE 'Asia/Kolkata')::date = (NOW() AT TIME ZONE 'Asia/Kolkata')::date"
    );
  } else if (query.callback_due === "upcoming") {
    conditions.push("next_callback_at IS NOT NULL AND next_callback_at > NOW()");
  }

  // Architecture §4: engage pg_trgm search cleanly at >= 3 chars
  const trimmedQ = (query.q ?? "").trim();
  if (trimmedQ.length >= 3) {
    params.push(`%${trimmedQ}%`);
    const idx = params.length;
    conditions.push(
      `(name ILIKE $${idx} OR primary_email ILIKE $${idx} OR phone_normalized ILIKE $${idx} OR website_domain ILIKE $${idx})`
    );
  }

  return {
    whereSql: conditions.join(" AND "),
    params
  };
}

// -----------------------------------------------------------------------------
// 1. GET /api/crm/accounts/stage-counts (must be mounted before /:id)
// -----------------------------------------------------------------------------
accountsRouter.get("/stage-counts", async (req, res, next) => {
  try {
    const user = res.locals.user!;
    const query = accountsQuerySchema.parse(req.query);
    assertWorkspaceAccess(user, query.workspace);

    const { whereSql, params } = buildFilterClause(user, query, false);
    const result = await getPool().query<{
      stage: number;
      count: string;
      total_value_inr: string;
    }>(
      `SELECT stage,
              COUNT(*)::text AS count,
              COALESCE(SUM(deal_value_inr), 0)::text AS total_value_inr
       FROM crm_accounts
       WHERE ${whereSql}
       GROUP BY stage
       ORDER BY stage`,
      params
    );

    const map = new Map(
      result.rows.map((r) => [r.stage, { count: Number(r.count), totalValueInr: Number(r.total_value_inr) }])
    );

    const stages = STAGES.map((s) => ({
      stage: s.code,
      stageKey: s.key,
      label: s.labels[query.workspace],
      count: map.get(s.code)?.count ?? 0,
      totalValueInr: map.get(s.code)?.totalValueInr ?? 0
    }));

    sendSuccess(res, { workspace: query.workspace, stages });
  } catch (err) {
    next(err);
  }
});

// -----------------------------------------------------------------------------
// 2. GET /api/crm/accounts/export (Admin — Mode A campus / Mode B hmw CSV)
// -----------------------------------------------------------------------------
accountsRouter.get(
  "/export",
  requireRoles("super_admin", "admin"),
  async (req, res, next) => {
    try {
      const user = res.locals.user!;
      const workspace = workspaceSchema.parse(req.query.workspace);
      assertWorkspaceAccess(user, workspace);

      const { whereSql, params } = buildFilterClause(user, { workspace }, true);
      const result = await getPool().query(
        `SELECT account_id, name, stage, stage_key, assigned_rep_uid,
                primary_contact_name, primary_contact_role, primary_email,
                primary_phone, linkedin_url, website_domain, state_region, city,
                pricing_slab, deal_value_inr, channel_partner, tech_stack,
                security_score, missing_headers_count, next_callback_at,
                last_activity_at, disqualified_reason, created_at
         FROM crm_accounts
         WHERE ${whereSql}
         ORDER BY account_id ASC`,
        params
      );

      const headers =
        workspace === "campus"
          ? [
              "account_id", "name", "stage", "stage_key", "assigned_rep_uid",
              "primary_contact_name", "primary_contact_role", "primary_email",
              "primary_phone", "linkedin_url", "state_region", "city",
              "pricing_slab", "deal_value_inr", "channel_partner",
              "next_callback_at", "last_activity_at", "disqualified_reason", "created_at"
            ]
          : [
              "account_id", "name", "stage", "stage_key", "assigned_rep_uid",
              "primary_contact_name", "primary_contact_role", "primary_email",
              "primary_phone", "website_domain", "tech_stack",
              "security_score", "missing_headers_count", "pricing_slab",
              "deal_value_inr", "channel_partner", "next_callback_at",
              "last_activity_at", "disqualified_reason", "created_at"
            ];

      const lines = [buildCsvRow(headers)];
      for (const row of result.rows as Record<string, unknown>[]) {
        lines.push(
          buildCsvRow(
            headers.map((h) => {
              const val = row[h];
              return Array.isArray(val) ? val.join(" | ") : val;
            })
          )
        );
      }

      const mode = workspace === "campus" ? "ModeA_campus" : "ModeB_hmw";
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="aivi_crm_${mode}.csv"`);
      res.status(200).send(lines.join("\n"));
    } catch (err) {
      next(err);
    }
  }
);

// -----------------------------------------------------------------------------
// 3. POST /api/crm/accounts/import (Admin — all-or-nothing validated batch import)
// -----------------------------------------------------------------------------
accountsRouter.post(
  "/import",
  requireRoles("super_admin", "admin"),
  async (req, res, next) => {
    try {
      const user = res.locals.user!;
      const body = importAccountsSchema.parse(req.body);
      assertWorkspaceAccess(user, body.workspace);

      const batchId = crypto.randomUUID();
      const inserted = await withTransaction(async (client) => {
        const ids: number[] = [];
        let flaggedForReview = 0;

        for (const row of body.rows) {
          const phoneNorm = normalizePhone(row.primary_phone);
          const domainNorm = normalizeDomain(row.website_url);
          const mapped = row.legacy_stage
            ? mapLegacyStage(row.legacy_stage)
            : {
                stage: (row.stage ?? 1) as StageCode,
                key: STAGES[row.stage ?? 1]!.key,
                needsReview: false
              };
          if (mapped.needsReview) flaggedForReview += 1;

          const resInsert = await client.query<{ account_id: string }>(
            `INSERT INTO crm_accounts (
               workspace, name, stage, stage_key, legacy_stage, import_batch_id,
               primary_contact_name, primary_contact_role, primary_email,
               primary_phone, phone_normalized, linkedin_url, website_url,
               website_domain, state_region, city, pricing_slab, deal_value_inr,
               channel_partner, tech_stack, security_score, missing_headers_count,
               contacts_json
             ) VALUES (
               $1,$2,$3,$4,$5,$6,
               $7,$8,$9,$10,$11,$12,$13,
               $14,$15,$16,$17,$18,$19,$20,$21,$22,$23::jsonb
             ) RETURNING account_id`,
            [
              body.workspace,
              row.name,
              mapped.stage,
              mapped.key,
              row.legacy_stage ?? null,
              batchId,
              row.primary_contact_name ?? null,
              row.primary_contact_role ?? null,
              row.primary_email ?? null,
              row.primary_phone ?? null,
              phoneNorm,
              row.linkedin_url ?? null,
              row.website_url ?? null,
              domainNorm,
              row.state_region ?? null,
              row.city ?? null,
              row.pricing_slab ?? getDefaultPricingSlab(body.workspace),
              row.deal_value_inr,
              row.channel_partner,
              row.tech_stack,
              row.security_score ?? null,
              row.missing_headers_count ?? null,
              JSON.stringify(row.contacts_json)
            ]
          );

          const accountId = Number(resInsert.rows[0]!.account_id);
          ids.push(accountId);

          if (mapped.needsReview) {
            await client.query(
              `INSERT INTO crm_activity_logs
                 (account_id, workspace, actor_uid, action_type, to_stage, metadata)
               VALUES ($1, $2, $3, 'account.import_needs_review', $4, $5::jsonb)`,
              [
                accountId,
                body.workspace,
                user.uid,
                mapped.stage,
                JSON.stringify({ importBatchId: batchId, legacyStage: row.legacy_stage })
              ]
            );
          }
        }

        // System-level audit log (account_id = NULL supported by hardened schema)
        await client.query(
          `INSERT INTO crm_activity_logs
             (account_id, workspace, actor_uid, action_type, metadata)
           VALUES (NULL, $1, $2, 'account.batch_imported', $3::jsonb)`,
          [
            body.workspace,
            user.uid,
            JSON.stringify({ importBatchId: batchId, insertedCount: ids.length, flaggedForReview })
          ]
        );

        return { batchId, insertedCount: ids.length, flaggedForReview };
      });

      sendSuccess(res, inserted, 201);
    } catch (err) {
      next(err);
    }
  }
);

// -----------------------------------------------------------------------------
// 4. POST /api/crm/accounts/bulk-assign (Admin — deadlock-safe ORDER BY lock)
// -----------------------------------------------------------------------------
accountsRouter.post(
  "/bulk-assign",
  requireRoles("super_admin", "admin"),
  async (req, res, next) => {
    try {
      const actor = res.locals.user!;
      const body = bulkAssignSchema.parse(req.body);
      const uniqueIds = [...new Set(body.account_ids)].sort((a, b) => a - b);

      const updated = await withTransaction(async (client) => {
        // Lock rows in ascending account_id order to prevent deadlocks
        const locked = await client.query<{
          account_id: string;
          workspace: Workspace;
          stage: number;
          assigned_rep_uid: string | null;
        }>(
          `SELECT account_id, workspace, stage, assigned_rep_uid
           FROM crm_accounts
           WHERE account_id = ANY($1::bigint[]) AND archived_at IS NULL
           ORDER BY account_id ASC
           FOR UPDATE`,
          [uniqueIds]
        );

        if (locked.rows.length !== uniqueIds.length) {
          throw new AppError(
            404,
            "NOT_FOUND",
            "One or more accounts were not found or are archived."
          );
        }

        for (const row of locked.rows) {
          assertWorkspaceAccess(actor, row.workspace);
        }

        // Read eligibility after any wait for the account locks. Runtime has
        // SELECT only on users, so never request a user-row update lock.
        const { rows: [target] } = await client.query<{
          uid: string; role: AuthenticatedUser["role"]; assigned_products: string[];
          is_active: boolean; email: string; full_name: string;
        }>(
          `SELECT uid, role, assigned_products, is_active, email, full_name
           FROM crm_users WHERE uid = $1`, [body.assigned_rep_uid]
        );
        if (!target || target.uid !== body.assigned_rep_uid || target.is_active !== true ||
            target.role !== "associate" || !locked.rows.every(row => canAccessWorkspace({
              uid: target.uid, role: target.role, assignedProducts: target.assigned_products,
              email: target.email, fullName: target.full_name
            }, row.workspace))) {
          throw new AppError(422, "VALIDATION_ERROR", "Ineligible assignment target.");
        }

        await client.query(
          `UPDATE crm_accounts
           SET assigned_rep_uid = $1,
               claimed_at = COALESCE(claimed_at, NOW()),
               last_activity_at = NOW(),
               version = version + 1
           WHERE account_id = ANY($2::bigint[])`,
          [body.assigned_rep_uid, uniqueIds]
        );

        for (const row of locked.rows) {
          await client.query(
            `INSERT INTO crm_activity_logs
               (account_id, workspace, actor_uid, action_type, from_stage, to_stage, metadata)
             VALUES ($1, $2, $3, 'account.bulk_assigned', $4, $4, $5::jsonb)`,
            [
              row.account_id,
              row.workspace,
              actor.uid,
              row.stage,
              JSON.stringify({
                previousOwnerUid: row.assigned_rep_uid,
                newOwnerUid: body.assigned_rep_uid
              })
            ]
          );
        }

        return { assignedCount: uniqueIds.length, assignedRepUid: body.assigned_rep_uid };
      });

      sendSuccess(res, updated);
    } catch (err) {
      next(err);
    }
  }
);

// -----------------------------------------------------------------------------
// 5. POST /api/crm/accounts/reclaim (Admin — default stages 2-4, skip future callbacks)
// -----------------------------------------------------------------------------
accountsRouter.post(
  "/reclaim",
  requireRoles("super_admin", "admin"),
  async (req, res, next) => {
    try {
      const actor = res.locals.user!;
      const body = reclaimStalledSchema.parse(req.body);
      assertWorkspaceAccess(actor, body.workspace);

      const reclaimed = await withTransaction(async (client) => {
        const callbackGuard = body.skip_future_callbacks
          ? "AND (next_callback_at IS NULL OR next_callback_at <= NOW())"
          : "";

        const locked = await client.query<{
          account_id: string;
          stage: number;
          assigned_rep_uid: string | null;
        }>(
          `SELECT account_id, stage, assigned_rep_uid
           FROM crm_accounts
           WHERE workspace = $1
             AND archived_at IS NULL
             AND stage = ANY($2::smallint[])
             AND assigned_rep_uid IS NOT NULL
             AND last_activity_at < NOW() - make_interval(days => $3)
             ${callbackGuard}
           ORDER BY account_id ASC
           FOR UPDATE`,
          [body.workspace, body.stages, body.stale_days]
        );

        if (locked.rows.length === 0) {
          return { reclaimedCount: 0, accountIds: [] as number[] };
        }

        const ids = locked.rows.map((r) => Number(r.account_id));
        await client.query(
          `UPDATE crm_accounts
           SET stage = 1,
               stage_key = 'start',
               assigned_rep_uid = NULL,
               claimed_at = NULL,
               last_activity_at = NOW(),
               version = version + 1
           WHERE account_id = ANY($1::bigint[])`,
          [ids]
        );

        for (const row of locked.rows) {
          await client.query(
            `INSERT INTO crm_activity_logs
               (account_id, workspace, actor_uid, action_type, from_stage, to_stage, metadata)
             VALUES ($1, $2, $3, 'account.reclaimed', $4, 1, $5::jsonb)`,
            [
              row.account_id,
              body.workspace,
              actor.uid,
              row.stage,
              JSON.stringify({ previousOwnerUid: row.assigned_rep_uid, staleDays: body.stale_days })
            ]
          );
        }

        return { reclaimedCount: ids.length, accountIds: ids };
      });

      sendSuccess(res, reclaimed);
    } catch (err) {
      next(err);
    }
  }
);

// -----------------------------------------------------------------------------
// 6. GET /api/crm/accounts (paginated, RBAC-scoped, pg_trgm search)
// -----------------------------------------------------------------------------
accountsRouter.get("/", async (req, res, next) => {
  try {
    const user = res.locals.user!;
    const query = accountsQuerySchema.parse(req.query);
    assertWorkspaceAccess(user, query.workspace);

    const { whereSql, params } = buildFilterClause(user, query, true);
    const offset = (query.page - 1) * query.limit;
    const orderBy = SORT_SQL_ALLOWLIST[query.sort];

    const [countRes, rowsRes] = await Promise.all([
      getPool().query<{ total: string }>(
        `SELECT COUNT(*)::text AS total FROM crm_accounts WHERE ${whereSql}`,
        params
      ),
      getPool().query(
        `SELECT account_id, workspace, name, stage, stage_key, assigned_rep_uid,
                claimed_at, last_activity_at, next_callback_at,
                primary_contact_name, primary_contact_role, primary_email,
                primary_phone, phone_normalized, linkedin_url, website_url,
                website_domain, state_region, city, pricing_slab, deal_value_inr,
                channel_partner, tech_stack, security_score, missing_headers_count,
                disqualified_reason, reopen_after_date, demo_scheduled_at, demo_link,
                mou_sent_at, mou_doc_url, mou_signed_at, pilot_started_at,
                closed_won_at, version, created_at, updated_at
         FROM crm_accounts
         WHERE ${whereSql}
         ORDER BY ${orderBy}
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, query.limit, offset]
      )
    ]);

    const total = Number(countRes.rows[0]?.total ?? 0);
    sendSuccess(res, { accounts: rowsRes.rows }, 200, {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit))
    });
  } catch (err) {
    next(err);
  }
});

// -----------------------------------------------------------------------------
// 7. POST /api/crm/accounts (create lead w/ duplicate warning DN-07 safe default)
// -----------------------------------------------------------------------------
accountsRouter.post("/", async (req, res, next) => {
  try {
    const user = res.locals.user!;
    const body = createAccountSchema.parse(req.body);
    assertWorkspaceAccess(user, body.workspace);

    const phoneNorm = normalizePhone(body.primary_phone);
    const domainNorm = normalizeDomain(body.website_url);

    const result = await withTransaction(async (client) => {
      // Soft duplicate check (DN-07 default: warn & return possibleDuplicates)
      let possibleDuplicates: { account_id: string; name: string; stage: number }[] = [];
      if (phoneNorm || domainNorm) {
        const filters = ["workspace = $1", "archived_at IS NULL"];
        const values: unknown[] = [body.workspace, phoneNorm, domainNorm];
        appendAssociateScope(filters, values, user);
        const dupRes = await client.query<{ account_id: string; name: string; stage: number }>(
          `SELECT account_id, name, stage
           FROM crm_accounts
           WHERE ${filters.join(" AND ")}
             AND (
               ($2::text IS NOT NULL AND phone_normalized = $2)
               OR ($3::text IS NOT NULL AND website_domain = $3)
             )
           LIMIT 10`,
          values
        );
        possibleDuplicates = dupRes.rows;
      }

      const inserted = await client.query(
        `INSERT INTO crm_accounts (
           workspace, name, stage, stage_key,
           primary_contact_name, primary_contact_role, primary_email,
           primary_phone, phone_normalized, linkedin_url, website_url,
           website_domain, state_region, city, pricing_slab, deal_value_inr,
           channel_partner, tech_stack, security_score, missing_headers_count,
           contacts_json
         ) VALUES (
           $1,$2,1,'start',
           $3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19::jsonb
         ) RETURNING *`,
        [
          body.workspace,
          body.name,
          body.primary_contact_name ?? null,
          body.primary_contact_role ?? null,
          body.primary_email ?? null,
          body.primary_phone ?? null,
          phoneNorm,
          body.linkedin_url ?? null,
          body.website_url ?? null,
          domainNorm,
          body.state_region ?? null,
          body.city ?? null,
          body.pricing_slab ?? getDefaultPricingSlab(body.workspace),
          body.deal_value_inr,
          body.channel_partner,
          body.tech_stack,
          body.security_score ?? null,
          body.missing_headers_count ?? null,
          JSON.stringify(body.contacts_json)
        ]
      );

      const account = inserted.rows[0] as { account_id: string };
      await client.query(
        `INSERT INTO crm_activity_logs
           (account_id, workspace, actor_uid, action_type, to_stage)
         VALUES ($1, $2, $3, 'account.created', 1)`,
        [account.account_id, body.workspace, user.uid]
      );

      return { account, possibleDuplicates };
    });

    sendSuccess(res, result, 201);
  } catch (err) {
    next(err);
  }
});

// -----------------------------------------------------------------------------
// 8. GET /api/crm/accounts/:id
// -----------------------------------------------------------------------------
accountsRouter.get("/:id", async (req, res, next) => {
  try {
    const user = res.locals.user!;
    const accountId = accountIdParamSchema.parse(req.params.id);

    const data = await withTransaction(async client => {
      const { rows: [account] } = await client.query(
        `SELECT * FROM crm_accounts WHERE account_id = $1 AND archived_at IS NULL FOR SHARE`, [accountId]
      );
      if (!account) throw new AppError(404, "NOT_FOUND", "Account not found.");
      if (!canViewLead(user, account)) throw new AppError(403, "FORBIDDEN", "Access denied.");
      const params = [accountId, account.workspace];
      const calls = await client.query(
        `SELECT * FROM crm_call_logs WHERE account_id = $1 AND workspace = $2 ORDER BY created_at DESC LIMIT 20`, params
      );
      const activity = await client.query(
        `SELECT * FROM crm_activity_logs WHERE account_id = $1 AND workspace = $2 ORDER BY created_at DESC LIMIT 20`, params
      );
      return { account, recentCalls: calls.rows, recentActivity: activity.rows };
    });
    sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
});

// -----------------------------------------------------------------------------
// 9. PATCH /api/crm/accounts/:id (allowlisted fields ONLY + optimistic lock)
// -----------------------------------------------------------------------------
accountsRouter.patch("/:id", async (req, res, next) => {
  try {
    const user = res.locals.user!;
    const accountId = accountIdParamSchema.parse(req.params.id);
    const body = updateAccountSchema.parse(req.body);

    const result = await withTransaction(async (client) => {
      const existingRes = await client.query(
        `SELECT * FROM crm_accounts WHERE account_id = $1 AND archived_at IS NULL FOR UPDATE`,
        [accountId]
      );
      const existing = existingRes.rows[0];
      if (!existing) throw new AppError(404, "NOT_FOUND", "Account not found.");
      if (!canEditLead(user, existing)) throw new AppError(403, "FORBIDDEN", "Access denied.");

      if (existing.version !== body.version) {
        throw new AppError(
          409,
          "VERSION_CONFLICT",
          "This lead was updated by someone else. Refresh and try again.",
          { currentVersion: existing.version, providedVersion: body.version }
        );
      }

      // Allowlisted editable columns only (stage/owner/workspace/archived_at blocked here)
      const sets: string[] = [];
      const vals: unknown[] = [];
      const changedPrev: Record<string, unknown> = {};
      const changedNext: Record<string, unknown> = {};

      const setField = (col: string, value: unknown) => {
        vals.push(value);
        sets.push(`${col} = $${vals.length}`);
        changedPrev[col] = existing[col];
        changedNext[col] = value;
      };

      if (body.name !== undefined) setField("name", body.name);
      if (body.primary_contact_name !== undefined) setField("primary_contact_name", body.primary_contact_name);
      if (body.primary_contact_role !== undefined) setField("primary_contact_role", body.primary_contact_role);
      if (body.primary_email !== undefined) setField("primary_email", body.primary_email);
      if (body.primary_phone !== undefined) {
        setField("primary_phone", body.primary_phone);
        setField("phone_normalized", normalizePhone(body.primary_phone));
      }
      if (body.linkedin_url !== undefined) setField("linkedin_url", body.linkedin_url);
      if (body.website_url !== undefined) {
        setField("website_url", body.website_url);
        setField("website_domain", normalizeDomain(body.website_url));
      }
      if (body.state_region !== undefined) setField("state_region", body.state_region);
      if (body.city !== undefined) setField("city", body.city);
      if (body.pricing_slab !== undefined) setField("pricing_slab", body.pricing_slab);
      if (body.deal_value_inr !== undefined) setField("deal_value_inr", body.deal_value_inr);
      if (body.channel_partner !== undefined) setField("channel_partner", body.channel_partner);
      if (body.tech_stack !== undefined) setField("tech_stack", body.tech_stack);
      if (body.security_score !== undefined) setField("security_score", body.security_score);
      if (body.missing_headers_count !== undefined) setField("missing_headers_count", body.missing_headers_count);
      if (body.next_callback_at !== undefined) setField("next_callback_at", body.next_callback_at);
      if (body.demo_scheduled_at !== undefined) setField("demo_scheduled_at", body.demo_scheduled_at);
      if (body.demo_link !== undefined) setField("demo_link", body.demo_link);
      if (body.mou_doc_url !== undefined) setField("mou_doc_url", body.mou_doc_url);
      if (body.contacts_json !== undefined) {
        vals.push(JSON.stringify(body.contacts_json));
        sets.push(`contacts_json = $${vals.length}::jsonb`);
        changedNext.contacts_json = body.contacts_json;
      }

      if (sets.length === 0) {
        return existing;
      }

      vals.push(accountId, body.version);
      const updateRes = await client.query(
        `UPDATE crm_accounts
         SET ${sets.join(", ")}, last_activity_at = NOW(), version = version + 1
         WHERE account_id = $${vals.length - 1} AND version = $${vals.length} AND archived_at IS NULL
         RETURNING *`,
        vals
      );

      if (updateRes.rowCount === 0) {
        throw new AppError(409, "VERSION_CONFLICT", "Concurrent edit conflict. Please refresh.");
      }

      await client.query(
        `INSERT INTO crm_activity_logs
           (account_id, workspace, actor_uid, action_type, prev_state, new_state)
         VALUES ($1, $2, $3, 'account.updated', $4::jsonb, $5::jsonb)`,
        [accountId, existing.workspace, user.uid, JSON.stringify(changedPrev), JSON.stringify(changedNext)]
      );

      return updateRes.rows[0];
    });

    sendSuccess(res, { account: result });
  } catch (err) {
    next(err);
  }
});

// -----------------------------------------------------------------------------
// 10. DELETE /api/crm/accounts/:id (Admin — SOFT DELETE ONLY)
// -----------------------------------------------------------------------------
accountsRouter.delete(
  "/:id",
  requireRoles("super_admin", "admin"),
  async (req, res, next) => {
    try {
      const user = res.locals.user!;
      const accountId = accountIdParamSchema.parse(req.params.id);

      const archived = await withTransaction(async (client) => {
        const accountRes = await client.query<{ account_id: string; workspace: Workspace; stage: number }>(
          `SELECT account_id, workspace, stage
           FROM crm_accounts
           WHERE account_id = $1 AND archived_at IS NULL
           FOR UPDATE`,
          [accountId]
        );
        const account = accountRes.rows[0];
        if (!account) {
          throw new AppError(404, "NOT_FOUND", "Account not found or already archived.");
        }
        assertWorkspaceAccess(user, account.workspace);

        const archivedRes = await client.query<{ account_id: string }>(
          `UPDATE crm_accounts
           SET archived_at = NOW(), version = version + 1
           WHERE account_id = $1 AND archived_at IS NULL
           RETURNING account_id`,
          [accountId]
        );
        const archivedAccount = archivedRes.rows[0];
        if (!archivedAccount) {
          throw new AppError(404, "NOT_FOUND", "Account not found or already archived.");
        }

        await client.query(
          `INSERT INTO crm_activity_logs
             (account_id, workspace, actor_uid, action_type, from_stage)
           VALUES ($1, $2, $3, 'account.archived', $4)`,
          [accountId, account.workspace, user.uid, account.stage]
        );
        return { accountId: Number(archivedAccount.account_id), archived: true };
      });

      sendSuccess(res, archived);
    } catch (err) {
      next(err);
    }
  }
);

// -----------------------------------------------------------------------------
// 11. GET /api/crm/accounts/:id/activity
// -----------------------------------------------------------------------------
accountsRouter.get("/:id/activity", async (req, res, next) => {
  try {
    const user = res.locals.user!;
    const accountId = accountIdParamSchema.parse(req.params.id);

    const activity = await withTransaction(async client => {
      const { rows: [acc] } = await client.query(
        `SELECT workspace, stage, assigned_rep_uid, archived_at FROM crm_accounts
         WHERE account_id = $1 AND archived_at IS NULL FOR SHARE`, [accountId]
      );
      if (!acc) throw new AppError(404, "NOT_FOUND", "Account not found.");
      if (!canViewLead(user, acc)) throw new AppError(403, "FORBIDDEN", "Access denied.");
      const logs = await client.query(
        `SELECT * FROM crm_activity_logs WHERE account_id = $1 AND workspace = $2 ORDER BY created_at DESC LIMIT 100`,
        [accountId, acc.workspace]
      );
      return logs.rows;
    });
    sendSuccess(res, { activity });
  } catch (err) {
    next(err);
  }
});

// -----------------------------------------------------------------------------
// 12. POST /api/crm/accounts/:id/transition (Atomic SELECT FOR UPDATE + Blueprint)
// -----------------------------------------------------------------------------
accountsRouter.post("/:id/transition", async (req, res, next) => {
  try {
    const user = res.locals.user!;
    const accountId = accountIdParamSchema.parse(req.params.id);
    const body = transitionStageSchema.parse(req.body);

    const txResult = await withTransaction(async (client) => {
      // READ COMMITTED: observe eligibility before waiting, never authorize
      // a write from this observation. Only the locked row can authorize it.
      type Lead = LockedAccountSnapshot & { archived_at: Date | null };
      const snapshot = `SELECT account_id, workspace, stage, assigned_rep_uid, version, archived_at,
                phone_normalized, linkedin_url,
                demo_scheduled_at, mou_sent_at, mou_signed_at, pilot_started_at, closed_won_at
         FROM crm_accounts
         WHERE account_id = $1 AND archived_at IS NULL`;
      const observed = user.role === "associate" && body.to_stage >= 2
        ? (await client.query<Lead>(snapshot + " AND stage = 1 AND assigned_rep_uid IS NULL", [accountId])).rows[0]
        : undefined;
      const lockedRes = await client.query<Lead>(snapshot + " FOR UPDATE", [accountId]);
      const locked = lockedRes.rows[0];
      if (!locked) {
        throw new AppError(404, "NOT_FOUND", "Account not found.");
      }
      // A competing claim may have changed ownership while this request waited.
      if (!canAttemptTransition(user, locked)) {
        if (observed && canClaimOpenPoolLead(user, observed) && observed.version === body.version &&
            locked.workspace === observed.workspace && locked.version === observed.version + 1 &&
            locked.stage >= 2 && locked.stage <= 10 && locked.assigned_rep_uid &&
            locked.assigned_rep_uid !== user.uid) {
          // The earlier request must itself have passed the blueprint gates.
          try {
            evaluateStageTransition(observed, user, { ...body, to_stage: body.to_stage as StageCode });
          } catch (error) {
            if (!(error instanceof AppError)) throw error;
            throw new AppError(403, "FORBIDDEN", "Access denied.");
          }
          // NOW() is transaction-stable. A bulk assignment or edit is not a claim.
          const proof = await client.query(
            `SELECT 1 FROM crm_activity_logs WHERE account_id = $1 AND workspace = $2
               AND actor_uid = $3 AND action_type = 'account.claimed'
               AND from_stage = 1 AND to_stage = $4
               AND created_at = (SELECT claimed_at FROM crm_accounts WHERE account_id = $1)
             LIMIT 1`, [accountId, locked.workspace, locked.assigned_rep_uid, locked.stage]
          );
          if (proof.rows.length) throw new AppError(409, "STAGE_CLAIM_CONFLICT", "Claim conflict.");
        }
        throw new AppError(403, "FORBIDDEN", "Access denied.");
      }

      const decision = evaluateStageTransition(locked, user, {
        ...body,
        to_stage: body.to_stage as StageCode
      });

      const updatedRes = await client.query(
        `UPDATE crm_accounts
         SET stage = $1::smallint,
             stage_key = $2,
             assigned_rep_uid = $3,
             claimed_at = CASE WHEN $4::boolean THEN NOW() ELSE claimed_at END,
             disqualified_reason = CASE
               WHEN $5::boolean THEN NULL
               WHEN $1::smallint = 0 THEN $6
               ELSE disqualified_reason
             END,
             reopen_after_date = CASE
               WHEN $5::boolean THEN NULL
               WHEN $1::smallint = 0 THEN $7::date
               ELSE reopen_after_date
             END,
             demo_scheduled_at = CASE WHEN $8::timestamptz IS NOT NULL THEN $8::timestamptz ELSE demo_scheduled_at END,
             demo_link = CASE WHEN $9::text IS NOT NULL THEN $9::text ELSE demo_link END,
             mou_doc_url = CASE WHEN $10::text IS NOT NULL THEN $10::text ELSE mou_doc_url END,
             mou_sent_at = CASE WHEN $1::smallint = 6 THEN COALESCE(mou_sent_at, NOW()) ELSE mou_sent_at END,
             mou_signed_at = CASE WHEN $1::smallint = 8 THEN COALESCE(mou_signed_at, NOW()) ELSE mou_signed_at END,
             pilot_started_at = CASE WHEN $1::smallint = 9 THEN COALESCE(pilot_started_at, NOW()) ELSE pilot_started_at END,
             closed_won_at = CASE WHEN $1::smallint = 10 THEN COALESCE(closed_won_at, NOW()) ELSE closed_won_at END,
             last_activity_at = NOW(),
             version = version + 1
         WHERE account_id = $11
         RETURNING *`,
        [
          decision.toStage,
          decision.toStageKey,
          decision.assignedRepUid,
          decision.setClaimedAt,
          decision.clearDisqualified,
          body.disqualified_reason ?? null,
          body.reopen_after_date ?? null,
          body.demo_scheduled_at ?? null,
          body.demo_link ?? null,
          body.mou_doc_url ?? null,
          accountId
        ]
      );

      await client.query(
        `INSERT INTO crm_activity_logs
           (account_id, workspace, actor_uid, action_type, from_stage, to_stage, metadata)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
        [
          accountId,
          locked.workspace,
          user.uid,
          decision.actionType,
          decision.fromStage,
          decision.toStage,
          JSON.stringify({
            ...(body.note ? { note: body.note } : {}),
            ...(body.disqualified_reason ? { disqualifiedReason: body.disqualified_reason } : {})
          })
        ]
      );

      return {
        account: updatedRes.rows[0] as { version: number; assigned_rep_uid: string | null },
        workspace: locked.workspace,
        decision
      };
    });

    // Publish SSE ONLY after COMMIT succeeded
    await broadcastSseEvent({
      type: "account.stage_changed",
      workspace: txResult.workspace,
      accountId,
      fromStage: txResult.decision.fromStage,
      toStage: txResult.decision.toStage,
      assignedRepUid: txResult.account.assigned_rep_uid,
      version: txResult.account.version,
      timestamp: new Date().toISOString()
    });

    sendSuccess(res, { account: txResult.account });
  } catch (err) {
    next(err);
  }
});

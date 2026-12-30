import { Router } from "express";
import { STAGES, workspaceSchema, type Workspace } from "@aivi/shared";
import { getPool } from "../db/pool.js";
import { canAccessWorkspace } from "../middleware/rbac.js";
import { requireFirebaseAuth } from "../middleware/authJwt.js";
import { appendAssociateScope } from "../services/stageBlueprint.js";
import { AppError, sendSuccess } from "../utils/errors.js";

/**
 * Owner: Tamaghna (Proposed — Analytics API; Partner/Review: Adnan)
 * Fixes table name (crm_accounts), associate RBAC scoping, assignedProducts check,
 * and adds PRD/BRD revenue rollups strictly excluding Stage 0 and archived rows.
 */
export const analyticsRouter = Router();
analyticsRouter.use(requireFirebaseAuth);

export interface StageAggregateRow {
  stage: number;
  count: string | number;
  total_value_inr: string | number;
}

export interface AnalyticsSummary {
  workspace: Workspace;
  wins: number;
  activeLeadsCount: number;
  openPipelineInr: number;
  committedRevenueInr: number;
  wonRevenueInr: number;
  poolToWinRate: number;
  qualifiedWinRate: number;
  countsByStage: Record<string, number>;
  valueByStageInr: Record<string, number>;
}

/**
 * Pure funnel & revenue rollup helper (zero-safe, Stage 0 excluded from
 * open pipeline, win rate, and qualified win rate denominators).
 */
export function computeAnalyticsSummary(
  workspace: Workspace,
  rows: readonly StageAggregateRow[]
): AnalyticsSummary {
  const counts = new Map<number, number>();
  const values = new Map<number, number>();

  for (const row of rows) {
    const stage = Number(row.stage);
    counts.set(stage, (counts.get(stage) ?? 0) + Number(row.count));
    values.set(stage, (values.get(stage) ?? 0) + Number(row.total_value_inr));
  }

  let openPipelineInr = 0;
  let committedRevenueInr = 0;
  let activeLeadsCount = 0;
  let winRateDenominator = 0;
  let qualifiedDenominator = 0;

  for (const stageDef of STAGES) {
    const code = Number(stageDef.code);
    const count = counts.get(code) ?? 0;
    const value = values.get(code) ?? 0;

    if (stageDef.includedInOpenPipeline) {
      openPipelineInr += value;
    }
    if (code === 8 || code === 9) {
      committedRevenueInr += value;
    }
    if (stageDef.includedInWinRateDenominator) {
      activeLeadsCount += count;
      winRateDenominator += count;
    }
    if (stageDef.includedInQualifiedDenominator) {
      qualifiedDenominator += count;
    }
  }

  const wins = counts.get(10) ?? 0;
  const wonRevenueInr = values.get(10) ?? 0;

  return {
    workspace,
    wins,
    activeLeadsCount,
    openPipelineInr,
    committedRevenueInr,
    wonRevenueInr,
    poolToWinRate: winRateDenominator > 0 ? wins / winRateDenominator : 0,
    qualifiedWinRate: qualifiedDenominator > 0 ? wins / qualifiedDenominator : 0,
    countsByStage: Object.fromEntries(counts),
    valueByStageInr: Object.fromEntries(values)
  };
}

analyticsRouter.get("/summary", async (req, res, next) => {
  try {
    const user = res.locals.user!;
    const workspace = workspaceSchema.parse(req.query.workspace ?? "campus");

    if (!canAccessWorkspace(user, workspace)) {
      throw new AppError(
        403,
        "FORBIDDEN",
        `You do not have access to the '${workspace}' workspace.`
      );
    }

    const conditions: string[] = ["workspace = $1", "archived_at IS NULL"];
    const params: unknown[] = [workspace];
    appendAssociateScope(conditions, params, user);

    const result = await getPool().query<StageAggregateRow>(
      `SELECT stage,
              COUNT(*)::text AS count,
              COALESCE(SUM(deal_value_inr), 0)::text AS total_value_inr
       FROM crm_accounts
       WHERE ${conditions.join(" AND ")}
       GROUP BY stage
       ORDER BY stage`,
      params
    );

    sendSuccess(res, computeAnalyticsSummary(workspace, result.rows));
  } catch (error) {
    next(error);
  }
});

analyticsRouter.all("*", (_req, _res, next) => {
  next(new AppError(501 as unknown as 400, "SERVICE_UNAVAILABLE", "Analytics routes pending implementation."));
});

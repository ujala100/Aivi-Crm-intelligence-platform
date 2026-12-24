import { Router } from "express";
import { STAGES, workspaceSchema } from "@aivi/shared";
import { getPool } from "../db/pool.js";
import { requireFirebaseAuth } from "../middleware/authJwt.js";
import { AppError, sendSuccess } from "../utils/errors.js";

export const analyticsRouter = Router();
analyticsRouter.use(requireFirebaseAuth);

analyticsRouter.get("/summary", async (req, res, next) => {
  try {
    const workspace = workspaceSchema.parse(req.query.workspace ?? "campus");
    const pool = getPool();
    const result = await pool.query(
      "SELECT stage, COUNT(*)::text AS count FROM accounts WHERE workspace = $1 AND archived_at IS NULL GROUP BY stage",
      [workspace]
    );
    const counts = new Map<number, number>();
    for (const row of result.rows as { stage: number; count: string }[]) {
      counts.set(row.stage, Number(row.count));
    }

    const winRateDenominatorStages = STAGES.filter((s) => s.includedInWinRateDenominator).map((s) => Number(s.code));
    const qualifiedDenominatorStages = STAGES.filter((s) => s.includedInQualifiedDenominator).map((s) => Number(s.code));

    const wins = counts.get(10) ?? 0;
    const winRateDenominator = winRateDenominatorStages.reduce((sum, code) => sum + (counts.get(code) ?? 0), 0);
    const qualifiedDenominator = qualifiedDenominatorStages.reduce((sum, code) => sum + (counts.get(code) ?? 0), 0);

    sendSuccess(res, {
      workspace,
      wins,
      poolToWinRate: winRateDenominator > 0 ? wins / winRateDenominator : 0,
      qualifiedWinRate: qualifiedDenominator > 0 ? wins / qualifiedDenominator : 0,
      countsByStage: Object.fromEntries(counts)
    });
  } catch (error) {
    next(error);
  }
});

analyticsRouter.all("*", (_req, _res, next) => {
  next(new AppError(501 as unknown as 400, "SERVICE_UNAVAILABLE", "Analytics routes pending implementation."));
});

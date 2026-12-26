import assert from "node:assert/strict";
import test from "node:test";
import { computeAnalyticsSummary } from "./analytics.js";

test("computeAnalyticsSummary excludes Stage 0 from pipeline and win-rate denominators", () => {
  const summary = computeAnalyticsSummary("campus", [
    { stage: 0, count: "100", total_value_inr: "9999900" },
    { stage: 1, count: "6", total_value_inr: "600000" },
    { stage: 4, count: "2", total_value_inr: "200000" },
    { stage: 8, count: "1", total_value_inr: "250000" },
    { stage: 9, count: "1", total_value_inr: "150000" },
    { stage: 10, count: "1", total_value_inr: "450000" }
  ]);

  // Open pipeline = Stages 1..9 (600k + 200k + 250k + 150k = 1.2M); excludes Stage 0 & 10
  assert.equal(summary.openPipelineInr, 1_200_000);
  // Committed = Stages 8 + 9 (250k + 150k = 400k)
  assert.equal(summary.committedRevenueInr, 400_000);
  // Won = Stage 10 only
  assert.equal(summary.wonRevenueInr, 450_000);
  assert.equal(summary.wins, 1);
  // Active leads (Stages 1..10) = 6 + 2 + 1 + 1 + 1 = 11 (Stage 0 excluded)
  assert.equal(summary.activeLeadsCount, 11);
  // Pool-to-Win = 1 / 11
  assert.ok(Math.abs(summary.poolToWinRate - 1 / 11) < 1e-12);
  // Qualified Win Rate = 1 / (2 + 1 + 1 + 1) = 1 / 5
  assert.equal(summary.qualifiedWinRate, 0.2);
  assert.equal(summary.countsByStage["0"], 100);
});

test("computeAnalyticsSummary returns zero-safe ratios on empty data", () => {
  const summary = computeAnalyticsSummary("hmw", []);
  assert.equal(summary.wins, 0);
  assert.equal(summary.activeLeadsCount, 0);
  assert.equal(summary.openPipelineInr, 0);
  assert.equal(summary.committedRevenueInr, 0);
  assert.equal(summary.wonRevenueInr, 0);
  assert.equal(summary.poolToWinRate, 0);
  assert.equal(summary.qualifiedWinRate, 0);
});

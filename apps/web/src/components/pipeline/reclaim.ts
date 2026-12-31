import type { StageCode } from "@aivi/shared";
import { isStalled } from "./filters";
import type { Account } from "./types";

/**
 * What every reclaim uses. These are the server's defaults, sent anyway so that the request
 * always matches what the dialog says. A test checks them against `reclaimStalledSchema`.
 */
export const RECLAIM_RULES = {
  stages: [2, 3, 4] as StageCode[],
  stale_days: 7,
  skip_future_callbacks: true
};

export function isReclaimStage(stage: StageCode): boolean {
  return RECLAIM_RULES.stages.includes(stage);
}

/** Same rule as the server, for sample mode. */
export function canReclaim(account: Account, now: Date): boolean {
  const { stage, assigned_rep_uid: rep, next_callback_at: callbackAt } = account;
  const hasFutureCallback = callbackAt !== null && new Date(callbackAt) > now;
  return isReclaimStage(stage) && isStalled(account, now) && rep !== null && !hasFutureCallback;
}

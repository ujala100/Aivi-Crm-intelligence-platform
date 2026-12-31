import type { Workspace } from "@aivi/shared";
import { isSampleMode } from "./dataMode";
import { isStalled } from "./filters";
import { isReclaimStage } from "./reclaim";
import { sumStages, useStageCounts } from "./useLiveAccounts";
import { useSampleAccounts } from "./useSampleAccounts";

/**
 * The most leads a reclaim could take: every stalled lead in the reclaim stages of the whole
 * workspace, whatever the page is filtered to. The API can't leave out leads with a future
 * callback or no rep here, so the real number can be lower.
 */
export function useReclaimLimit(workspace: Workspace) {
  const isSample = isSampleMode();
  // Hooks must always run, so the unused one is switched off instead of skipped.
  // `rotting` is the server's name for "no activity for 7 days".
  const counts = useStageCounts(workspace, { rotting: "true" }, !isSample);
  const sample = useSampleAccounts(workspace, { enabled: isSample });

  if (isSample) {
    const now = new Date();
    return {
      limit: sample.data?.accounts.filter((account) => isReclaimStage(account.stage) && isStalled(account, now)).length,
      error: undefined,
      retry: () => void sample.retry()
    };
  }
  return {
    /** Undefined until loaded. */
    limit: counts.data && sumStages(counts.data.filter(({ stage }) => isReclaimStage(stage))).count,
    error: counts.isError ? counts.error : undefined,
    retry: () => void counts.refetch()
  };
}

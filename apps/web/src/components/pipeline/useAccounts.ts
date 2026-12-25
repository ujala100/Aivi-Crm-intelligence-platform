import { useCallback } from "react";
import { getStageKey, type StageCode, type Workspace } from "@aivi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import { useSignedInSession } from "@/lib/session";
import type { Account, Rep } from "./types";

interface AccountsData {
  accounts: Account[];
  reps: readonly Rep[];
}

/**
 * The only place the pipeline and leads screens get data from.
 *
 * TODO(Vineet): to use the real API, load `GET /accounts` here and send stage changes to
 * `POST /accounts/:id/transition`. The server decides which moves are allowed, so handle
 * its 403, 409 and 422 answers instead of repeating its rules. Then remove `isSample`.
 */
export function useAccounts(workspace: Workspace) {
  const { user } = useSignedInSession();
  const queryClient = useQueryClient();
  const { uid } = user;

  const query = useQuery({
    queryKey: queryKeys.accountList(uid, workspace),
    queryFn: async (): Promise<AccountsData> => {
      const { fetchSampleAccounts, SAMPLE_REPS } = await import("@/mocks/sampleAccounts");
      return { accounts: await fetchSampleAccounts(user, workspace), reps: SAMPLE_REPS };
    },
    // Stage changes live only in this cache, so a refetch would undo them.
    staleTime: Infinity,
    gcTime: Infinity
  });

  const moveToStage = useCallback(
    (accountId: string, stage: StageCode) => {
      queryClient.setQueryData<AccountsData>(queryKeys.accountList(uid, workspace), (data) =>
        data && {
          ...data,
          accounts: data.accounts.map((account) =>
            account.account_id === accountId
              ? { ...account, stage, stage_key: getStageKey(stage), last_activity_at: new Date().toISOString() }
              : account
          )
        }
      );
    },
    [queryClient, uid, workspace]
  );

  return {
    /** Undefined until loaded. Show skeletons, never zeros. */
    data: query.data,
    isError: query.isError,
    retry: query.refetch,
    moveToStage,
    isSample: true
  };
}

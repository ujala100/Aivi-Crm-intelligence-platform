import { useCallback } from "react";
import { getStageKey, type StageCode, type Workspace } from "@aivi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import { useSignedInSession } from "@/lib/session";
import { canReclaim } from "./reclaim";
import type { Account, Rep } from "./types";
import type { LeadActions } from "./useLeadActions";

interface AccountsData {
  accounts: Account[];
  reps: readonly Rep[];
}

/** Changes the invented leads in the browser's memory. Nothing is saved. */
function useSampleChange(workspace: Workspace) {
  const { user } = useSignedInSession();
  const queryClient = useQueryClient();
  const { uid } = user;
  return useCallback(
    (change: (accounts: Account[]) => Account[]) =>
      queryClient.setQueryData<AccountsData>(
        queryKeys.accountList(uid, workspace),
        (data) => data && { ...data, accounts: change(data.accounts) }
      ),
    [queryClient, uid, workspace]
  );
}

/** The admin actions for sample mode, following the same rules as the server. */
export function useSampleActions(workspace: Workspace): LeadActions {
  const change = useSampleChange(workspace);
  return {
    archive: async ({ account_id: id }) => {
      change((accounts) => accounts.filter((account) => account.account_id !== id));
    },
    assign: async (accountIds, repUid) => {
      const now = new Date().toISOString();
      change((accounts) =>
        accounts.map((account) =>
          accountIds.includes(account.account_id)
            ? { ...account, assigned_rep_uid: repUid, claimed_at: account.claimed_at ?? now, last_activity_at: now }
            : account
        )
      );
      return accountIds.length;
    },
    reclaim: async () => {
      const now = new Date();
      let count = 0;
      change((accounts) =>
        accounts.map((account) => {
          if (!canReclaim(account, now)) return account;
          count += 1;
          return {
            ...account,
            stage: 1,
            stage_key: getStageKey(1),
            assigned_rep_uid: null,
            claimed_at: null,
            last_activity_at: now.toISOString()
          };
        })
      );
      return count;
    }
  };
}

/** Invented leads for sample mode. Live mode uses `useLiveAccounts.ts`. */
export function useSampleAccounts(workspace: Workspace, { enabled = true } = {}) {
  const { user } = useSignedInSession();
  const change = useSampleChange(workspace);

  const query = useQuery({
    queryKey: queryKeys.accountList(user.uid, workspace),
    queryFn: async (): Promise<AccountsData> => {
      // Same check as `isSampleMode`, written out so production builds drop this import.
      if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCK_AUTH === "true") {
        const { fetchSampleAccounts, SAMPLE_TEAM } = await import("@/mocks/sampleAccounts");
        return { accounts: await fetchSampleAccounts(user, workspace), reps: SAMPLE_TEAM };
      }
      throw new Error("Sample leads exist only in sample mode.");
    },
    enabled,
    // Stage changes live only in this cache, so a refetch would undo them.
    staleTime: Infinity,
    gcTime: Infinity
  });

  const moveToStage = useCallback(
    (accountId: string, stage: StageCode) => {
      change((accounts) =>
        accounts.map((account) =>
          account.account_id === accountId
            ? { ...account, stage, stage_key: getStageKey(stage), last_activity_at: new Date().toISOString() }
            : account
        )
      );
    },
    [change]
  );

  return {
    /** Undefined until loaded. Show skeletons, never zeros. */
    data: query.data,
    isError: query.isError,
    retry: query.refetch,
    moveToStage
  };
}

import { useCallback } from "react";
import {
  getStageKey,
  type StageCode,
  type Workspace
} from "@aivi/shared";
import {
  useQuery,
  useQueryClient
} from "@tanstack/react-query";
import { queryKeys } from "@/lib/queryKeys";
import { useSignedInSession } from "@/lib/session";
import { useApiClient } from "@/lib/apiClient";
import type { Account, Rep } from "./types";

interface AccountsData {
  accounts: Account[];
  reps: readonly Rep[];
}

export function useAccounts(workspace: Workspace) {
  const { user } = useSignedInSession();
  const queryClient = useQueryClient();
  const api = useApiClient();
  const { uid } = user;

  const query = useQuery({
    queryKey: queryKeys.accountList(uid, workspace),

    queryFn: async ({ signal }): Promise<AccountsData> => {
      const result = await api.get<
        Account[] | { accounts: Account[]; reps?: Rep[] }
      >("/accounts", {
        query: { workspace },
        signal
      });

      if (Array.isArray(result.data)) {
        return {
          accounts: result.data,
          reps: []
        };
      }

      if (!Array.isArray(result.data.accounts)) {
        throw new Error("Unexpected accounts response format.");
      }

      return {
        accounts: result.data.accounts,
        reps: result.data.reps ?? []
      };
    },

    staleTime: 0
  });

  const moveToStage = useCallback(
    (accountId: string, stage: StageCode) => {
      queryClient.setQueryData<AccountsData>(
        queryKeys.accountList(uid, workspace),
        (data) =>
          data && {
            ...data,
            accounts: data.accounts.map((account) =>
              account.account_id === accountId
                ? {
                    ...account,
                    stage,
                    stage_key: getStageKey(stage),
                    last_activity_at: new Date().toISOString()
                  }
                : account
            )
          }
      );
    },
    [queryClient, uid, workspace]
  );

  return {
    data: query.data,
    isError: query.isError,
    retry: query.refetch,
    moveToStage,
    isSample: false
  };
}
import { useCallback } from "react";
import { getStageKey, type StageCode, type Workspace } from "@aivi/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, useApiClient } from "@/lib/apiClient";
import { queryKeys } from "@/lib/queryKeys";
import { useSignedInSession } from "@/lib/session";
import type { Account, Rep } from "./types";

interface AccountsData {
  accounts: Account[];
  reps: readonly Rep[];
  isSample: boolean;
}

/** The shared lead data boundary for the Leads, Pipeline, Calls, and Deals screens. */
export function useAccounts(workspace: Workspace) {
  const { user } = useSignedInSession();
  const queryClient = useQueryClient();
  const api = useApiClient();
  const { uid } = user;

  const query = useQuery({
    queryKey: queryKeys.accountList(uid, workspace),
    queryFn: async ({ signal }): Promise<AccountsData> => {
      const loadSample = async (): Promise<AccountsData> => {
        const { fetchSampleAccounts, SAMPLE_REPS } = await import("@/mocks/sampleAccounts");
        return { accounts: await fetchSampleAccounts(user, workspace), reps: SAMPLE_REPS, isSample: true };
      };
      // Component tests exercise the sample-data experience and must not call a configured API.
      if (import.meta.env.MODE === "test") return loadSample();
      try {
        const [{ data: accountData }, { data: userData }] = await Promise.all([
          api.get<{ accounts: Account[] }>("/accounts", { query: { workspace, page: 1, limit: 100 }, signal }),
          api.get<{ users: Array<{ uid: string; fullName: string }> }>("/users", { query: { workspace }, signal })
        ]);
        return { accounts: accountData.accounts, reps: userData.users, isSample: false };
      } catch (error) {
        const canUseSample = !(error instanceof ApiError) || error.status === 0 || error.status === 503;
        if (!canUseSample) throw error;
        return loadSample();
      }
    },
    staleTime: 30_000
  });

  const moveToStage = useCallback(
    async (accountId: string, stage: StageCode) => {
      const key = queryKeys.accountList(uid, workspace);
      const current = queryClient.getQueryData<AccountsData>(key);
      if (!current) return;
      const account = current.accounts.find((item) => item.account_id === accountId);
      if (!account) return;
      if (current.isSample) {
        queryClient.setQueryData<AccountsData>(key, {
          ...current,
          accounts: current.accounts.map((item) => item.account_id === accountId
            ? { ...item, stage, stage_key: getStageKey(stage), last_activity_at: new Date().toISOString() }
            : item)
        });
        return;
      }
      const result = await api.post<{ account: Account }>(`/accounts/${accountId}/transition`, {
        version: account.version,
        to_stage: stage
      });
      queryClient.setQueryData<AccountsData>(key, (previous) => previous && ({
        ...previous,
        accounts: previous.accounts.map((item) => item.account_id === accountId ? result.data.account : item)
      }));
    },
    [api, queryClient, uid, workspace]
  );

  return {
    /** Undefined until loaded. Show skeletons, never zeros. */
    data: query.data,
    isError: query.isError,
    retry: query.refetch,
    moveToStage,
    isSample: query.data?.isSample ?? false
  };
}

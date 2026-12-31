import { useMemo } from "react";
import { STAGES, type StageCode, type Workspace } from "@aivi/shared";
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, useApiClient, type ApiClient } from "@/lib/apiClient";
import { queryKeys } from "@/lib/queryKeys";
import { useSignedInSession } from "@/lib/session";
import type { Account } from "./types";

const CARDS_PER_LOAD = 50;

/** Filters that both `GET /accounts` and `GET /accounts/stage-counts` understand. */
export interface AccountFilters {
  /** A rep's uid, or "unassigned". */
  assigned_rep_uid?: string;
  callback_due?: "overdue" | "today" | "upcoming";
  rotting?: "true";
}

export type AccountSort = "last_activity_desc" | "deal_value_desc" | "next_callback_asc";

export interface AccountListParams extends AccountFilters {
  stage?: StageCode;
  q?: string;
  sort: AccountSort;
  page: number;
  limit: number;
}

interface StageCount {
  stage: StageCode;
  count: number;
  totalValueInr: number;
}

/** What to tell the user about a failed request. The server's own words come first. */
export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return "Something went wrong. Please try again.";
  return [error.message, ...error.fieldIssues.map((issue) => issue.message)].join(" ");
}

async function fetchAccounts(
  api: ApiClient,
  workspace: Workspace,
  params: AccountListParams,
  signal: AbortSignal
): Promise<{ accounts: Account[]; total: number }> {
  const { data, meta } = await api.get<{ accounts: Account[] }>("/accounts", {
    query: { workspace, ...params },
    signal
  });
  if (!meta.pagination) {
    throw new ApiError(200, "INVALID_RESPONSE", "The server sent an unexpected response.");
  }
  return { accounts: data.accounts, total: meta.pagination.total };
}

/** Lead count and value for every stage. The API ignores any stage filter here. */
export function useStageCounts(workspace: Workspace, filters: AccountFilters, enabled = true) {
  const api = useApiClient();
  const { user } = useSignedInSession();
  return useQuery({
    queryKey: queryKeys.stageCounts(user.uid, workspace, { ...filters }),
    queryFn: async ({ signal }) => {
      const { data } = await api.get<{ stages: StageCount[] }>("/accounts/stage-counts", {
        query: { workspace, ...filters },
        signal
      });
      return data.stages;
    },
    enabled
  });
}

export function sumStages(stages: StageCount[]) {
  return {
    count: stages.reduce((sum, { count }) => sum + count, 0),
    openValue: stages
      .filter(({ stage }) => STAGES[stage]?.includedInOpenPipeline)
      .reduce((sum, { totalValueInr }) => sum + totalValueInr, 0)
  };
}

/** One board column, 50 cards at a time. */
export function useStageAccounts(
  workspace: Workspace,
  stage: StageCode,
  params: AccountFilters & { sort: AccountSort; q?: string },
  enabled: boolean
) {
  const api = useApiClient();
  const { user } = useSignedInSession();
  const query = useInfiniteQuery({
    queryKey: queryKeys.stageAccounts(user.uid, workspace, stage, { ...params }),
    queryFn: ({ pageParam, signal }) =>
      fetchAccounts(api, workspace, { ...params, stage, page: pageParam, limit: CARDS_PER_LOAD }, signal),
    initialPageParam: 1,
    getNextPageParam: ({ total }, _pages, page) => (page * CARDS_PER_LOAD < total ? page + 1 : undefined),
    enabled,
    // The API limits requests per office connection, and a board has many columns.
    refetchOnWindowFocus: false
  });
  const accounts = useMemo(() => {
    if (!query.data) return undefined;
    // A lead can shift to the next page while more are loading, so drop repeats.
    const byId = new Map(query.data.pages.flatMap((page) => page.accounts).map((row) => [row.account_id, row]));
    return [...byId.values()];
  }, [query.data]);
  return { ...query, accounts };
}

/** One page of the leads table. */
export function useAccountPage(workspace: Workspace, params: AccountListParams, enabled: boolean) {
  const api = useApiClient();
  const { user } = useSignedInSession();
  const { page, ...filters } = params;
  const query = useQuery({
    // The page comes last, so the placeholder below can tell a new page from a new filter.
    queryKey: [...queryKeys.accountList(user.uid, workspace, { ...filters }), page],
    queryFn: ({ signal }) => fetchAccounts(api, workspace, params, signal),
    enabled,
    // While another page loads, keep the total so the page buttons stay in place.
    placeholderData: (previous, previousQuery) => {
      const previousFilters = previousQuery?.queryKey.slice(0, -1);
      const currentFilters = queryKeys.accountList(user.uid, workspace, { ...filters });
      return JSON.stringify(previousFilters) === JSON.stringify(currentFilters) ? previous : undefined;
    }
  });
  return {
    ...query,
    /** Never the previous page's rows. */
    accounts: query.isPlaceholderData ? undefined : query.data?.accounts,
    total: query.data?.total
  };
}

/** Extra details some stages need. The server decides when they are required. */
export interface StageChangeDetails {
  disqualified_reason?: string;
  demo_scheduled_at?: string;
  demo_link?: string;
}

export interface StageChange {
  account: Account;
  stage: StageCode;
  details?: StageChangeDetails;
}

/**
 * Asks the server to move a lead. It finishes only after the affected data has been fetched
 * again, so the card stays put and locked until then.
 */
export function useChangeStage() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const { user } = useSignedInSession();

  return useMutation({
    mutationFn: ({ account, stage, details }: StageChange) =>
      api.post(`/accounts/${account.account_id}/transition`, {
        ...details,
        version: account.version,
        to_stage: stage
      }),
    onSuccess: async (_result, { account, stage }) => {
      const { workspace } = account;
      // The leads table isn't on screen. Mark it out of date without asking the server again.
      void queryClient.invalidateQueries({
        queryKey: queryKeys.accountList(user.uid, workspace),
        refetchType: "none"
      });
      await Promise.all(
        [
          queryKeys.stageCounts(user.uid, workspace),
          queryKeys.stageAccounts(user.uid, workspace, account.stage),
          queryKeys.stageAccounts(user.uid, workspace, stage)
        ].map((queryKey) => queryClient.invalidateQueries({ queryKey }))
      );
    },
    onError: async (error, { account }) => {
      // The lead on screen is out of date (409) or gone (404).
      if (error instanceof ApiError && (error.isConflict || error.status === 404)) {
        await queryClient.invalidateQueries({ queryKey: queryKeys.accounts(user.uid, account.workspace) });
      }
    }
  });
}

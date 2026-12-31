import type { Workspace } from "@aivi/shared";
import { useQueryClient, type QueryKey } from "@tanstack/react-query";
import { ApiError, useApiClient, type ApiResult } from "@/lib/apiClient";
import { queryKeys } from "@/lib/queryKeys";
import { useSignedInSession } from "@/lib/session";
import { isSampleMode } from "./dataMode";
import { RECLAIM_RULES } from "./reclaim";
import type { Account } from "./types";
import { useSampleActions } from "./useSampleAccounts";

/** The server's limit for one assignment. A test checks it against `bulkAssignSchema`. */
export const MAX_ASSIGN = 500;

/**
 * What admins can do to leads. Each one finishes only after the affected data has been
 * fetched again, and throws if the server refuses.
 */
export interface LeadActions {
  archive: (account: Account) => Promise<void>;
  /** Gives the leads to one rep, all or none. Returns how many were assigned. */
  assign: (accountIds: string[], repUid: string) => Promise<number>;
  /** Applies `RECLAIM_RULES` to the whole workspace. Returns how many were reclaimed. */
  reclaim: () => Promise<number>;
}

/** True when a lead was already archived, so the screen was out of date. */
export function isAlreadyGone(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404;
}

function useLiveActions(workspace: Workspace): LeadActions {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const { user } = useSignedInSession();
  const { uid } = user;

  // Only what is on screen is fetched now. The rest is fetched when it is next opened.
  const refresh = (queryKey: QueryKey) => queryClient.invalidateQueries({ queryKey });
  // Overview and Team show totals from the same leads, so they are out of date too.
  const refreshAll = () => refresh(queryKeys.workspace(uid, workspace));

  async function send<T>(request: Promise<ApiResult<T>>): Promise<T> {
    try {
      return (await request).data;
    } catch (error) {
      if (isAlreadyGone(error)) await refreshAll();
      throw error;
    }
  }

  return {
    archive: async ({ account_id, stage }) => {
      await send(api.delete(`/accounts/${account_id}`));
      // Mark everything as out of date, but fetch only what this lead was part of.
      await queryClient.invalidateQueries({ queryKey: queryKeys.workspace(uid, workspace), refetchType: "none" });
      await Promise.all([
        refresh(queryKeys.stageCounts(uid, workspace)),
        refresh(queryKeys.stageAccounts(uid, workspace, stage)),
        refresh(queryKeys.accountList(uid, workspace))
      ]);
    },
    assign: async (accountIds, repUid) => {
      const { assignedCount } = await send(
        api.post<{ assignedCount: number }>("/accounts/bulk-assign", {
          // Ids arrive as text, but this endpoint wants numbers.
          account_ids: accountIds.map(Number),
          assigned_rep_uid: repUid
        })
      );
      await refreshAll();
      return assignedCount;
    },
    reclaim: async () => {
      const { reclaimedCount } = await send(
        api.post<{ reclaimedCount: number }>("/accounts/reclaim", { workspace, ...RECLAIM_RULES })
      );
      await refreshAll();
      return reclaimedCount;
    }
  };
}

/** The admin actions, sent to the real API or, in sample mode, applied to the invented leads. */
export function useLeadActions(workspace: Workspace): LeadActions {
  const live = useLiveActions(workspace);
  const sample = useSampleActions(workspace);
  return isSampleMode() ? sample : live;
}

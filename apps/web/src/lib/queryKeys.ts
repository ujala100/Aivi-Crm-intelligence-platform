import type { StageCode, Workspace } from "@aivi/shared";
import type { QueryParams } from "./apiClient";

/**
 * Every key starts with the user and the workspace, so one person's or one
 * product's cached data can never be shown to another.
 */
function scope(uid: string, workspace: Workspace) {
  return ["user", uid, "workspace", workspace] as const;
}

export const queryKeys = {
  /** Everything for one workspace. Use it to invalidate broadly. */
  workspace: scope,
  /** The people who work in one workspace. The Team page keeps its own data, in another shape, under "team". */
  teamMembers: (uid: string, workspace: Workspace) => [...scope(uid, workspace), "team-members"] as const,
  accounts: (uid: string, workspace: Workspace) => [...scope(uid, workspace), "accounts"] as const,
  accountList: (uid: string, workspace: Workspace, filters: QueryParams = {}) =>
    [...scope(uid, workspace), "accounts", "list", filters] as const,
  /** One board column. Leave out the filters to match that column under any filters. */
  stageAccounts: (uid: string, workspace: Workspace, stage: StageCode, filters: QueryParams = {}) =>
    [...scope(uid, workspace), "accounts", "stage", stage, filters] as const,
  account: (uid: string, workspace: Workspace, accountId: string) =>
    [...scope(uid, workspace), "accounts", "detail", accountId] as const,
  accountCalls: (uid: string, workspace: Workspace, accountId: string) =>
    [...scope(uid, workspace), "accounts", "calls", accountId] as const,
  stageCounts: (uid: string, workspace: Workspace, filters: QueryParams = {}) =>
    [...scope(uid, workspace), "accounts", "stage-counts", filters] as const,
  analyticsSummary: (uid: string, workspace: Workspace) =>
    [...scope(uid, workspace), "analytics", "summary"] as const
};

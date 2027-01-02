
import { useQuery } from "@tanstack/react-query";
import type { Workspace } from "@aivi/shared";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { useSignedInSession } from "./session";
import { useApiClient } from "./apiClient";
import { queryKeys } from "./queryKeys";

export interface DashboardAnalyticsSummary {
  workspace: Workspace;
  wins: number;
  activeLeadsCount: number;
  openPipelineInr: number;
  committedRevenueInr: number;
  wonRevenueInr: number;
  poolToWinRate: number;
  qualifiedWinRate: number;
  countsByStage: Record<string, number>;
  valueByStageInr: Record<string, number>;
}

export function useDashboardAnalytics() {
  const { user } = useSignedInSession();
  const workspace = useCurrentWorkspace();
  const api = useApiClient();

  return useQuery({
    queryKey: queryKeys.analyticsSummary(user.uid, workspace),
    queryFn: async ({ signal }) => {
      const result = await api.get<DashboardAnalyticsSummary>(
        "/analytics/summary",
        {
          query: { workspace },
          signal
        }
      );

      return result.data;
    }
  });
}

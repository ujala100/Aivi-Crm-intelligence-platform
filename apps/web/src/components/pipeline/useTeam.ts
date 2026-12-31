import { useMemo } from "react";
import type { Workspace } from "@aivi/shared";
import { useQuery } from "@tanstack/react-query";
import { isAdminRole } from "@/lib/access";
import { useApiClient } from "@/lib/apiClient";
import { queryKeys } from "@/lib/queryKeys";
import { useSignedInSession } from "@/lib/session";
import type { Rep, TeamMember } from "./types";

const FIVE_MINUTES = 5 * 60_000;

/**
 * The active people in one workspace. Associates see only their own and unassigned leads,
 * so nothing is loaded for them.
 */
export function useTeam(workspace: Workspace) {
  const api = useApiClient();
  const { user } = useSignedInSession();
  const { data, isError, error, refetch } = useQuery({
    queryKey: queryKeys.teamMembers(user.uid, workspace),
    queryFn: async ({ signal }): Promise<TeamMember[]> => {
      // Same check as `isSampleMode`, written out so production builds drop this import.
      if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCK_AUTH === "true") {
        const { SAMPLE_TEAM } = await import("@/mocks/sampleAccounts");
        return SAMPLE_TEAM.filter((member) => member.assignedProducts.includes(workspace));
      }
      const result = await api.get<{ users: TeamMember[] }>("/users", { query: { workspace }, signal });
      return result.data.users;
    },
    enabled: isAdminRole(user.role),
    staleTime: FIVE_MINUTES
  });

  return {
    /** Names for lead owners. People who have left aren't in it. */
    repNames: useMemo(
      () => new Map([...(data ?? []).map((member) => [member.uid, member.fullName] as const), [user.uid, "You"]]),
      [data, user.uid]
    ),
    /** Choices for the Rep filter, with the signed-in person first. */
    reps: useMemo(
      (): Rep[] => [{ uid: user.uid, fullName: "Me" }, ...(data ?? []).filter(({ uid }) => uid !== user.uid)],
      [data, user.uid]
    ),
    /** The only people the server lets leads be assigned to. Undefined until loaded. */
    associates: useMemo(() => data?.filter(({ role }) => role === "associate"), [data]),
    error: isError ? error : undefined,
    retry: () => void refetch()
  };
}

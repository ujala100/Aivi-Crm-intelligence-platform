import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { MailIcon, MapPinIcon, PhoneIcon } from "lucide-react";
import { useNavigate } from "react-router";
import { useApiClient } from "@/lib/apiClient";
import { useSignedInSession } from "@/lib/session";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatInr } from "@/components/pipeline/format";
import type { Account } from "@/components/pipeline/types";
import { isSampleMode } from "@/components/pipeline/dataMode";
import { getInitials } from "@/lib/initials";
import type { SessionUser } from "@/lib/access";

interface TeamSnapshot {
  users: readonly SessionUser[];
  accounts: Account[];
  sample: boolean;
}

const DAILY_TARGET = 225;

function roleLabel(role: SessionUser["role"]) {
  if (role === "super_admin") return "Super admin";
  if (role === "admin") return "Admin";
  return "Associate";
}

export function TeamPage() {
  const workspace = useCurrentWorkspace();
  const { user } = useSignedInSession();
  const api = useApiClient();
  const navigate = useNavigate();
  const sample = isSampleMode();

  const team = useQuery({
    queryKey: ["user", user.uid, "workspace", workspace, "team"],
    queryFn: async ({ signal }): Promise<TeamSnapshot> => {
      if (sample) {
        const [{ MOCK_USERS }, { fetchSampleAccounts }] = await Promise.all([
          import("@/mocks/mockUsers"),
          import("@/mocks/sampleAccounts")
        ]);
        return {
          users: MOCK_USERS.filter((member) => member.assignedProducts.includes(workspace)),
          accounts: await fetchSampleAccounts(user, workspace),
          sample: true
        };
      }
      const usersResult = await api.get<{ users: SessionUser[] }>("/users", {
        query: { workspace },
        signal
      });
      const accounts: Account[] = [];
      let page = 1;
      for (;;) {
        const result = await api.get<{ accounts: Account[] }>("/accounts", {
          query: { workspace, page, limit: 200 },
          signal
        });
        accounts.push(...result.data.accounts);
        if (page >= (result.meta.pagination?.totalPages ?? 1)) break;
        page += 1;
      }
      return { users: usersResult.data.users, accounts, sample: false };
    }
  });

  const repStats = useMemo(() => {
    const members = team.data?.users ?? [];
    const accounts = team.data?.accounts ?? [];
    const now = Date.now();
    return members.map((member) => {
      const owned = accounts.filter((account) =>
        account.assigned_rep_uid === member.uid && account.stage !== 0
      );
      return {
        member,
        activeLeads: owned.length,
        pipelineValue: owned.reduce((sum, account) => sum + Number(account.deal_value_inr), 0),
        callsCount: sample
          ? (member.uid === "mock_rep_1" ? 12 : member.uid === "mock_rep_2" ? 9 : 0)
          : undefined,
        signedCount: owned.filter((account) => account.stage >= 8).length,
        overdueCount: owned.filter((account) =>
          account.next_callback_at !== null && new Date(account.next_callback_at).getTime() < now
        ).length
      };
    });
  }, [sample, team.data]);

  const totalPipeline = repStats.reduce((sum, rep) => sum + rep.pipelineValue, 0);
  const totalCalls = repStats.reduce((sum, rep) => sum + (rep.callsCount ?? 0), 0);
  const totalWins = repStats.reduce((sum, rep) => sum + rep.signedCount, 0);

  if (team.isLoading) {
    return <div className="rounded-[20px] border border-border bg-card p-8 text-center text-sm text-muted-foreground" aria-busy="true">Loading team…</div>;
  }
  if (team.isError) {
    return <div role="alert" className="rounded-[20px] border border-destructive/30 bg-destructive/10 p-5">
      <p className="font-medium">Team data could not be loaded.</p>
      <Button className="mt-3" size="sm" variant="outline" onClick={() => void team.refetch()}>Try again</Button>
    </div>;
  }

  return (
    <div className="space-y-4">
      <header>
        <p className="text-xs font-medium text-muted-foreground">{WORKSPACE_LABELS[workspace].productName} · Admin only</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight tabular-nums">Team ({repStats.length})</h1>
        <p className="mt-1 text-sm text-muted-foreground">Monitor each rep&apos;s call pace, overdue callbacks, and wins so you can support overloaded teammates.</p>
      </header>

      {team.data?.sample && <Badge variant="amber">Sample data · team call metrics and territories TODO(api)</Badge>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-[20px] bg-gradient-to-br from-primary to-primary-hover p-5 text-primary-foreground">
          <p className="text-xs font-medium text-primary-foreground/80">Total owned pipeline</p>
          <p className="mt-2 text-3xl font-bold leading-none tabular-nums">{formatInr(totalPipeline)}</p>
          <p className="mt-2 text-xs text-primary-foreground/80">Across {repStats.length} active reps</p>
        </div>
        <div className="rounded-[20px] border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">Total calls logged</p>
          <p className="mt-2 text-4xl font-bold leading-none tabular-nums">{team.data?.sample ? totalCalls : "—"}</p>
          <p className="mt-2 text-xs text-muted-foreground">{team.data?.sample ? `Target ${DAILY_TARGET} per rep` : "Team call rollup TODO(api)"}</p>
        </div>
        <div className="rounded-[20px] border border-border bg-card p-5">
          <p className="text-xs font-medium text-muted-foreground">Signed &amp; pilot</p>
          <p className="mt-2 text-4xl font-bold leading-none text-emerald-700 tabular-nums">{totalWins}</p>
          <p className="mt-2 text-xs text-muted-foreground">Across all reps</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {repStats.map(({ member, activeLeads, pipelineValue, callsCount, signedCount, overdueCount }) => (
          <article key={member.uid} className="space-y-4 rounded-[20px] border border-border bg-card p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-full border border-border bg-secondary text-sm font-semibold text-primary">
                  {getInitials(member.fullName)}
                </div>
                <div>
                  <p className="font-semibold">{member.fullName}</p>
                  <p className="text-xs text-muted-foreground">{member.assignedProducts.includes(workspace) ? WORKSPACE_LABELS[workspace].productName : "Workspace member"}</p>
                </div>
              </div>
              <Badge variant={member.role === "associate" ? "neutral" : "purple"}>{roleLabel(member.role)}</Badge>
            </div>

            <div className="space-y-1.5 text-xs text-muted-foreground">
              <p className="flex items-center gap-2"><MailIcon />{member.email}</p>
              <p className="flex items-center gap-2"><PhoneIcon />Not listed</p>
              <p className="flex items-center gap-2"><MapPinIcon />{WORKSPACE_LABELS[workspace].productName}</p>
            </div>

            <div className="grid grid-cols-4 gap-2 border-t border-border pt-3 text-center text-xs">
              {[
                ["Active", activeLeads],
                ["Calls", callsCount === undefined ? "—" : `${callsCount} / ${DAILY_TARGET}`],
                ["Overdue", overdueCount],
                ["Wins", signedCount]
              ].map(([label, value]) => (
                <div key={label} className="rounded-[10px] bg-muted p-2">
                  <p className="text-muted-foreground">{label}</p>
                  <p className={`font-bold tabular-nums ${label === "Overdue" && overdueCount > 0 ? "text-destructive" : "text-foreground"}`}>{value}</p>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3 pt-0.5 text-sm">
              <div><span className="text-muted-foreground">Owned: </span><span className="font-semibold text-primary tabular-nums">{formatInr(pipelineValue)}</span></div>
              {overdueCount > 0 && (
                <Button size="sm" variant="outline" onClick={() => navigate(`/${workspace}/leads?callback=overdue`)}>
                  View overdue
                </Button>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

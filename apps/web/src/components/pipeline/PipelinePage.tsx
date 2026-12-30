import { useMemo, useState } from "react";
import { STAGES, type StageCode } from "@aivi/shared";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "@/components/ui/toast";
import { isAdminRole } from "@/lib/access";
import { useSignedInSession } from "@/lib/session";
import {
  applyBaseFilters,
  applyQuickFilters,
  BOARD_STAGES,
  getOpenPipelineValue,
  getStates,
  isDue,
  isStalled,
  sortAccounts
} from "./filters";
import { formatRep } from "./format";
import { LeadCard } from "./LeadCard";
import { PipelineFilters, type PipelineFilterValues } from "./PipelineFilters";
import { StageColumn, stageColumnId } from "./StageColumn";
import { SummaryCards } from "./SummaryCards";
import type { Account } from "./types";
import { QuickPitchDialog } from "./QuickPitchDialog";
import { LeadDrawer } from "@/components/leads/LeadDrawer";
import { LogCallSheet } from "@/components/calls/LogCallSheet";
import { useAccounts } from "./useAccounts";

const NO_FILTERS: PipelineFilterValues = {
  mineOnly: false,
  state: null,
  partner: null,
  quick: new Set(),
  sort: "longest_waiting"
};

export function PipelinePage() {
  const workspace = useCurrentWorkspace();
  const { user } = useSignedInSession();
  const { data, isError, retry, moveToStage, isSample } = useAccounts(workspace);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [pitchAccount, setPitchAccount] = useState<Account | null>(null);
  const [detailAccount, setDetailAccount] = useState<Account | null>(null);
  const [callingAccount, setCallingAccount] = useState<Account | null>(null);

  const view = useMemo(() => {
    if (!data) return undefined;
    const now = new Date();
    // The cards and chip counts follow the main filters. The chips narrow only the board.
    const base = applyBaseFilters(data.accounts, {
      ownerUid: filters.mineOnly ? user.uid : null,
      state: filters.state,
      partner: filters.partner
    });
    const visible = sortAccounts(applyQuickFilters(base, filters.quick, now), filters.sort);
    return {
      now,
      visible,
      summary: {
        total: base.length,
        due: base.filter((account) => isDue(account, now)).length,
        stalled: base.filter((account) => isStalled(account, now)).length,
        openValue: getOpenPipelineValue(base)
      }
    };
  }, [data, filters, user.uid]);

  const states = useMemo(() => getStates(data?.accounts ?? []), [data]);

  const repNames = useMemo(() => new Map(data?.reps.map((rep) => [rep.uid, rep.fullName])), [data]);

  const handleStageChange = async (account: Account, stage: StageCode) => {
    try {
      await moveToStage(account.account_id, stage);
      toast.success(`${account.name} moved to ${STAGES[stage]?.labels[workspace]}`);
    } catch {
      toast.error("The stage could not be updated. Refresh the board and try again.");
    }
    // The card leaves this column, so keep keyboard users where they were working.
    setTimeout(() => document.getElementById(stageColumnId(account.stage))?.focus({ preventScroll: true }));
  };

  if (isError) {
    return (
      <Card role="alert" className="px-6 py-16 text-center">
        <h2 className="text-lg font-semibold">The pipeline didn’t load</h2>
        <Button className="mt-4" onClick={() => void retry()}>
          Try again
        </Button>
      </Card>
    );
  }

  const nothingMatches = view !== undefined && view.visible.length === 0;

  return (
    <div className="space-y-4">
      {isSample && <Badge variant="amber">Sample data · TODO(api) · changes aren’t saved</Badge>}
      <SummaryCards summary={view?.summary} />
      <PipelineFilters
        values={filters}
        onChange={(changes) => setFilters((current) => ({ ...current, ...changes }))}
        states={states}
        counts={view?.summary}
      />
      {nothingMatches ? (
        <Card className="px-6 py-16 text-center">
          <h2 className="text-lg font-semibold">No leads match these filters</h2>
          <Button variant="outline" className="mt-4" onClick={() => setFilters(NO_FILTERS)}>
            Clear filters
          </Button>
        </Card>
      ) : (
        <div
          role="region"
          aria-label="Pipeline board"
          aria-busy={!view}
          tabIndex={0}
          // `relative` keeps the hidden screen-reader text inside the scroll area.
          className="scrollbar-slim relative -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto rounded-lg px-4 pb-3 outline-none focus-visible:ring-2 focus-visible:ring-ring lg:-mx-7 lg:scroll-px-7 lg:px-7"
        >
          {BOARD_STAGES.map((stage) => (
            <StageColumn
              key={stage.code}
              stage={stage}
              workspace={workspace}
              accounts={view?.visible.filter((account) => account.stage === stage.code)}
              renderCard={(account) => (
                <LeadCard
                  key={account.account_id}
                  account={account}
                  repName={formatRep(repNames, account.assigned_rep_uid)}
                  canArchive={isAdminRole(user.role)}
                  now={view!.now}
                  onStageChange={handleStageChange}
                  onQuickPitch={setPitchAccount}
                  onOpenAccount={setDetailAccount}
                />
              )}
            />
          ))}
        </div>
      )}
      <QuickPitchDialog account={pitchAccount} open={!!pitchAccount} onOpenChange={(open) => !open && setPitchAccount(null)} />
      <LeadDrawer account={detailAccount} open={!!detailAccount} onOpenChange={(open) => !open && setDetailAccount(null)} onLogCall={(account) => { setDetailAccount(null); setCallingAccount(account); }} />
      <LogCallSheet account={callingAccount} open={!!callingAccount} onOpenChange={(open) => !open && setCallingAccount(null)} />
    </div>
  );
}

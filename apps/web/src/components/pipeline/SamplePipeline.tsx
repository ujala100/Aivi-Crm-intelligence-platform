import { useMemo, useState } from "react";
import { STAGES, type StageCode } from "@aivi/shared";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { Badge } from "@/components/ui/badge";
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
  sortAccounts,
  sumDealValue
} from "./filters";
import { formatRep } from "./format";
import { LeadCard } from "./LeadCard";
import { PipelineBoard } from "./PipelineBoard";
import { PipelineFilters, type PipelineFilterValues } from "./PipelineFilters";
import { ColumnSkeleton, EmptyColumn, StageColumn, stageColumnId } from "./StageColumn";
import { LoadError, NoMatches } from "./StatusCards";
import { SummaryCards } from "./SummaryCards";
import type { Account } from "./types";
import { useSampleAccounts } from "./useSampleAccounts";

const NO_FILTERS: PipelineFilterValues = {
  mineOnly: false,
  state: null,
  partner: null,
  quick: new Set(),
  sort: "longest_waiting"
};

/** The board with invented leads. Filtering and totals happen in the browser. */
export function SamplePipeline() {
  const workspace = useCurrentWorkspace();
  const { user } = useSignedInSession();
  const { data, isError, retry, moveToStage } = useSampleAccounts(workspace);
  const [filters, setFilters] = useState(NO_FILTERS);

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

  const handleStageChange = (account: Account, stage: StageCode) => {
    moveToStage(account.account_id, stage);
    toast.success(`${account.name} moved to ${STAGES[stage]?.labels[workspace]}`);
    // The card leaves this column, so keep keyboard users where they were working.
    setTimeout(() => document.getElementById(stageColumnId(account.stage))?.focus({ preventScroll: true }));
  };

  if (isError) return <LoadError title="The pipeline didn’t load" onRetry={() => void retry()} />;

  return (
    <div className="space-y-4">
      <Badge variant="amber">Sample data: changes aren’t saved</Badge>
      <SummaryCards summary={view?.summary} />
      <PipelineFilters
        values={filters}
        onChange={(changes) => setFilters((current) => ({ ...current, ...changes }))}
        states={states}
        counts={view?.summary}
      />
      {view?.visible.length === 0 ? (
        <NoMatches onClear={() => setFilters(NO_FILTERS)} />
      ) : (
        <PipelineBoard busy={!view}>
          {BOARD_STAGES.map((stage) => {
            const accounts = view?.visible.filter((account) => account.stage === stage.code);
            return (
              <StageColumn
                key={stage.code}
                stage={stage}
                workspace={workspace}
                totals={accounts && { count: accounts.length, value: sumDealValue(accounts) }}
              >
                {!accounts && <ColumnSkeleton />}
                {accounts?.length === 0 && <EmptyColumn />}
                {accounts?.map((account) => (
                  <LeadCard
                    key={account.account_id}
                    account={account}
                    repName={formatRep(repNames, account.assigned_rep_uid)}
                    canArchive={isAdminRole(user.role)}
                    now={view!.now}
                    onStageChange={handleStageChange}
                  />
                ))}
              </StageColumn>
            );
          })}
        </PipelineBoard>
      )}
    </div>
  );
}

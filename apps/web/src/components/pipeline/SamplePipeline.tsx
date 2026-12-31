import { useMemo, useState } from "react";
import { STAGES, type StageCode } from "@aivi/shared";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { toast } from "@/components/ui/toast";
import { isAdminRole } from "@/lib/access";
import { useSignedInSession } from "@/lib/session";
import { ArchiveDialog } from "./ArchiveDialog";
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
import { focusSoon } from "./focus";
import { formatRep } from "./format";
import { LeadCard } from "./LeadCard";
import { PipelineBoard } from "./PipelineBoard";
import { PipelineFilters, type PipelineFilterValues } from "./PipelineFilters";
import { ReclaimButton } from "./ReclaimButton";
import { ColumnSkeleton, EmptyColumn, StageColumn, stageColumnId } from "./StageColumn";
import { LoadError, NoMatches } from "./StatusCards";
import { PipelineChrome, type PipelineView } from "./PipelineChrome";
import { SummaryCards } from "./SummaryCards";
import type { Account } from "./types";
import { useSampleAccounts } from "./useSampleAccounts";
import { useTeam } from "./useTeam";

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
  const accounts = data?.accounts;
  const { repNames } = useTeam(workspace);
  const isAdmin = isAdminRole(user.role);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [archiving, setArchiving] = useState<Account | null>(null);
  const [search, setSearch] = useState("");
  const [selectedView, setSelectedView] = useState<PipelineView>("board");

  const view = useMemo(() => {
    if (!accounts) return undefined;
    const now = new Date();
    // The cards and chip counts follow the main filters. The chips narrow only the board.
    const base = applyBaseFilters(accounts, {
      ownerUid: filters.mineOnly ? user.uid : null,
      state: filters.state,
      partner: filters.partner
    });
    const query = search.trim().toLowerCase();
    const matches = base.filter((account) => !query || [account.name, account.city, account.state_region, account.assigned_rep_uid].some((value) => value?.toLowerCase().includes(query)));
    const visible = sortAccounts(applyQuickFilters(matches, filters.quick, now), filters.sort);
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
  }, [accounts, filters, user.uid, search]);

  const states = useMemo(() => getStates(accounts ?? []), [accounts]);

  const handleStageChange = (account: Account, stage: StageCode) => {
    moveToStage(account.account_id, stage);
    toast.success(`${account.name} moved to ${STAGES[stage]?.labels[workspace]}`);
    // The card leaves this column, so keep keyboard users where they were working.
    focusSoon(stageColumnId(account.stage));
  };

  if (isError) return <LoadError title="The pipeline didn’t load" onRetry={() => void retry()} />;

  const boardStages = selectedView === "closed" ? BOARD_STAGES.filter((stage) => stage.code === 0 || stage.code >= 8) : selectedView === "all" ? BOARD_STAGES : BOARD_STAGES.filter((stage) => stage.code >= 1 && stage.code <= 7);
  const stageTotals = accounts?.reduce((rows, account) => { const row = rows.find((item) => item.stage === account.stage); if (row) { row.count++; row.totalValueInr += Number(account.deal_value_inr); } else rows.push({ stage: account.stage, count: 1, totalValueInr: Number(account.deal_value_inr) }); return rows; }, [] as { stage: StageCode; count: number; totalValueInr: number }[]);
  const activeTotal = view?.visible.filter((account) => STAGES[account.stage]?.includedInOpenPipeline).length;
  return (
    <PipelineChrome workspace={workspace} total={activeTotal} openValue={view?.summary.openValue} stageTotals={stageTotals} search={search} onSearch={setSearch} view={selectedView} onView={setSelectedView} sample>
    <div className="space-y-4">
      <PipelineFilters
        values={filters}
        onChange={(changes) => setFilters((current) => ({ ...current, ...changes }))}
        states={states}
        counts={view?.summary}
        action={isAdmin && <ReclaimButton workspace={workspace} />}
      />
      <SummaryCards summary={view?.summary} />
      {view?.visible.length === 0 ? (
        <NoMatches onClear={() => setFilters(NO_FILTERS)} />
      ) : (
        <PipelineBoard busy={!view}>
          {boardStages.map((stage) => {
            const cards = view?.visible.filter((account) => account.stage === stage.code);
            return (
              <StageColumn
                key={stage.code}
                stage={stage}
                workspace={workspace}
                totals={cards && { count: cards.length, value: sumDealValue(cards) }}
              >
                {!cards && <ColumnSkeleton />}
                {cards?.length === 0 && <EmptyColumn />}
                {cards?.map((account) => (
                  <LeadCard
                    key={account.account_id}
                    account={account}
                    repName={formatRep(repNames, account.assigned_rep_uid)}
                    now={view!.now}
                    sampleData
                    onStageChange={handleStageChange}
                    onArchive={isAdmin ? setArchiving : undefined}
                  />
                ))}
              </StageColumn>
            );
          })}
        </PipelineBoard>
      )}
      {archiving && <ArchiveDialog account={archiving} onClose={() => setArchiving(null)} />}
    </div>
    </PipelineChrome>
  );
}

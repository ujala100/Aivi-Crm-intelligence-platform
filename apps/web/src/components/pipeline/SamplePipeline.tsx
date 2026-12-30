import { useMemo, useState } from "react";
import { STAGES, type StageCode } from "@aivi/shared";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { Badge } from "@/components/ui/badge";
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
  const { accounts, isError, retry, moveToStage } = useSampleAccounts(workspace);
  const { repNames } = useTeam(workspace);
  const isAdmin = isAdminRole(user.role);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [archiving, setArchiving] = useState<Account | null>(null);

  const view = useMemo(() => {
    if (!accounts) return undefined;
    const now = new Date();
    // The cards and chip counts follow the main filters. The chips narrow only the board.
    const base = applyBaseFilters(accounts, {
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
  }, [accounts, filters, user.uid]);

  const states = useMemo(() => getStates(accounts ?? []), [accounts]);

  const handleStageChange = (account: Account, stage: StageCode) => {
    moveToStage(account.account_id, stage);
    toast.success(`${account.name} moved to ${STAGES[stage]?.labels[workspace]}`);
    // The card leaves this column, so keep keyboard users where they were working.
    focusSoon(stageColumnId(account.stage));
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
        action={isAdmin && <ReclaimButton workspace={workspace} />}
      />
      {view?.visible.length === 0 ? (
        <NoMatches onClear={() => setFilters(NO_FILTERS)} />
      ) : (
        <PipelineBoard busy={!view}>
          {BOARD_STAGES.map((stage) => {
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
  );
}

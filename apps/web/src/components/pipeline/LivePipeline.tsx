import { useMemo, useRef, useState } from "react";
import { STAGES, type StageCode } from "@aivi/shared";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { toast } from "@/components/ui/toast";
import { isAdminRole } from "@/lib/access";
import { ApiError } from "@/lib/apiClient";
import { useSignedInSession } from "@/lib/session";
import { ArchiveDialog } from "./ArchiveDialog";
import { BOARD_STAGES, isClosingStage, type Sort } from "./filters";
import { focusSoon } from "./focus";
import { formatRep } from "./format";
import { LeadCard, stageSelectId } from "./LeadCard";
import { UNASSIGNED } from "./leadFilters";
import { LiveStageColumn } from "./LiveStageColumn";
import { PipelineBoard } from "./PipelineBoard";
import { PipelineFilters, type PipelineFilterValues } from "./PipelineFilters";
import { ReclaimButton } from "./ReclaimButton";
import { stageColumnId } from "./StageColumn";
import { StageChangeDialog } from "./StageChangeDialog";
import { LoadError, NoLeads, NoMatches, RefreshError } from "./StatusCards";
import { PipelineChrome, type PipelineView } from "./PipelineChrome";
import { SummaryCards } from "./SummaryCards";
import type { Account } from "./types";
import {
  getErrorMessage,
  sumStages,
  useChangeStage,
  useStageCounts,
  type AccountFilters,
  type AccountSort,
  type StageChange,
  type StageChangeDetails
} from "./useLiveAccounts";
import { useTeam } from "./useTeam";

// TODO(Vinith): add these when the API supports them: State and Partner filters, a "longest
// waiting" sort and a "due today or earlier" filter.
const API_SORTS: Partial<Record<Sort, AccountSort>> = {
  next_callback: "next_callback_asc",
  highest_value: "deal_value_desc",
  recently_active: "last_activity_desc"
};
const LIVE_SORTS = Object.keys(API_SORTS) as Sort[];

const NO_FILTERS: PipelineFilterValues = {
  mineOnly: false,
  state: null,
  partner: null,
  quick: new Set(),
  sort: "next_callback"
};

/** The API takes one rep at a time, so "My leads" and "Unassigned" switch each other off. */
function changeFilters(current: PipelineFilterValues, changes: Partial<PipelineFilterValues>): PipelineFilterValues {
  const next = { ...current, ...changes };
  if (!next.mineOnly || !next.quick.has("unassigned")) return next;
  return changes.mineOnly
    ? { ...next, quick: new Set([...next.quick].filter((filter) => filter !== "unassigned")) }
    : { ...next, mineOnly: false };
}

/** The board with the real API. The server filters, sorts, counts and decides on every move. */
export function LivePipeline() {
  const workspace = useCurrentWorkspace();
  const { user } = useSignedInSession();
  const { repNames } = useTeam(workspace);
  const isAdmin = isAdminRole(user.role);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [search, setSearch] = useState("");
  const [view, setView] = useState<PipelineView>("board");
  const [asking, setAsking] = useState<{ account: Account; stage: 0 | 5; error?: string } | null>(null);
  const [archiving, setArchiving] = useState<Account | null>(null);
  const [savingIds, setSavingIds] = useState<ReadonlySet<string>>(new Set());
  const { mutateAsync: changeStage } = useChangeStage();
  const boardRef = useRef<HTMLDivElement>(null);

  const { mineOnly, quick, sort } = filters;
  const mine: AccountFilters = mineOnly ? { assigned_rep_uid: user.uid } : {};
  const boardFilters: AccountFilters = {
    ...mine,
    ...(quick.has("unassigned") && { assigned_rep_uid: UNASSIGNED }),
    ...(quick.has("due") && { callback_due: "overdue" }),
    ...(quick.has("stalled") && { rotting: "true" })
  };
  // The cards and chip counts follow "My leads". The chips narrow only the board.
  const all = useStageCounts(workspace, mine);
  const overdue = useStageCounts(workspace, { ...mine, callback_due: "overdue" });
  const stalled = useStageCounts(workspace, { ...mine, rotting: "true" });
  // Without chips this is the same request as `all`, so it isn't sent twice.
  const board = useStageCounts(workspace, boardFilters);

  const summary = all.data &&
    overdue.data &&
    stalled.data && {
      total: sumStages(all.data).count,
      openValue: sumStages(all.data).openValue,
      due: sumStages(overdue.data).count,
      stalled: sumStages(stalled.data).count
    };
  const activeTotal = all.data?.filter(({ stage }) => STAGES[stage]?.includedInOpenPipeline).reduce((sum, row) => sum + row.count, 0);
  // The API's counts ignore stages, so "Closing stages" chooses which columns to show.
  const stages = (view === "closed"
    ? BOARD_STAGES.filter((stage) => stage.code === 0 || stage.code >= 8)
    : view === "all" ? BOARD_STAGES : BOARD_STAGES.filter((stage) => stage.code >= 1 && stage.code <= 7))
    .filter((stage) => !quick.has("closing") || isClosingStage(stage.code));
  const shownCounts = board.data?.filter(({ stage }) => stages.some(({ code }) => code === stage));

  // Overdue is judged from when the counts were last loaded, like the numbers beside it.
  const now = useMemo(() => new Date(board.dataUpdatedAt), [board.dataUpdatedAt]);

  const setSaving = (id: string, saving: boolean) =>
    setSavingIds((current) => {
      const next = new Set(current);
      if (saving) next.add(id);
      else next.delete(id);
      return next;
    });

  const submit = async (change: StageChange) => {
    const { account, stage } = change;
    const id = account.account_id;
    setSaving(id, true);
    try {
      await changeStage(change);
      setAsking(null);
      toast.success(`${account.name} moved to ${STAGES[stage]?.labels[account.workspace]}`);
      focusSoon(stageColumnId(account.stage));
    } catch (error) {
      const message = getErrorMessage(error);
      const isOutOfDate = error instanceof ApiError && (error.isConflict || error.status === 404);
      if (change.details && !isOutOfDate) {
        // Keep the dialog open so the answer can be corrected or sent again.
        setAsking((current) => current && { ...current, error: message });
      } else {
        setAsking(null);
        toast.error(message);
        focusSoon(stageSelectId(id), stageColumnId(account.stage));
      }
    } finally {
      setSaving(id, false);
    }
  };

  const handleStageChange = (account: Account, stage: StageCode) => {
    if (stage === 0 || (stage === 5 && !account.demo_scheduled_at)) setAsking({ account, stage });
    else void submit({ account, stage });
  };

  const cancelAsking = () => {
    if (asking) focusSoon(stageSelectId(asking.account.account_id));
    setAsking(null);
  };

  const failed = [all, overdue, stalled, board].filter((query) => query.isError);
  const retry = () => failed.forEach((query) => void query.refetch());

  if (failed.some((query) => !query.data)) {
    return (
      <LoadError title="The pipeline didn’t load" message={getErrorMessage(failed[0]?.error)} onRetry={retry} />
    );
  }

  const nothingToShow = shownCounts !== undefined && sumStages(shownCounts).count === 0;
  const isFiltered = mineOnly || quick.size > 0;

  return (
    <PipelineChrome workspace={workspace} total={activeTotal} openValue={summary?.openValue} stageTotals={all.data} search={search} onSearch={setSearch} view={view} onView={setView}>
    <div className="space-y-4">
      {failed.length > 0 && <RefreshError message={getErrorMessage(failed[0]?.error)} onRetry={retry} />}
      <SummaryCards summary={summary} dueLabel="Overdue" />
      <PipelineFilters
        values={filters}
        onChange={(changes) => setFilters((current) => changeFilters(current, changes))}
        states={undefined}
        counts={summary}
        action={isAdmin && <ReclaimButton workspace={workspace} />}
        sorts={LIVE_SORTS}
        dueLabel="Overdue"
      />
      {nothingToShow && isFiltered && <NoMatches onClear={() => setFilters(NO_FILTERS)} />}
      {nothingToShow && !isFiltered && <NoLeads />}
      {!nothingToShow && (
        <PipelineBoard ref={boardRef} busy={!board.data}>
          {stages.map((stage) => {
            const count = board.data?.find((row) => row.stage === stage.code);
            return (
              <LiveStageColumn
                key={stage.code}
                stage={stage}
                workspace={workspace}
                params={{ ...boardFilters, sort: API_SORTS[sort] ?? "next_callback_asc", ...(search.trim() && { q: search.trim() }) }}
                totals={board.data && { count: count?.count ?? 0, value: count?.totalValueInr ?? 0 }}
                boardRef={boardRef}
                renderCard={(account) => (
                  <LeadCard
                    key={account.account_id}
                    account={account}
                    repName={formatRep(repNames, account.assigned_rep_uid)}
                    now={now}
                    saving={savingIds.has(account.account_id)}
                    onStageChange={handleStageChange}
                    onArchive={isAdmin ? setArchiving : undefined}
                  />
                )}
              />
            );
          })}
        </PipelineBoard>
      )}
      {asking && (
        <StageChangeDialog
          leadName={asking.account.name}
          workspace={asking.account.workspace}
          toStage={asking.stage}
          saving={savingIds.has(asking.account.account_id)}
          error={asking.error}
          onConfirm={(details: StageChangeDetails) => void submit({ ...asking, details })}
          onCancel={cancelAsking}
        />
      )}
      {archiving && <ArchiveDialog account={archiving} onClose={() => setArchiving(null)} />}
    </div>
    </PipelineChrome>
  );
}

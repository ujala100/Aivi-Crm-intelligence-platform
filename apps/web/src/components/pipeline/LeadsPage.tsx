import { useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { isAdminRole } from "@/lib/access";
import { useSignedInSession } from "@/lib/session";
import { ArchiveDialog } from "./ArchiveDialog";
import { AssignDialog } from "./AssignDialog";
import { ASSIGN_BUTTON_ID, focusSoon, SELECT_PAGE_ID } from "./focus";
import { NO_LEAD_FILTERS, type LeadFilterValues } from "./leadFilters";
import { LeadsFilters } from "./LeadsFilters";
import { LeadsTable } from "./LeadsTable";
import { Pagination } from "./Pagination";
import { LoadError, NoLeads, NoMatches, RefreshError } from "./StatusCards";
import { ReclaimButton } from "./ReclaimButton";
import type { Account } from "./types";
import { useLeadsPage } from "./useLeadsPage";
import { useTeam } from "./useTeam";

const PAGE_SIZE = 10;
const NONE: ReadonlySet<string> = new Set();

export function LeadsPage() {
  const { key } = useLocation();
  const [params] = useSearchParams();
  // The top bar searches by opening /leads?q=… The key starts each of those searches afresh.
  return <LeadsView key={key} initialSearch={params.get("q") ?? ""} />;
}

function LeadsView({ initialSearch }: { initialSearch: string }) {
  const workspace = useCurrentWorkspace();
  const { user } = useSignedInSession();
  const [filters, setFilters] = useState<LeadFilterValues>({ ...NO_LEAD_FILTERS, search: initialSearch });
  const [page, setPage] = useState(1);
  const [assigning, setAssigning] = useState(false);
  const [archiving, setArchiving] = useState<Account | null>(null);
  const [selectedIds, setSelectedIds] = useState(NONE);
  const { repNames, reps } = useTeam(workspace);
  const isAdmin = isAdminRole(user.role);

  const { isSample, accounts, total, states, now, error, retry } = useLeadsPage(
    workspace,
    filters,
    page,
    PAGE_SIZE
  );

  // The last page can disappear when leads are moved or archived.
  const pageCount = Math.max(1, Math.ceil((total ?? 0) / PAGE_SIZE));
  if (total !== undefined && page > pageCount) setPage(pageCount);

  const isFiltered = Object.values(filters).some((value) => value !== null && value !== "");

  const changeFilters = (changes: Partial<LeadFilterValues>) => {
    setFilters((current) => ({ ...current, ...changes }));
    setPage(1);
    // Never keep leads selected that the new filters may hide.
    setSelectedIds(NONE);
  };

  const changeSelection = (accountIds: string[], selected: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      for (const id of accountIds) {
        if (selected) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  };

  const clearSelection = () => {
    setSelectedIds(NONE);
    // The bulk actions disappear, so keep keyboard users at the table.
    focusSoon(SELECT_PAGE_ID, "main");
  };

  return (
    <div className="space-y-4">
      {isSample && <Badge variant="amber">Sample data: changes aren’t saved</Badge>}
      {error && accounts && <RefreshError message={error} onRetry={retry} />}
      <LeadsFilters
        workspace={workspace}
        values={filters}
        onChange={changeFilters}
        states={states}
        reps={reps}
        resultCount={total}
        action={isAdmin && <ReclaimButton workspace={workspace} />}
      />
      {isAdmin && selectedIds.size > 0 && (
        <div
          role="group"
          aria-label="Bulk actions"
          className="flex flex-wrap items-center gap-2 rounded-xl bg-secondary px-4 py-2 text-secondary-foreground"
        >
          <p role="status" className="mr-1 text-xs font-semibold tabular-nums">
            {selectedIds.size} selected
          </p>
          <Button id={ASSIGN_BUTTON_ID} size="sm" onClick={() => setAssigning(true)}>
            Assign to rep
          </Button>
          {/* TODO(Vinith): connect to the CSV export. */}
          <Button size="sm" variant="outline" disabled title="Coming soon">
            Export
          </Button>
          <Button variant="link" size="sm" className="ml-auto px-0" onClick={clearSelection}>
            Clear selection
          </Button>
        </div>
      )}
      {error && !accounts ? (
        <LoadError title="The leads didn’t load" message={error} onRetry={retry} />
      ) : total === 0 ? (
        isFiltered ? (
          <NoMatches onClear={() => changeFilters(NO_LEAD_FILTERS)} />
        ) : (
          <NoLeads />
        )
      ) : (
        <Card className="overflow-hidden">
          <LeadsTable
            workspace={workspace}
            accounts={accounts}
            repNames={repNames}
            now={now}
            selection={isAdmin ? { ids: selectedIds, onChange: changeSelection } : undefined}
            onArchive={isAdmin ? setArchiving : undefined}
          />
          {total !== undefined && (
            <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />
          )}
        </Card>
      )}
      {assigning && (
        <AssignDialog
          workspace={workspace}
          accountIds={[...selectedIds]}
          onDone={() => {
            setAssigning(false);
            clearSelection();
          }}
          onCancel={() => {
            setAssigning(false);
            focusSoon(ASSIGN_BUTTON_ID);
          }}
        />
      )}
      {archiving && (
        <ArchiveDialog
          account={archiving}
          onClose={(removed) => {
            setArchiving(null);
            if (removed) changeSelection([archiving.account_id], false);
          }}
        />
      )}
    </div>
  );
}

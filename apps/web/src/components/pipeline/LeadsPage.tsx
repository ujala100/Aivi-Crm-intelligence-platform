import { useMemo, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { isAdminRole } from "@/lib/access";
import { useSignedInSession } from "@/lib/session";
import { getStates, sortAccounts } from "./filters";
import { applyLeadFilters, NO_LEAD_FILTERS, type LeadFilterValues } from "./leadFilters";
import { LeadsFilters } from "./LeadsFilters";
import { LeadsTable, SELECT_PAGE_ID } from "./LeadsTable";
import { Pagination } from "./Pagination";
import { useAccounts } from "./useAccounts";
import { LeadDrawer } from "@/components/leads/LeadDrawer";
import { LogCallSheet } from "@/components/calls/LogCallSheet";
import type { Account } from "./types";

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
  const { data, isError, retry, isSample } = useAccounts(workspace);
  const [filters, setFilters] = useState<LeadFilterValues>({ ...NO_LEAD_FILTERS, search: initialSearch });
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState(NONE);
  const [detailAccount, setDetailAccount] = useState<Account | null>(null);
  const [callingAccount, setCallingAccount] = useState<Account | null>(null);
  const canUseBulkActions = isAdminRole(user.role);

  const { leads, now } = useMemo(() => {
    const now = new Date();
    return { now, leads: data && sortAccounts(applyLeadFilters(data.accounts, filters, now), "recently_active") };
  }, [data, filters]);

  const states = useMemo(() => getStates(data?.accounts ?? []), [data]);
  const repNames = useMemo(() => new Map(data?.reps.map((rep) => [rep.uid, rep.fullName])), [data]);
  // Associates see only their own leads, so don't offer other reps.
  const reps = useMemo(
    () => (data?.reps ?? []).filter((rep) => data?.accounts.some((account) => account.assigned_rep_uid === rep.uid)),
    [data]
  );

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
    // This button disappears, so keep keyboard users at the table.
    document.getElementById(SELECT_PAGE_ID)?.focus();
  };

  if (isError) {
    return (
      <Card role="alert" className="px-6 py-16 text-center">
        <h2 className="text-lg font-semibold">The leads didn’t load</h2>
        <Button className="mt-4" onClick={() => void retry()}>
          Try again
        </Button>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {isSample && <Badge variant="amber">Sample data · TODO(api) · changes aren’t saved</Badge>}
      <LeadsFilters
        workspace={workspace}
        values={filters}
        onChange={changeFilters}
        states={states}
        reps={reps}
        resultCount={leads?.length}
      />
      {canUseBulkActions && selectedIds.size > 0 && (
        <div
          role="group"
          aria-label="Bulk actions"
          className="flex flex-wrap items-center gap-2 rounded-xl bg-secondary px-4 py-2 text-secondary-foreground"
        >
          <p role="status" className="mr-1 text-xs font-semibold tabular-nums">
            {selectedIds.size} selected
          </p>
          {/* TODO(Vinith): connect to POST /accounts/bulk-assign, POST /accounts/reclaim and the CSV export. */}
          {["Assign to rep", "Reclaim", "Export"].map((label, index) => (
            <Button key={label} size="sm" variant={index === 0 ? "default" : "outline"} disabled title="Coming soon">
              {label}
            </Button>
          ))}
          <Button variant="link" size="sm" className="ml-auto px-0" onClick={clearSelection}>
            Clear selection
          </Button>
        </div>
      )}
      {leads?.length === 0 ? (
        <Card className="px-6 py-16 text-center">
          <h2 className="text-lg font-semibold">No leads match these filters</h2>
          <Button variant="outline" className="mt-4" onClick={() => changeFilters(NO_LEAD_FILTERS)}>
            Clear filters
          </Button>
        </Card>
      ) : (
        <Card className="overflow-hidden">
          <LeadsTable
            workspace={workspace}
            accounts={leads?.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)}
            repNames={repNames}
            now={now}
            selection={canUseBulkActions ? { ids: selectedIds, onChange: changeSelection } : undefined}
            onAccountClick={setDetailAccount}
          />
          {leads && <Pagination page={page} pageSize={PAGE_SIZE} total={leads.length} onPageChange={setPage} />}
        </Card>
      )}
      <LeadDrawer account={detailAccount} open={!!detailAccount} onOpenChange={(open) => !open && setDetailAccount(null)} onLogCall={(account) => { setDetailAccount(null); setCallingAccount(account); }} />
      <LogCallSheet account={callingAccount} open={!!callingAccount} onOpenChange={(open) => !open && setCallingAccount(null)} />
    </div>
  );
}

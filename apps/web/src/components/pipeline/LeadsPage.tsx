import { useState } from "react";
import { ArchiveIcon, LayoutGridIcon, ListIcon } from "lucide-react";
import { STAGES } from "@aivi/shared";
import { useLocation, useSearchParams } from "react-router";
import { useCurrentWorkspace } from "@/components/layout/useCurrentWorkspace";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { isAdminRole } from "@/lib/access";
import { useSignedInSession } from "@/lib/session";
import { ArchiveDialog } from "./ArchiveDialog";
import { AssignDialog } from "./AssignDialog";
import { archiveButtonId, ASSIGN_BUTTON_ID, focusSoon, SELECT_PAGE_ID } from "./focus";
import { NO_LEAD_FILTERS, type LeadFilterValues } from "./leadFilters";
import { LeadsFilters } from "./LeadsFilters";
import { LeadsTable } from "./LeadsTable";
import { LeadDrawer } from "./LeadDrawer";
import { formatInr, formatPlanName, formatRep } from "./format";
import { STAGE_STYLES } from "./stageStyles";
import { Pagination } from "./Pagination";
import { LoadError, NoLeads, NoMatches, RefreshError } from "./StatusCards";
import { ReclaimButton } from "./ReclaimButton";
import type { Account } from "./types";
import { useLeadsPage } from "./useLeadsPage";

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
  const [selectedAccount, setSelectedAccount] = useState<Account | null>(null);
  const [layout, setLayout] = useState<"table" | "cards">("table");
  const isAdmin = isAdminRole(user.role);
  const accountNoun = WORKSPACE_LABELS[workspace].accountNoun.toLowerCase();
  const accountPlural = accountNoun.endsWith("y") ? `${accountNoun.slice(0, -1)}ies` : `${accountNoun}s`;

  const { isSample, accounts, total, repNames, states, reps, now, error, retry } = useLeadsPage(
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
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-primary">AIVI {WORKSPACE_LABELS[workspace].productName} · Directory</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight">Leads</h1>
          <p className="mt-1 text-sm text-muted-foreground">{total === undefined ? "Loading workspace leads…" : `${total.toLocaleString("en-IN")} ${total === 1 ? accountNoun : accountPlural} in this directory`}</p>
        </div>
        <div role="tablist" aria-label="Lead layout" className="inline-flex rounded-xl border border-border bg-card p-1">
          <Button role="tab" aria-selected={layout === "table"} size="sm" variant={layout === "table" ? "secondary" : "ghost"} onClick={() => setLayout("table")}><ListIcon className="size-3.5" />Table</Button>
          <Button role="tab" aria-selected={layout === "cards"} size="sm" variant={layout === "cards" ? "secondary" : "ghost"} onClick={() => setLayout("cards")}><LayoutGridIcon className="size-3.5" />Cards</Button>
        </div>
      </header>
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
      ) : layout === "cards" ? (
        <>
          <section aria-label="Lead cards" aria-busy={!accounts} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {!accounts && Array.from({ length: 6 }, (_, index) => <Card key={index} className="h-48 animate-pulse bg-muted" />)}
            {accounts?.map((account) => <Card key={account.account_id} className="space-y-3 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-2">
                  {isAdmin && <Checkbox aria-label={`Select ${account.name}`} checked={selectedIds.has(account.account_id)} onCheckedChange={(checked) => changeSelection([account.account_id], checked === true)} />}
                  <button type="button" onClick={() => setSelectedAccount(account)} className="truncate text-left font-semibold hover:text-primary hover:underline">{account.name}</button>
                </div>
                <Badge variant={STAGE_STYLES[account.stage].badge}>{STAGES[account.stage]?.labels[workspace]}</Badge>
              </div>
              <p className="text-sm text-muted-foreground">{[account.city, account.state_region].filter(Boolean).join(", ") || "Location not listed"}</p>
              <div className="flex items-center justify-between gap-2 border-t border-border pt-3 text-sm"><span className="font-semibold tabular-nums">{formatInr(Number(account.deal_value_inr))}</span><span className="truncate text-xs text-muted-foreground">{formatRep(repNames, account.assigned_rep_uid)}</span></div>
              <div className="flex min-h-6 items-center justify-between gap-2">
                <p className="truncate text-xs text-muted-foreground">{formatPlanName(workspace, account.pricing_slab)} · {account.primary_contact_name ?? "No contact"}</p>
                {isAdmin && (
                  <Button id={archiveButtonId(account.account_id)} variant="ghost" size="icon" className="size-6 shrink-0" title="Archive" aria-label={`Archive ${account.name}`} onClick={() => setArchiving(account)}>
                    <ArchiveIcon className="size-3.5" />
                  </Button>
                )}
              </div>
            </Card>)}
          </section>
          {total !== undefined && <Pagination page={page} pageSize={PAGE_SIZE} total={total} onPageChange={setPage} />}
        </>
      ) : (
        <Card className="overflow-hidden">
          <LeadsTable
            workspace={workspace}
            accounts={accounts}
            repNames={repNames}
            now={now}
            selection={isAdmin ? { ids: selectedIds, onChange: changeSelection } : undefined}
            onArchive={isAdmin ? setArchiving : undefined}
            onOpen={setSelectedAccount}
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
      <LeadDrawer account={selectedAccount} workspace={workspace} onClose={() => setSelectedAccount(null)} />
    </div>
  );
}

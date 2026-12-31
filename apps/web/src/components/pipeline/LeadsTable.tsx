import { STAGES, type Workspace } from "@aivi/shared";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { isOverdue } from "./filters";
import { formatAgo, formatDate, formatInr, formatPhone, formatPlanName, formatRep, formatStateCode } from "./format";
import { STAGE_STYLES } from "./stageStyles";
import { DialButton } from "./DialButton";
import type { Account } from "./types";

export const SELECT_PAGE_ID = "select-page";
const SKELETON_ROWS = 6;

interface LeadsTableProps {
  workspace: Workspace;
  /** One page of leads. Undefined while loading. */
  accounts: Account[] | undefined;
  repNames: ReadonlyMap<string, string>;
  now: Date;
  /** Undefined hides the checkboxes, for people with no bulk actions. */
  selection:
    | { ids: ReadonlySet<string>; onChange: (accountIds: string[], selected: boolean) => void }
    | undefined;
  onOpen?: (account: Account) => void;
}

export function LeadsTable({ workspace, accounts, repNames, now, selection, onOpen }: LeadsTableProps) {
  const pageIds = accounts?.map((account) => account.account_id) ?? [];
  const selectedOnPage = pageIds.filter((id) => selection?.ids.has(id)).length;
  const allSelected = pageIds.length > 0 && selectedOnPage === pageIds.length;
  const headings = [
    WORKSPACE_LABELS[workspace].accountNoun,
    "City / State",
    "Contact",
    "Phone",
    "Stage",
    "Plan",
    "Deal value",
    "Rep",
    "Next callback",
    "Last activity"
  ];

  return (
    <Table aria-busy={!accounts} className="text-xs [&_td]:h-[41px] [&_td]:px-2 [&_td]:py-0 [&_th]:px-2">
      <TableCaption className="sr-only">Leads</TableCaption>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          {selection && (
            <TableHead className="w-10">
              <Checkbox
                id={SELECT_PAGE_ID}
                aria-label="Select all leads on this page"
                disabled={!accounts}
                checked={allSelected || (selectedOnPage > 0 && "indeterminate")}
                onCheckedChange={(checked) => selection.onChange(pageIds, checked === true)}
              />
            </TableHead>
          )}
          {headings.map((heading) => (
            <TableHead
              key={heading}
              className={cn((heading === "Deal value" || heading === "Last activity") && "text-right")}
            >
              {heading}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {!accounts &&
          Array.from({ length: SKELETON_ROWS }, (_, row) => (
            <TableRow key={row}>
              <TableCell colSpan={headings.length + (selection ? 1 : 0)}>
                <Skeleton className="h-5" />
              </TableCell>
            </TableRow>
          ))}
        {accounts?.map((account) => {
          const { account_id: id, name, next_callback_at: callbackAt } = account;
          const selected = selection?.ids.has(id) ?? false;
          const overdue = isOverdue(account, now);
          const location = [account.city, account.state_region].filter(Boolean).join(", ") || "No location";
          const shortLocation =
            [account.city, formatStateCode(account.state_region)].filter(Boolean).join(", ") || location;
          return (
            <TableRow key={id} data-state={selected ? "selected" : undefined}>
              {selection && (
                <TableCell>
                  <Checkbox
                    aria-label={`Select ${name}`}
                    checked={selected}
                    onCheckedChange={(checked) => selection.onChange([id], checked === true)}
                  />
                </TableCell>
              )}
              <TableHead scope="row" title={name} className="max-w-44 truncate font-semibold 2xl:max-w-80">
                {onOpen ? <button type="button" className="max-w-full truncate text-left hover:text-primary hover:underline" onClick={() => onOpen(account)} aria-label={`Open details for ${name}`}>{name}</button> : name}
              </TableHead>
              <TableCell title={location} className="text-muted-foreground">
                {shortLocation}
              </TableCell>
              <TableCell title={account.primary_contact_name ?? undefined} className="max-w-36 truncate">
                {account.primary_contact_name ?? "No contact"}
              </TableCell>
              <TableCell className="text-muted-foreground tabular-nums"><span className="flex items-center gap-1">{formatPhone(account.primary_phone)}<DialButton name={name} phone={account.primary_phone} /></span></TableCell>
              <TableCell>
                <Badge variant={STAGE_STYLES[account.stage].badge}>{STAGES[account.stage]?.labels[workspace]}</Badge>
              </TableCell>
              <TableCell>{formatPlanName(workspace, account.pricing_slab)}</TableCell>
              <TableCell className="text-right font-medium tabular-nums">
                {formatInr(Number(account.deal_value_inr))}
              </TableCell>
              <TableCell>{formatRep(repNames, account.assigned_rep_uid)}</TableCell>
              <TableCell className={cn("tabular-nums", overdue && "font-medium text-destructive")}>
                {overdue && <span className="sr-only">Overdue: </span>}
                {callbackAt ? <time dateTime={callbackAt}>{formatDate(callbackAt)}</time> : "No callback"}
              </TableCell>
              <TableCell className="text-right text-muted-foreground tabular-nums">
                <time dateTime={account.last_activity_at}>{formatAgo(account.last_activity_at, now)}</time>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

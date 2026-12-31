import type { ReactNode } from "react";
import type { StageCode } from "@aivi/shared";
import { ArchiveIcon, CalendarDaysIcon, PencilIcon } from "lucide-react";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { BOARD_STAGES, isOverdue } from "./filters";
import { archiveButtonId } from "./focus";
import { formatDate, formatInr, formatPhone, formatPlan } from "./format";
import { DialButton } from "./DialButton";
import type { Account } from "./types";

export const stageSelectId = (accountId: string) => `stage-select-${accountId}`;

interface LeadCardProps {
  account: Account;
  repName: string;
  /** Undefined hides the archive button, for people who may not archive. */
  onArchive?: (account: Account) => void;
  now: Date;
  /** A stage change is waiting for the server. */
  saving?: boolean;
  sampleData?: boolean;
  onStageChange: (account: Account, stage: StageCode) => void;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[3.5rem_1fr] items-center gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

export function LeadCard({
  account,
  repName,
  now,
  saving = false,
  sampleData = false,
  onStageChange,
  onArchive
}: LeadCardProps) {
  const { workspace, name, next_callback_at: callbackAt } = account;
  const location = [account.city, account.state_region].filter(Boolean).join(", ");
  const overdue = isOverdue(account, now);
  const readOnlyValue = "block rounded-md bg-muted px-3 py-1.5";

  return (
    <li>
      <Card className="space-y-3 rounded-xl border-border bg-card p-3.5 text-xs shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm leading-snug font-semibold">{name}</h3>
          {/* TODO(Priyanshi): connect the edit pop-up, then remove `disabled`. */}
          <div className="-mt-1 -mr-1 flex shrink-0">
            <Button variant="ghost" size="icon" className="size-7" disabled title="Coming soon" aria-label={`Edit ${name}`}>
              <PencilIcon className="size-3.5" />
            </Button>
            {onArchive && (
              <Button
                id={archiveButtonId(account.account_id)}
                variant="ghost"
                size="icon"
                className="size-7"
                disabled={saving}
                title="Archive"
                onClick={() => onArchive(account)}
                aria-label={`Archive ${name}`}
              >
                <ArchiveIcon className="size-3.5" />
              </Button>
            )}
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 border-t pt-3">
          <p className="truncate text-muted-foreground">{location || "No location"}</p>
          <span className="shrink-0 rounded-full bg-secondary px-2 py-1 text-[10px] font-medium text-secondary-foreground">{formatPlan(workspace, account.pricing_slab)}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-semibold tabular-nums text-foreground">{formatInr(Number(account.deal_value_inr))}</span>
          <span className="max-w-28 truncate text-muted-foreground">{repName}</span>
        </div>
        <div className="rounded-lg border border-primary/15 bg-primary/5 p-2.5 text-primary">
          <p className="font-semibold">{sampleData ? "TODO(api) · Sample note unavailable" : "TODO(api) · Call note unavailable"}</p>
          <p className="mt-1 text-muted-foreground">Latest call note is not available on this account record.</p>
        </div>
        <dl className="space-y-2 border-t pt-3">
          <Field label="Stage">
            <Select
              value={String(account.stage)}
              disabled={saving}
              onValueChange={(value) => onStageChange(account, Number(value) as StageCode)}
            >
              <SelectTrigger
                id={stageSelectId(account.account_id)}
                size="sm"
                className="w-full"
                aria-label={`Stage of ${name}`}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {BOARD_STAGES.map((stage) => (
                  <SelectItem key={stage.code} value={String(stage.code)}>
                    {stage.labels[workspace]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Plan">
            <span className={readOnlyValue}>{formatPlan(workspace, account.pricing_slab)}</span>
          </Field>
          <Field label="Partner">
            <span className={readOnlyValue}>{account.channel_partner}</span>
          </Field>
        </dl>
        <div className="border-t pt-3">
          <p className="font-semibold">{account.primary_contact_name ?? "No contact"}</p>
          <div className="flex items-center justify-between gap-2"><p className="text-muted-foreground tabular-nums">{formatPhone(account.primary_phone)}</p><DialButton name={name} phone={account.primary_phone} /></div>
        </div>
        {/* TODO(Priyanshi, Ujala): connect these when the pop-ups and dialer are ready. */}
        <div className="grid grid-cols-2 gap-2 border-t pt-3">
          {[WORKSPACE_LABELS[workspace].findContact, "Contacts", "Log Call", "Quick Pitch"].map((label) => (
            <Button
              key={label}
              size="sm"
              variant={label === "Log Call" ? "default" : "outline"}
              disabled
              title="Coming soon"
            >
              {label}
            </Button>
          ))}
        </div>
        <div className="flex items-center justify-between gap-2 border-t pt-3">
          <p className={cn("tabular-nums", overdue && "font-medium text-destructive")}>
            <span className="sr-only">{overdue ? "Overdue callback: " : "Next callback: "}</span>
            {callbackAt ? <time dateTime={callbackAt}>{formatDate(callbackAt)}</time> : "No callback"}
          </p>
        </div>
        <div className="grid grid-cols-[1fr_1fr_auto] gap-2 border-t pt-3">
          <DialButton name={name} phone={account.primary_phone} />
          <Button size="sm" variant="outline" disabled title="TODO(api): schedule meeting" aria-label={`Schedule meeting with ${name}`}><CalendarDaysIcon className="mr-1 size-3.5" />Calendar</Button>
          <Select value={String(account.stage)} disabled={saving} onValueChange={(value) => onStageChange(account, Number(value) as StageCode)}>
            <SelectTrigger size="sm" className="w-auto" aria-label={`Move ${name}`}><SelectValue placeholder="Move" /></SelectTrigger>
            <SelectContent>{BOARD_STAGES.map((stage) => <SelectItem key={stage.code} value={String(stage.code)}>{stage.labels[workspace]}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </Card>
    </li>
  );
}

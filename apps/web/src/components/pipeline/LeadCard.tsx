import type { ReactNode } from "react";
import type { StageCode } from "@aivi/shared";
import { ArchiveIcon, PencilIcon } from "lucide-react";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { BOARD_STAGES, isOverdue } from "./filters";
import { formatDate, formatPhone, formatPlan } from "./format";
import { DialButton } from "./DialButton";
import type { Account } from "./types";

interface LeadCardProps {
  account: Account;
  repName: string;
  canArchive: boolean;
  now: Date;
  onStageChange: (account: Account, stage: StageCode) => void;
  onQuickPitch: (account: Account) => void;
  onOpenAccount: (account: Account) => void;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[3.5rem_1fr] items-center gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

export function LeadCard({ account, repName, canArchive, now, onStageChange, onQuickPitch, onOpenAccount }: LeadCardProps) {
  const { workspace, name, next_callback_at: callbackAt } = account;
  const location = [account.city, account.state_region].filter(Boolean).join(", ");
  const overdue = isOverdue(account, now);
  const readOnlyValue = "block rounded-md bg-muted px-3 py-1.5";

  return (
    <li>
      <Card className="space-y-3 p-3.5 text-xs">
        <div className="flex items-start justify-between gap-2">
          <button type="button" onClick={() => onOpenAccount(account)} className="text-left text-sm leading-snug font-semibold hover:text-primary">{name}</button>
          {/* TODO(Priyanshi): connect the edit and archive pop-ups, then remove `disabled`. */}
          <div className="-mt-1 -mr-1 flex shrink-0">
            <Button variant="ghost" size="icon" className="size-7" disabled title="Coming soon" aria-label={`Edit ${name}`}>
              <PencilIcon className="size-3.5" />
            </Button>
            {canArchive && (
              <Button
                variant="ghost"
                size="icon"
                className="size-7"
                disabled
                title="Coming soon"
                aria-label={`Archive ${name}`}
              >
                <ArchiveIcon className="size-3.5" />
              </Button>
            )}
          </div>
        </div>
        <p className="border-t pt-3 text-muted-foreground">{location || "No location"}</p>
        <dl className="space-y-2 border-t pt-3">
          <Field label="Stage">
            <Select
              value={String(account.stage)}
              onValueChange={(value) => onStageChange(account, Number(value) as StageCode)}
            >
              <SelectTrigger size="sm" className="w-full" aria-label={`Stage of ${name}`}>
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
        {/* Lead contact actions */}
        <div className="grid grid-cols-2 gap-2 border-t pt-3">
          {[WORKSPACE_LABELS[workspace].findContact, "Contacts", "Log Call", "Quick Pitch"].map((label) => (
            <Button
              key={label}
              size="sm"
              variant={label === "Log Call" ? "default" : "outline"}
              disabled={label !== "Quick Pitch"}
              title={label === "Quick Pitch" ? "Create a workspace-aware opening" : "Coming soon"}
              onClick={label === "Quick Pitch" ? () => onQuickPitch(account) : undefined}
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
          <p className="truncate rounded-md bg-muted px-2.5 py-1.5">
            <span className="sr-only">Rep: </span>
            {repName}
          </p>
        </div>
      </Card>
    </li>
  );
}

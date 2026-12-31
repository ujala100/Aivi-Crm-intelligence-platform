import { useState, type ReactNode } from "react";
import { STAGES, type Workspace } from "@aivi/shared";
import { Undo2Icon } from "lucide-react";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast";
import { ConfirmDialog } from "./ConfirmDialog";
import { focusSoon, RECLAIM_BUTTON_ID } from "./focus";
import { formatLeadCount, formatStageInText } from "./format";
import { RECLAIM_RULES } from "./reclaim";
import { useLeadActions } from "./useLeadActions";
import { getErrorMessage } from "./useLiveAccounts";
import { useReclaimLimit } from "./useReclaimLimit";

/** Opens the reclaim dialog. It covers the whole workspace, so it sits apart from the row selection. */
export function ReclaimButton({ workspace }: { workspace: Workspace }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button id={RECLAIM_BUTTON_ID} variant="outline" className="text-xs" onClick={() => setOpen(true)}>
        <Undo2Icon aria-hidden />
        Reclaim stalled
      </Button>
      {open && (
        <ReclaimDialog
          workspace={workspace}
          onClose={() => {
            setOpen(false);
            focusSoon(RECLAIM_BUTTON_ID);
          }}
        />
      )}
    </>
  );
}

function Rule({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[8rem_1fr] sm:gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

function ReclaimDialog({ workspace, onClose }: { workspace: Workspace; onClose: () => void }) {
  const { limit, error, retry } = useReclaimLimit(workspace);
  const { reclaim } = useLeadActions(workspace);
  const stageLabels = STAGES.map((stage) => stage.labels[workspace]);

  const handleConfirm = async () => {
    const count = await reclaim();
    if (count === 0) toast.info("No leads needed reclaiming");
    else toast.success(`${formatLeadCount(count)} reclaimed`);
    onClose();
  };

  return (
    <ConfirmDialog
      title="Reclaim stalled leads?"
      description={`They go back to ${formatStageInText(workspace, 1)} with no rep, so anyone on the team can claim them.`}
      confirmLabel="Reclaim leads"
      savingLabel="Reclaiming…"
      canConfirm={limit !== undefined && limit > 0}
      onConfirm={handleConfirm}
      onCancel={onClose}
    >
      <dl className="grid gap-2.5 rounded-lg bg-muted p-4 text-sm">
        <Rule label="Applies to">All of {WORKSPACE_LABELS[workspace].productName}, whatever you filtered or selected</Rule>
        <Rule label="Stages">{RECLAIM_RULES.stages.map((stage) => stageLabels[stage]).join(", ")}</Rule>
        <Rule label="No activity for">More than {RECLAIM_RULES.stale_days} days</Rule>
        <Rule label="Left alone">Leads with a future callback</Rule>
        <Rule label="How many">
          {error ? (
            <span role="alert" className="flex flex-wrap items-center gap-2">
              <span className="text-destructive">{getErrorMessage(error)}</span>
              <Button size="sm" variant="outline" onClick={retry}>
                Try again
              </Button>
            </span>
          ) : limit === undefined ? (
            <Skeleton className="h-5 w-24" />
          ) : limit === 0 ? (
            "No leads right now"
          ) : (
            `Up to ${formatLeadCount(limit)}`
          )}
        </Rule>
      </dl>
    </ConfirmDialog>
  );
}

import { useId, useState } from "react";
import type { Workspace } from "@aivi/shared";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/components/ui/toast";
import { ConfirmDialog } from "./ConfirmDialog";
import { formatLeadCount } from "./format";
import { isAlreadyGone, MAX_ASSIGN, useLeadActions } from "./useLeadActions";
import { getErrorMessage } from "./useLiveAccounts";
import { useTeam } from "./useTeam";

interface AssignDialogProps {
  workspace: Workspace;
  accountIds: string[];
  /** The leads were assigned, or the selection is out of date. */
  onDone: () => void;
  onCancel: () => void;
}

/** Chooses a rep and gives them the selected leads. */
export function AssignDialog({ workspace, accountIds, onDone, onCancel }: AssignDialogProps) {
  const { associates, error, retry } = useTeam(workspace);
  const { assign } = useLeadActions(workspace);
  const [repUid, setRepUid] = useState("");
  const fieldId = useId();
  const rep = associates?.find(({ uid }) => uid === repUid);
  const tooMany = accountIds.length > MAX_ASSIGN;

  const handleConfirm = async () => {
    if (!rep) return;
    try {
      const count = await assign(accountIds, rep.uid);
      toast.success(`${formatLeadCount(count)} assigned to ${rep.fullName}`);
    } catch (reason) {
      if (!isAlreadyGone(reason)) throw reason;
      // One archived lead makes the server refuse them all.
      toast.error(`${getErrorMessage(reason)} Nothing was assigned. Select the leads again.`);
    }
    onDone();
  };

  return (
    <ConfirmDialog
      title={`Assign ${formatLeadCount(accountIds.length)}`}
      description="Leads that already have a rep will move to the new one. Their stages won’t change."
      confirmLabel="Assign leads"
      savingLabel="Assigning…"
      canConfirm={rep !== undefined && !tooMany}
      onConfirm={handleConfirm}
      onCancel={onCancel}
    >
      {tooMany ? (
        <p role="alert" className="text-sm text-destructive">
          You can assign up to {MAX_ASSIGN} leads at a time. Select fewer leads.
        </p>
      ) : error ? (
        <div role="alert" className="flex flex-wrap items-center gap-2 text-sm">
          <p className="text-destructive">The reps didn’t load. {getErrorMessage(error)}</p>
          <Button size="sm" variant="outline" onClick={retry}>
            Try again
          </Button>
        </div>
      ) : associates?.length === 0 ? (
        <p className="text-sm">There are no active reps in this workspace.</p>
      ) : (
        <div className="grid gap-1.5">
          <label htmlFor={fieldId} className="text-sm font-medium">
            Rep
          </label>
          <Select value={repUid} onValueChange={setRepUid} disabled={!associates}>
            <SelectTrigger id={fieldId} className="w-full">
              <SelectValue placeholder={associates ? "Choose a rep" : "Loading reps…"} />
            </SelectTrigger>
            <SelectContent>
              {associates?.map(({ uid, fullName }) => (
                <SelectItem key={uid} value={uid}>
                  {fullName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
    </ConfirmDialog>
  );
}

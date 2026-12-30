import { toast } from "@/components/ui/toast";
import { ConfirmDialog } from "./ConfirmDialog";
import { archiveButtonId, focusSoon, SELECT_PAGE_ID } from "./focus";
import { stageColumnId } from "./StageColumn";
import type { Account } from "./types";
import { isAlreadyGone, useLeadActions } from "./useLeadActions";
import { getErrorMessage } from "./useLiveAccounts";

interface ArchiveDialogProps {
  account: Account;
  /** `removed` is false when the person cancelled. */
  onClose: (removed: boolean) => void;
}

/** Confirms and archives one lead, from the board or the table. */
export function ArchiveDialog({ account, onClose }: ArchiveDialogProps) {
  const { name, stage, workspace, account_id: id } = account;
  const { archive } = useLeadActions(workspace);

  const handleConfirm = async () => {
    try {
      await archive(account);
      toast.success(`${name} archived`);
    } catch (error) {
      if (!isAlreadyGone(error)) throw error;
      toast.error(getErrorMessage(error));
    }
    onClose(true);
    // The button that opened this is gone, so stay in the same column or table.
    focusSoon(stageColumnId(stage), SELECT_PAGE_ID, "main");
  };

  return (
    <ConfirmDialog
      title={`Archive ${name}?`}
      description="It leaves the pipeline, the leads table and all totals. Its call and activity history is kept. You can’t bring it back from this app."
      confirmLabel="Archive lead"
      savingLabel="Archiving…"
      destructive
      onConfirm={handleConfirm}
      onCancel={() => {
        onClose(false);
        focusSoon(archiveButtonId(id));
      }}
    />
  );
}

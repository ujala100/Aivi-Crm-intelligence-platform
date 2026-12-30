import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { getErrorMessage } from "./useLiveAccounts";

interface ConfirmDialogProps {
  title: string;
  description: ReactNode;
  children?: ReactNode;
  confirmLabel: string;
  savingLabel: string;
  destructive?: boolean;
  /** False while something is still missing, such as the chosen rep. */
  canConfirm?: boolean;
  /** Does the work and closes the dialog. If it throws, the dialog stays open and says why. */
  onConfirm: () => Promise<void>;
  onCancel: () => void;
}

/** Asks before an admin action. Whoever opens it decides where the keyboard focus goes next. */
export function ConfirmDialog({
  title,
  description,
  children,
  confirmLabel,
  savingLabel,
  destructive = false,
  canConfirm = true,
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  const confirm = async () => {
    setSaving(true);
    setError(undefined);
    try {
      await onConfirm();
    } catch (reason) {
      setError(getErrorMessage(reason));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onCancel()}>
      <DialogContent onCloseAutoFocus={(event) => event.preventDefault()}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant={destructive ? "destructive" : "default"}
            disabled={!canConfirm || saving}
            onClick={() => void confirm()}
          >
            {saving ? savingLabel : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

import { useId, useState, type SubmitEvent } from "react";
import { DISQUALIFIED_REASONS, STAGES, type Workspace } from "@aivi/shared";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface StageChangeDialogProps {
  leadName: string;
  workspace: Workspace;
  /** 0 asks for a reason. 5 asks for the demo time. */
  toStage: 0 | 5;
  saving: boolean;
  /** Why the server refused, if it did. */
  error?: string;
  /** Gets the extra fields for `POST /accounts/:id/transition`. */
  onConfirm: (details: { disqualified_reason?: string; demo_scheduled_at?: string }) => void;
  onCancel: () => void;
}

/**
 * Asks for the detail a stage change needs. It knows nothing about the board or the API:
 * everything comes in through props, so it can move to `components/modals/` as it is.
 */
export function StageChangeDialog({
  leadName,
  workspace,
  toStage,
  saving,
  error,
  onConfirm,
  onCancel
}: StageChangeDialogProps) {
  const [value, setValue] = useState("");
  const fieldId = useId();
  const errorId = useId();
  const isDisqualifying = toStage === 0;

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!value || saving) return;
    if (isDisqualifying) return onConfirm({ disqualified_reason: value });
    // Browsers may leave out the seconds: 2027-01-05T15:30 has 16 characters.
    const time = value.length === 16 ? `${value}:00` : value;
    // The time is typed as Indian time, wherever the browser is.
    onConfirm({ demo_scheduled_at: `${time}+05:30` });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onCancel()}>
      {/* The page that opened this decides where the keyboard focus goes next. */}
      <DialogContent onCloseAutoFocus={(event) => event.preventDefault()}>
        <form onSubmit={handleSubmit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Move to {STAGES[toStage]?.labels[workspace]}</DialogTitle>
            <DialogDescription>
              {isDisqualifying ? `Why isn’t ${leadName} interested?` : `When is the demo with ${leadName}?`}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <label htmlFor={fieldId} className="text-sm font-medium">
              {isDisqualifying ? "Reason" : "Demo date and time (Indian time)"}
            </label>
            {isDisqualifying ? (
              <Select value={value} onValueChange={setValue} disabled={saving}>
                <SelectTrigger id={fieldId} className="w-full" aria-describedby={error ? errorId : undefined}>
                  <SelectValue placeholder="Choose a reason" />
                </SelectTrigger>
                <SelectContent>
                  {DISQUALIFIED_REASONS.map((reason) => (
                    <SelectItem key={reason} value={reason}>
                      {reason}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : (
              <Input
                id={fieldId}
                type="datetime-local"
                value={value}
                disabled={saving}
                onChange={(event) => setValue(event.target.value)}
                aria-describedby={error ? errorId : undefined}
              />
            )}
          </div>
          {error && (
            <p id={errorId} role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={saving} onClick={onCancel}>
              Cancel
            </Button>
            <Button type="submit" disabled={!value || saving}>
              {saving ? "Moving…" : "Move lead"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

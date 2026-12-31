import { LogInIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface AssociateSignInModalProps {
  open: boolean;
  workspaceName: string;
  onOpenChange: (open: boolean) => void;
  onSignIn: (time: string) => Promise<void>;
}

const CHECK_IN_OPTIONS = [
  ["09:45 IST", "09:45 IST (Present)"],
  ["10:15 IST", "10:15 IST (Present)"],
  ["10:45 IST", "10:45 IST (Late · after 10:30)"],
  ["11:10 IST", "11:10 IST (Late · after 10:30)"]
] as const;

export function AssociateSignInModal({
  open,
  workspaceName,
  onOpenChange,
  onSignIn
}: AssociateSignInModalProps) {
  const [checkInTime, setCheckInTime] = useState<string>(CHECK_IN_OPTIONS[1][0]);
  const [saving, setSaving] = useState(false);

  async function signIn() {
    setSaving(true);
    try {
      await onSignIn(checkInTime);
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm rounded-[20px]">
        <DialogHeader>
          <DialogTitle>Daily sign-in</DialogTitle>
          <DialogDescription>
            Mark your attendance for {workspaceName}. Check-ins after 10:30 IST are marked Late.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 pt-1">
          <label className="block space-y-1.5 text-xs font-medium text-muted-foreground">
            <span>Check-in time (IST)</span>
            <select
              className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm"
              value={checkInTime}
              onChange={(event) => setCheckInTime(event.target.value)}
            >
              {CHECK_IN_OPTIONS.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Later</Button>
            <Button disabled={saving} onClick={() => void signIn()}>
              <LogInIcon />{saving ? "Signing in…" : "Sign in for today"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

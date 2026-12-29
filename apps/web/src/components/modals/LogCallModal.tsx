import { useEffect, useState } from "react";
import { useApiClient } from "@/lib/apiClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from "@/components/ui/select";
import type { Account } from "@/components/pipeline/types";

interface LogCallModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account: Account;
}

const outcomes = [
  { value: "connected", label: "Connected" },
  { value: "no_answer", label: "No Answer" },
  { value: "busy", label: "Busy" },
  { value: "voicemail", label: "Voicemail" },
  { value: "wrong_number", label: "Wrong Number" },
  { value: "not_interested", label: "Not Interested" }
];

export function LogCallModal({
  open,
  onOpenChange,
  account
}: LogCallModalProps) {
  const api = useApiClient();

  const [contactName, setContactName] = useState("");
  const [phone, setPhone] = useState("");
  const [direction, setDirection] = useState("outbound");
  const [outcome, setOutcome] = useState("");
  const [duration, setDuration] = useState("");
  const [recordingUrl, setRecordingUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [callbackAt, setCallbackAt] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;

    setContactName(account.primary_contact_name ?? "");
    setPhone(account.primary_phone ?? "");
    setDirection("outbound");
    setOutcome("");
    setDuration("");
    setRecordingUrl("");
    setNotes("");
    setCallbackAt("");
    setError("");
  }, [
    open,
    account.account_id,
    account.primary_contact_name,
    account.primary_phone
  ]);

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!outcome) {
      setError("Please select a call outcome.");
      return;
    }

    const durationSeconds = duration === "" ? 0 : Number(duration);

    if (
      !Number.isInteger(durationSeconds) ||
      durationSeconds < 0 ||
      durationSeconds > 86400
    ) {
      setError("Enter a valid call duration in seconds.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      await api.post(
        `/accounts/${encodeURIComponent(account.account_id)}/calls`,
        {
          channel: "call",
          direction,
          outcome,
          duration_sec: durationSeconds,

          ...(contactName.trim() && {
            contact_name: contactName.trim()
          }),

          ...(phone.trim() && {
            phone_dialed: phone.trim()
          }),

          ...(recordingUrl.trim() && {
            recording_url: recordingUrl.trim()
          }),

          ...(notes.trim() && {
            notes: notes.trim()
          }),

          ...(callbackAt && {
            next_callback_at: new Date(callbackAt).toISOString()
          })
        }
      );

      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to log call. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Log Call</DialogTitle>

          <DialogDescription>
            Record a call with {account.name}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium">
              Contact Name
            </label>

            <Input
              placeholder="Enter contact name"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              maxLength={160}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">
              Phone Number
            </label>

            <Input
              type="tel"
              placeholder="Enter phone number"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              maxLength={24}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">
              Call Direction
            </label>

            <Select
              value={direction}
              onValueChange={setDirection}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select direction" />
              </SelectTrigger>

              <SelectContent>
                <SelectItem value="outbound">
                  Outbound
                </SelectItem>

                <SelectItem value="inbound">
                  Inbound
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">
              Call Outcome *
            </label>

            <Select
              value={outcome}
              onValueChange={setOutcome}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select outcome" />
              </SelectTrigger>

              <SelectContent>
                {outcomes.map((item) => (
                  <SelectItem
                    key={item.value}
                    value={item.value}
                  >
                    {item.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">
              Call Duration (seconds)
            </label>

            <Input
              type="number"
              min={0}
              max={86400}
              placeholder="e.g. 180"
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">
              Recording URL
            </label>

            <Input
              type="url"
              placeholder="https://..."
              value={recordingUrl}
              onChange={(e) => setRecordingUrl(e.target.value)}
              maxLength={500}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">
              Notes
            </label>

            <textarea
              className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              placeholder="What happened during the call?"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={4000}
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium">
              Next Callback
            </label>

            <Input
              type="datetime-local"
              value={callbackAt}
              onChange={(e) => setCallbackAt(e.target.value)}
            />
          </div>

          {error && (
            <p className="text-sm text-red-500" role="alert">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Cancel
            </Button>

            <Button type="submit" disabled={loading}>
              {loading ? "Saving..." : "Save Call"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
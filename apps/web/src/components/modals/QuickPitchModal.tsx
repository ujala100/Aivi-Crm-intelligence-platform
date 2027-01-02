import type { Account } from "../pipeline/types";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface QuickPitchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account: Account;
}

export function QuickPitchModal({
  open,
  onOpenChange,
  account,
}: QuickPitchModalProps) {
  const isCampus = account.workspace === "campus";

  const contactName = account.primary_contact_name || "there";

  const securityScore =
    account.security_score !== null
      ? `${account.security_score}/100`
      : "Not scanned";

  const missingHeaders =
    account.missing_headers_count !== null
      ? String(account.missing_headers_count)
      : "Not scanned";

  const pitch = isCampus
    ? `Hi ${contactName}, I'm reaching out regarding ${account.name}. AIVI Campus OS helps colleges streamline placement activities, improve student interview readiness, and support recruiters through a centralized platform. I'd love to schedule a short demo to explore how it could support your institution.`
    : `Hi ${contactName}, I'm reaching out regarding ${account.name}. HackMyWebsite helps organizations identify website security gaps and improve their security posture.${
        account.security_score !== null &&
        account.missing_headers_count !== null
          ? ` Your current security score is ${account.security_score}/100, with ${account.missing_headers_count} missing security headers.`
          : ""
      } I'd love to discuss how we can help strengthen your website security.`;

  const copyPitch = async () => {
  try {
    await navigator.clipboard.writeText(pitch);
  } catch {
    const textArea = document.createElement("textarea");
    textArea.value = pitch;
    document.body.appendChild(textArea);
    textArea.select();

    const copied = document.execCommand("copy");
    textArea.remove();

    if (!copied) {
      toast.error("Could not copy pitch.");
      return;
    }
  }

  toast.success("Pitch copied to clipboard!");
};

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Quick Pitch</DialogTitle>
          <DialogDescription>
            {account.name}
          </DialogDescription>
        </DialogHeader>

        {!isCampus && (
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border p-3">
              <p className="text-sm text-muted-foreground">
                Security Score
              </p>
              <p className="mt-1 font-semibold">
                {securityScore}
              </p>
            </div>

            <div className="rounded-lg border p-3">
              <p className="text-sm text-muted-foreground">
                Missing Headers
              </p>
              <p className="mt-1 font-semibold">
                {missingHeaders}
              </p>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <p className="text-sm font-medium">
            Suggested Pitch
          </p>

          <div className="rounded-lg border bg-muted p-4 text-sm leading-relaxed">
            {pitch}
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>

          <Button onClick={copyPitch}>
            Copy Pitch
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
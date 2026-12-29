import { clickToCall, firstPhone } from "@aivi/shared";
import { PhoneIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";

interface DialButtonProps {
  name: string;
  phone: string | null;
}

export function DialButton({ name, phone }: DialButtonProps) {
  const callable = firstPhone(phone ?? "") !== null;

  async function dial() {
    try {
      const result = await clickToCall(phone ?? "");
      if (result.method === "tel") window.location.href = result.href;
    } catch {
      toast.error("This phone number can't be dialled.");
    }
  }

  return (
    <Button
      variant="ghost"
      size="icon"
      className="size-6 shrink-0"
      disabled={!callable}
      title={callable ? "Dial" : "No valid phone number"}
      aria-label={`Dial ${name}`}
      onClick={(event) => {
        event.stopPropagation();
        void dial();
      }}
    >
      <PhoneIcon className="size-3.5" />
    </Button>
  );
}

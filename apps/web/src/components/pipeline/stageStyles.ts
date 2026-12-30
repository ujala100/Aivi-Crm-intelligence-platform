import type { StageCode } from "@aivi/shared";
import type { BadgeVariant } from "@/components/ui/badge";

/** Colours only. Names and numbers come from STAGES in @aivi/shared. */
export const STAGE_STYLES: Record<StageCode, { column: string; badge: BadgeVariant }> = {
  0: { column: "bg-slate-200", badge: "neutral" },
  1: { column: "bg-blue-100", badge: "neutral" },
  2: { column: "bg-orange-100", badge: "purple" },
  3: { column: "bg-fuchsia-100", badge: "neutral" },
  4: { column: "bg-violet-100", badge: "amber" },
  5: { column: "bg-cyan-100", badge: "purple" },
  6: { column: "bg-rose-100", badge: "pink" },
  7: { column: "bg-amber-100", badge: "pink" },
  8: { column: "bg-emerald-100", badge: "green" },
  9: { column: "bg-teal-100", badge: "blue" },
  10: { column: "bg-lime-100", badge: "green" }
};

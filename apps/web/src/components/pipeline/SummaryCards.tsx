import { Building2Icon, CalendarClockIcon, HourglassIcon, TrendingUpIcon, type LucideIcon } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { formatInr } from "./format";

export interface PipelineSummary {
  total: number;
  due: number;
  stalled: number;
  openValue: number;
}

interface SummaryCardProps {
  label: string;
  /** Undefined while loading. */
  value: string | undefined;
  icon: LucideIcon;
  iconClass: string;
  highlight?: boolean;
}

function SummaryCard({ label, value, icon: Icon, iconClass, highlight = false }: SummaryCardProps) {
  return (
    <Card
      variant={highlight ? "highlight" : "default"}
      className="relative flex min-h-24 flex-col justify-between gap-3 overflow-hidden p-4 lg:min-h-31 lg:p-5"
    >
      {highlight && (
        <svg
          viewBox="0 0 108 88"
          preserveAspectRatio="none"
          className="absolute right-0 bottom-0 h-[70%] w-2/5 fill-white/10"
          aria-hidden
        >
          <path d="M0 88C38 86 54 70 64 52C76 30 90 12 108 0V88Z" />
        </svg>
      )}
      <div className="relative flex items-start justify-between gap-2">
        <h2 className={cn("text-xs lg:text-sm", !highlight && "text-muted-foreground")}>{label}</h2>
        <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", iconClass)}>
          <Icon className="size-4" aria-hidden />
        </span>
      </div>
      {value === undefined ? (
        <Skeleton className={cn("h-9 w-24", highlight && "bg-white/30")} />
      ) : (
        <p className="relative text-xl font-semibold tabular-nums lg:text-3xl">{value}</p>
      )}
    </Card>
  );
}

interface SummaryCardsProps {
  summary: PipelineSummary | undefined;
  /** What `summary.due` counts. */
  dueLabel?: string;
}

export function SummaryCards({ summary, dueLabel = "Due today & overdue" }: SummaryCardsProps) {
  const count = (value: number | undefined) => value?.toLocaleString("en-IN");
  return (
    <section aria-label="Summary" className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      <SummaryCard
        highlight
        label="Total leads"
        value={count(summary?.total)}
        icon={Building2Icon}
        iconClass="bg-white text-primary"
      />
      <SummaryCard
        label={dueLabel}
        value={count(summary?.due)}
        icon={CalendarClockIcon}
        iconClass="bg-amber-100 text-amber-800"
      />
      <SummaryCard
        label="Stalled over 7 days"
        value={count(summary?.stalled)}
        icon={HourglassIcon}
        iconClass="bg-red-100 text-red-700"
      />
      <SummaryCard
        label="Open pipeline"
        value={summary && formatInr(summary.openValue)}
        icon={TrendingUpIcon}
        iconClass="bg-secondary text-primary"
      />
    </section>
  );
}

import type { ReactNode, Ref } from "react";
import type { StageDefinition, Workspace } from "@aivi/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { formatInr } from "./format";
import { STAGE_STYLES } from "./stageStyles";

export const stageColumnId = (code: number) => `stage-column-${code}`;

interface StageColumnProps {
  stage: StageDefinition;
  workspace: Workspace;
  /** Totals for the heading. Undefined while loading. */
  totals: StageTotals | undefined;
  ref?: Ref<HTMLElement>;
  /** List items: cards, `EmptyColumn` or `ColumnSkeleton`. */
  children: ReactNode;
}

export interface StageTotals {
  count: number;
  value: number;
}

export function EmptyColumn() {
  return <li className="rounded-lg bg-white/60 px-3 py-6 text-center text-xs text-slate-600">No leads</li>;
}

export function ColumnSkeleton() {
  return (
    <li>
      <Skeleton className="h-80 rounded-xl bg-white/70" />
    </li>
  );
}

export function StageColumn({ stage, workspace, totals, ref, children }: StageColumnProps) {
  const headingId = `${stageColumnId(stage.code)}-title`;
  return (
    <section
      ref={ref}
      id={stageColumnId(stage.code)}
      aria-labelledby={headingId}
      tabIndex={-1}
      className={cn(
        "flex max-h-[80dvh] w-[min(19rem,82vw)] shrink-0 snap-start flex-col self-start rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring",
        STAGE_STYLES[stage.code].column
      )}
    >
      <header className="flex h-11 shrink-0 items-center justify-between gap-2 px-3 text-xs">
        <h2 id={headingId} className="truncate font-semibold">
          {stage.labels[workspace]}
        </h2>
        {totals ? (
          <p className="flex shrink-0 gap-3 tabular-nums">
            <span>
              {totals.count.toLocaleString("en-IN")}
              <span className="sr-only"> {totals.count === 1 ? "lead" : "leads"}, total value</span>
            </span>
            <span className="font-medium">{formatInr(totals.value)}</span>
          </p>
        ) : (
          <Skeleton className="h-4 w-20 bg-white/70" />
        )}
      </header>
      <ul className="scrollbar-slim relative space-y-2.5 overflow-y-auto px-2 pb-2">
        {children}
      </ul>
    </section>
  );
}

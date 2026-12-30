import type { ReactNode } from "react";
import type { StageDefinition, Workspace } from "@aivi/shared";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { sumDealValue } from "./filters";
import { formatInr } from "./format";
import { STAGE_STYLES } from "./stageStyles";
import type { Account } from "./types";

export const stageColumnId = (code: number) => `stage-column-${code}`;

interface StageColumnProps {
  stage: StageDefinition;
  workspace: Workspace;
  /** Undefined while loading. */
  accounts: Account[] | undefined;
  renderCard: (account: Account) => ReactNode;
}

export function StageColumn({ stage, workspace, accounts, renderCard }: StageColumnProps) {
  const headingId = `${stageColumnId(stage.code)}-title`;
  return (
    <section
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
        {accounts ? (
          <p className="flex shrink-0 gap-3 tabular-nums">
            <span>
              {accounts.length}
              <span className="sr-only"> {accounts.length === 1 ? "lead" : "leads"}, total value</span>
            </span>
            <span className="font-medium">{formatInr(sumDealValue(accounts))}</span>
          </p>
        ) : (
          <Skeleton className="h-4 w-20 bg-primary/10" />
        )}
      </header>
      <ul className="scrollbar-slim relative space-y-2.5 overflow-y-auto px-2 pb-2">
        {accounts ? (
          accounts.length > 0 ? (
            accounts.map(renderCard)
          ) : (
            <li className="rounded-lg border border-border/50 bg-card/50 px-3 py-6 text-center text-xs text-muted-foreground">No leads</li>
          )
        ) : (
          <li>
            <Skeleton className="h-80 rounded-xl bg-primary/10" />
          </li>
        )}
      </ul>
    </section>
  );
}

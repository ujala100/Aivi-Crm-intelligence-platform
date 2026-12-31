import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { StageDefinition, Workspace } from "@aivi/shared";
import { Button } from "@/components/ui/button";
import { ColumnSkeleton, EmptyColumn, StageColumn, type StageTotals } from "./StageColumn";
import type { Account } from "./types";
import { getErrorMessage, useStageAccounts, type AccountFilters, type AccountSort } from "./useLiveAccounts";

/** True while the element is inside the scroll area, or about one column away from it. */
function useIsNear(target: RefObject<HTMLElement | null>, scrollArea: RefObject<HTMLElement | null>): boolean {
  const [isNear, setIsNear] = useState(typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (!target.current || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => setIsNear(entries.at(-1)?.isIntersecting ?? false), {
      root: scrollArea.current,
      rootMargin: "0px 320px"
    });
    observer.observe(target.current);
    return () => observer.disconnect();
  }, [target, scrollArea]);
  return isNear;
}

interface LiveStageColumnProps {
  stage: StageDefinition;
  workspace: Workspace;
  params: AccountFilters & { sort: AccountSort; q?: string };
  /** From the server's counts, never from the loaded cards. Undefined while loading. */
  totals: StageTotals | undefined;
  boardRef: RefObject<HTMLDivElement | null>;
  renderCard: (account: Account) => ReactNode;
}

export function LiveStageColumn({ stage, workspace, params, totals, boardRef, renderCard }: LiveStageColumnProps) {
  const ref = useRef<HTMLElement>(null);
  const isNear = useIsNear(ref, boardRef);
  const isEmpty = totals?.count === 0;
  const { accounts, isError, error, isFetchNextPageError, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } =
    useStageAccounts(workspace, stage.code, params, isNear && totals !== undefined && !isEmpty);

  return (
    <StageColumn ref={ref} stage={stage} workspace={workspace} totals={totals}>
      {isEmpty || accounts?.length === 0 ? <EmptyColumn /> : accounts?.map(renderCard)}
      {!isEmpty && !accounts && !isError && <ColumnSkeleton />}
      {!isEmpty && isError && (
        <li role="alert" className="space-y-2 rounded-lg bg-white/80 px-3 py-4 text-center text-xs">
          <p>{getErrorMessage(error)}</p>
          <Button
            size="sm"
            variant="outline"
            aria-label={`Try again: ${stage.labels[workspace]}`}
            onClick={() => void (isFetchNextPageError ? fetchNextPage() : refetch())}
          >
            Try again
          </Button>
        </li>
      )}
      {!isEmpty && !isError && hasNextPage && (
        <li>
          <Button
            size="sm"
            variant="outline"
            className="w-full"
            disabled={isFetchingNextPage}
            aria-label={`Show more: ${stage.labels[workspace]}`}
            onClick={() => void fetchNextPage()}
          >
            {isFetchingNextPage ? "Loading…" : "Show more"}
          </Button>
        </li>
      )}
    </StageColumn>
  );
}

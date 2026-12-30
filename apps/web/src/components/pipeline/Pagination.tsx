import { Button } from "@/components/ui/button";
import { getPageButtons } from "./leadFilters";

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}

export function Pagination({ page, pageSize, total, onPageChange }: PaginationProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);
  const format = (value: number) => value.toLocaleString("en-IN");

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3">
      <p className="text-xs text-muted-foreground tabular-nums">
        Showing {format(first)}–{format(last)} of {format(total)} {total === 1 ? "result" : "results"}
      </p>
      <nav aria-label="Pages" className="flex flex-wrap items-center gap-1.5">
        <Button variant="outline" size="sm" disabled={page === 1} onClick={() => onPageChange(page - 1)}>
          Previous
        </Button>
        {getPageButtons(page, pageCount).map((number, index) =>
          number === null ? (
            <span key={`gap-${index}`} className="px-1 text-muted-foreground" aria-hidden>
              …
            </span>
          ) : (
            <Button
              key={number}
              variant={number === page ? "default" : "outline"}
              size="sm"
              className="min-w-8 px-2 tabular-nums"
              aria-label={`Page ${number}`}
              aria-current={number === page ? "page" : undefined}
              onClick={() => onPageChange(number)}
            >
              {number}
            </Button>
          )
        )}
        <Button variant="outline" size="sm" disabled={page === pageCount} onClick={() => onPageChange(page + 1)}>
          Next
        </Button>
      </nav>
    </div>
  );
}

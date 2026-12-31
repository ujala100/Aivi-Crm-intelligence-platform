import type { ReactNode } from "react";
import { CHANNEL_PARTNERS } from "@aivi/shared";
import { ArrowDownWideNarrowIcon } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { FilterSelect } from "./FilterSelect";
import { QUICK_FILTERS, SORTS, type QuickFilter, type Sort } from "./filters";

export interface PipelineFilterValues {
  mineOnly: boolean;
  state: string | null;
  partner: string | null;
  quick: ReadonlySet<QuickFilter>;
  sort: Sort;
}

interface PipelineFiltersProps {
  values: PipelineFilterValues;
  onChange: (changes: Partial<PipelineFilterValues>) => void;
  /** Undefined hides the State and Partner filters, which the API doesn't have. */
  states: string[] | undefined;
  /** Counts shown on the chips. Undefined while loading. */
  counts: { due: number; stalled: number } | undefined;
  sorts?: readonly Sort[];
  dueLabel?: string;
  /** A button for the end of the first row. */
  action?: ReactNode;
}

export function PipelineFilters({
  values,
  onChange,
  states,
  counts,
  sorts = Object.keys(SORTS) as Sort[],
  dueLabel = QUICK_FILTERS.due,
  action
}: PipelineFiltersProps) {
  const chipCounts: Partial<Record<QuickFilter, number>> = counts ?? {};

  const toggleQuick = (filter: QuickFilter) => {
    const next = new Set(values.quick);
    if (!next.delete(filter)) next.add(filter);
    onChange({ quick: next });
  };

  return (
    <section aria-label="Filters" className="flex flex-wrap items-center gap-2">
      <ToggleGroup
        type="single"
        aria-label="Whose leads"
        value={values.mineOnly ? "mine" : "everyone"}
        // An empty value means the active side was clicked again. Keep it selected.
        onValueChange={(value) => value && onChange({ mineOnly: value === "mine" })}
      >
        <ToggleGroupItem value="everyone">Everyone</ToggleGroupItem>
        <ToggleGroupItem value="mine">My leads</ToggleGroupItem>
      </ToggleGroup>
      {states && (
        <>
          <FilterSelect
            label="State"
            value={values.state}
            options={states.map((state) => ({ value: state, label: state }))}
            onChange={(state) => onChange({ state })}
          />
          <FilterSelect
            label="Partner"
            value={values.partner}
            options={CHANNEL_PARTNERS.map((partner) => ({ value: partner, label: partner }))}
            onChange={(partner) => onChange({ partner })}
          />
        </>
      )}
      <Select value={values.sort} onValueChange={(sort) => onChange({ sort: sort as Sort })}>
        <SelectTrigger aria-label="Sort by" className="text-xs md:ml-auto">
          <ArrowDownWideNarrowIcon className="size-4 text-muted-foreground" aria-hidden />
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {sorts.map((sort) => (
            <SelectItem key={sort} value={sort}>
              {SORTS[sort]}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {action}
      <div role="group" aria-label="Quick filters" className="flex w-full flex-wrap gap-2 md:justify-end">
        {(Object.entries(QUICK_FILTERS) as [QuickFilter, string][]).map(([filter, label]) => {
          const active = values.quick.has(filter);
          const count = chipCounts[filter];
          return (
            <button
              key={filter}
              type="button"
              aria-pressed={active}
              onClick={() => toggleQuick(filter)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-medium outline-none focus-visible:ring-2 focus-visible:ring-ring",
                active ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-accent"
              )}
            >
              {filter === "due" ? dueLabel : label}
              {count !== undefined && (
                <span className={cn("tabular-nums", active ? "" : "text-destructive")}>{count}</span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

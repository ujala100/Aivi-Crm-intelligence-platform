import type { ReactNode } from "react";
import { CHANNEL_PARTNERS, type StageCode, type Workspace } from "@aivi/shared";
import { SearchIcon } from "lucide-react";
import { WORKSPACE_LABELS } from "@/components/layout/workspaceLabels";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { BOARD_STAGES } from "./filters";
import { FilterSelect } from "./FilterSelect";
import {
  CALLBACK_FILTERS,
  MIN_SEARCH_LENGTH,
  toSearchTerm,
  UNASSIGNED,
  type CallbackFilter,
  type LeadFilterValues
} from "./leadFilters";
import type { Rep } from "./types";

interface LeadsFiltersProps {
  workspace: Workspace;
  values: LeadFilterValues;
  onChange: (changes: Partial<LeadFilterValues>) => void;
  /** Undefined means the real API: no state, partner or contact-name search. */
  states: string[] | undefined;
  reps: readonly Rep[];
  /** Undefined while loading. */
  resultCount: number | undefined;
  /** A button for the end of the row. */
  action?: ReactNode;
}

export function LeadsFilters({ workspace, values, onChange, states, reps, resultCount, action }: LeadsFiltersProps) {
  const noun = WORKSPACE_LABELS[workspace].accountNoun.toLowerCase();
  const searchLabel = states ? `Search ${noun} or contact` : `Search ${noun}, email or phone`;
  const isSearchTooShort = !states && values.search.trim() !== "" && toSearchTerm(values.search) === "";
  return (
    <Card role="group" aria-label="Filters" className="space-y-2.5 p-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className={cn("relative w-full", states ? "sm:w-60" : "sm:w-72")}>
          <SearchIcon
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="search"
            value={values.search}
            onChange={(event) => onChange({ search: event.target.value })}
            maxLength={120}
            aria-label={searchLabel}
            placeholder={searchLabel}
            className="bg-muted pl-9 text-xs"
          />
        </div>
        <FilterSelect
          label="Stage"
          value={values.stage === null ? null : String(values.stage)}
          options={BOARD_STAGES.map((stage) => ({ value: String(stage.code), label: stage.labels[workspace] }))}
          onChange={(stage) => onChange({ stage: stage === null ? null : (Number(stage) as StageCode) })}
        />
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
        <FilterSelect
          label="Rep"
          value={values.rep}
          options={[
            { value: UNASSIGNED, label: "Unassigned" },
            ...reps.map((rep) => ({ value: rep.uid, label: rep.fullName }))
          ]}
          onChange={(rep) => onChange({ rep })}
        />
        <FilterSelect
          label="Callback due"
          allLabel="Any"
          value={values.callback}
          options={Object.entries(CALLBACK_FILTERS).map(([value, label]) => ({ value, label }))}
          onChange={(callback) => onChange({ callback: callback as CallbackFilter | null })}
        />
        {action && <div className="ml-auto">{action}</div>}
      </div>
      {resultCount === undefined ? (
        <Skeleton className="h-4 w-20" />
      ) : (
        <p role="status" className="text-xs text-muted-foreground tabular-nums">
          {resultCount.toLocaleString("en-IN")} {resultCount === 1 ? "result" : "results"}
        </p>
      )}
      {isSearchTooShort && (
        <p className="text-xs text-muted-foreground">Type at least {MIN_SEARCH_LENGTH} characters to search.</p>
      )}
    </Card>
  );
}

import { useEffect, useMemo, useState } from "react";
import type { Workspace } from "@aivi/shared";
import { isSampleMode } from "./dataMode";
import { getStates, sortAccounts } from "./filters";
import { applyLeadFilters, toSearchTerm, type LeadFilterValues } from "./leadFilters";
import type { Account } from "./types";
import { getErrorMessage, useAccountPage } from "./useLiveAccounts";
import { useSampleAccounts } from "./useSampleAccounts";

const TYPING_DELAY_MS = 300;

export interface LeadsPageData {
  isSample: boolean;
  /** One page of leads. Undefined while loading. */
  accounts: Account[] | undefined;
  /** Leads on all pages. Undefined while loading. */
  total: number | undefined;
  /** Choices for the State filter. Undefined when the API can't filter by state or partner. */
  states: string[] | undefined;
  /** When this data was loaded, for "overdue" and "3d ago". */
  now: Date;
  error: string | undefined;
  retry: () => void;
}

/** The value once it has stopped changing. Clearing it takes effect at once. */
function useSettled(value: string): { value: string; isSettled: boolean } {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), value === "" ? 0 : TYPING_DELAY_MS);
    return () => clearTimeout(timer);
  }, [value]);
  return value === "" ? { value, isSettled: true } : { value: settled, isSettled: settled === value };
}

function useLiveLeadsPage(
  workspace: Workspace,
  filters: LeadFilterValues,
  page: number,
  pageSize: number,
  enabled: boolean
): LeadsPageData {
  const search = useSettled(toSearchTerm(filters.search));
  const query = useAccountPage(
    workspace,
    {
      stage: filters.stage ?? undefined,
      q: search.value || undefined,
      assigned_rep_uid: filters.rep ?? undefined,
      callback_due: filters.callback ?? undefined,
      sort: "last_activity_desc",
      page,
      limit: pageSize
    },
    enabled && search.isSettled
  );
  const { dataUpdatedAt } = query;
  return {
    isSample: false,
    accounts: search.isSettled ? query.accounts : undefined,
    total: search.isSettled ? query.total : undefined,
    // TODO(Vinith): show the State and Partner filters once the API supports them.
    states: undefined,
    now: useMemo(() => new Date(dataUpdatedAt), [dataUpdatedAt]),
    error: query.isError ? getErrorMessage(query.error) : undefined,
    retry: () => void query.refetch()
  };
}

function useSampleLeadsPage(
  workspace: Workspace,
  filters: LeadFilterValues,
  page: number,
  pageSize: number,
  enabled: boolean
): LeadsPageData {
  const { accounts, isError, retry } = useSampleAccounts(workspace, { enabled });
  const { leads, now } = useMemo(() => {
    const now = new Date();
    return { now, leads: accounts && sortAccounts(applyLeadFilters(accounts, filters, now), "recently_active") };
  }, [accounts, filters]);

  return {
    isSample: true,
    accounts: leads?.slice((page - 1) * pageSize, page * pageSize),
    total: leads?.length,
    states: useMemo(() => getStates(accounts ?? []), [accounts]),
    now,
    error: isError ? "Please try again." : undefined,
    retry: () => void retry()
  };
}

/** The leads table's data, from the real API or, in sample mode, from the invented leads. */
export function useLeadsPage(workspace: Workspace, filters: LeadFilterValues, page: number, pageSize: number) {
  const isSample = isSampleMode();
  // Hooks must always run, so the unused one is switched off instead of skipped.
  const live = useLiveLeadsPage(workspace, filters, page, pageSize, !isSample);
  const sample = useSampleLeadsPage(workspace, filters, page, pageSize, isSample);
  return isSample ? sample : live;
}

import type { StageCode } from "@aivi/shared";
import { applyBaseFilters, isOverdue } from "./filters";
import { istDay } from "./format";
import type { Account } from "./types";

/** Same options and meaning as the API's `callback_due` filter. */
export const CALLBACK_FILTERS = {
  overdue: "Overdue",
  today: "Today",
  upcoming: "Upcoming"
} as const;
export type CallbackFilter = keyof typeof CALLBACK_FILTERS;

export const UNASSIGNED = "unassigned";

export interface LeadFilterValues {
  search: string;
  stage: StageCode | null;
  state: string | null;
  partner: string | null;
  /** A rep's uid, or UNASSIGNED. */
  rep: string | null;
  callback: CallbackFilter | null;
}

export const NO_LEAD_FILTERS: LeadFilterValues = {
  search: "",
  stage: null,
  state: null,
  partner: null,
  rep: null,
  callback: null
};

function matchesSearch(account: Account, search: string): boolean {
  const text = search.trim().toLowerCase();
  if (!text) return true;
  const fields = [account.name, account.primary_contact_name, account.primary_email, account.website_domain];
  if (fields.some((field) => field?.toLowerCase().includes(text))) return true;
  // Let people type a phone number with spaces, dashes or +91.
  if (!/^[\d\s()+-]+$/.test(text)) return false;
  const digits = text.replace(/\D/g, "");
  return digits !== "" && (account.primary_phone ?? "").replace(/\D/g, "").includes(digits);
}

function matchesCallback(account: Account, filter: CallbackFilter, now: Date): boolean {
  if (account.next_callback_at === null) return false;
  if (filter === "overdue") return isOverdue(account, now);
  const callback = new Date(account.next_callback_at);
  return filter === "today" ? istDay(callback) === istDay(now) : callback > now;
}

/** The API ignores shorter searches. */
export const MIN_SEARCH_LENGTH = 3;

/** What to send as the API's `q`, or "" when there is too little to search for. */
export function toSearchTerm(search: string): string {
  const text = search.trim();
  // Phone numbers are stored as 10 digits, so drop the spaces, dashes and +91 people type.
  const isPhone = /\d/.test(text) && /^[\d\s()+-]+$/.test(text);
  const term = isPhone
    ? text
        .replace(/^\+\s*91/, "")
        .replace(/\D/g, "")
        .replace(/^(?:91|0)(?=\d{10}$)/, "")
    : text;
  return term.length >= MIN_SEARCH_LENGTH ? term : "";
}

/** Filters the sample leads. With real data the server does this. */
export function applyLeadFilters(accounts: Account[], filters: LeadFilterValues, now: Date): Account[] {
  const { search, stage, state, partner, rep, callback } = filters;
  return applyBaseFilters(accounts, { ownerUid: rep === UNASSIGNED ? null : rep, state, partner }).filter(
    (account) =>
      (rep !== UNASSIGNED || account.assigned_rep_uid === null) &&
      (stage === null || account.stage === stage) &&
      (callback === null || matchesCallback(account, callback, now)) &&
      matchesSearch(account, search)
  );
}

/** Page buttons to show, such as 1 2 3 … 40. A gap is null. */
export function getPageButtons(page: number, pageCount: number): (number | null)[] {
  const start = Math.max(1, Math.min(page - 1, pageCount - 2));
  const pages = [...new Set([1, start, start + 1, start + 2, pageCount])]
    .filter((number) => number <= pageCount)
    .sort((a, b) => a - b);
  return pages.flatMap((number, index) => {
    const skipped = number - (pages[index - 1] ?? 0) - 1;
    if (skipped === 0) return [number];
    // One missing page takes the same space as the dots, so show it.
    return skipped === 1 ? [number - 1, number] : [null, number];
  });
}

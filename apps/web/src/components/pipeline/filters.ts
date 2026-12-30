import { STAGES, type StageCode, type StageDefinition } from "@aivi/shared";
import { istDay } from "./format";
import type { Account } from "./types";

const STALLED_AFTER_MS = 7 * 24 * 3_600_000;

export const QUICK_FILTERS = {
  due: "Due today",
  stalled: "Stalled",
  unassigned: "Unassigned",
  closing: "Closing stages"
} as const;
export type QuickFilter = keyof typeof QUICK_FILTERS;

export const SORTS = {
  longest_waiting: "Longest waiting",
  next_callback: "Next callback",
  highest_value: "Highest value",
  recently_active: "Recently active"
} as const;
export type Sort = keyof typeof SORTS;

/** Working stages in order, with Not Interested last so the board starts at Start. */
export const BOARD_STAGES: readonly StageDefinition[] = [
  ...STAGES.filter((stage) => stage.code !== 0),
  ...STAGES.filter((stage) => stage.code === 0)
];

/** A callback today (Indian time) or earlier. */
export function isDue(account: Account, now: Date): boolean {
  return account.next_callback_at !== null && istDay(new Date(account.next_callback_at)) <= istDay(now);
}

export function isOverdue(account: Account, now: Date): boolean {
  return account.next_callback_at !== null && new Date(account.next_callback_at) < now;
}

/** Same meaning as the API's `rotting` filter: Stages 1 to 9 with no activity for 7 days. */
export function isStalled(account: Account, now: Date): boolean {
  const isWorking = account.stage >= 1 && account.stage <= 9;
  return isWorking && now.getTime() - new Date(account.last_activity_at).getTime() > STALLED_AFTER_MS;
}

/** From the proposal being sent until the deal is won. */
export function isClosingStage(stage: StageCode): boolean {
  return stage >= 6 && stage <= 9;
}

/** The states these leads are in, for the State filter. */
export function getStates(accounts: Account[]): string[] {
  return [...new Set(accounts.map((account) => account.state_region))]
    .filter((state): state is string => Boolean(state))
    .sort();
}

export interface BaseFilters {
  /** Only this rep's leads, or everyone's when null. */
  ownerUid: string | null;
  state: string | null;
  partner: string | null;
}

export function applyBaseFilters(accounts: Account[], { ownerUid, state, partner }: BaseFilters): Account[] {
  return accounts.filter(
    (account) =>
      (ownerUid === null || account.assigned_rep_uid === ownerUid) &&
      (state === null || account.state_region === state) &&
      (partner === null || account.channel_partner === partner)
  );
}

export function applyQuickFilters(accounts: Account[], active: ReadonlySet<QuickFilter>, now: Date): Account[] {
  return accounts.filter(
    (account) =>
      (!active.has("due") || isDue(account, now)) &&
      (!active.has("stalled") || isStalled(account, now)) &&
      (!active.has("unassigned") || account.assigned_rep_uid === null) &&
      (!active.has("closing") || isClosingStage(account.stage))
  );
}

export function sortAccounts(accounts: Account[], sort: Sort): Account[] {
  const time = (iso: string | null) => (iso ? new Date(iso).getTime() : Number.MAX_SAFE_INTEGER);
  const compare: Record<Sort, (a: Account, b: Account) => number> = {
    longest_waiting: (a, b) => time(a.last_activity_at) - time(b.last_activity_at),
    next_callback: (a, b) => time(a.next_callback_at) - time(b.next_callback_at),
    highest_value: (a, b) => Number(b.deal_value_inr) - Number(a.deal_value_inr),
    recently_active: (a, b) => time(b.last_activity_at) - time(a.last_activity_at)
  };
  return [...accounts].sort(compare[sort]);
}

export function sumDealValue(accounts: Account[]): number {
  return accounts.reduce((sum, account) => sum + Number(account.deal_value_inr), 0);
}

export function getOpenPipelineValue(accounts: Account[]): number {
  return sumDealValue(accounts.filter((account) => STAGES[account.stage]?.includedInOpenPipeline));
}

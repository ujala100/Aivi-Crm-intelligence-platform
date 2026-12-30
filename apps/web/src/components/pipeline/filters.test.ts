import { CHANNEL_PARTNERS, PRICING_SLABS, STAGES, WORKSPACES } from "@aivi/shared";
import { beforeAll, describe, expect, it } from "vitest";
import { fetchSampleAccounts, SAMPLE_REPS } from "@/mocks/sampleAccounts";
import {
  applyBaseFilters,
  applyQuickFilters,
  BOARD_STAGES,
  getOpenPipelineValue,
  isDue,
  isOverdue,
  isStalled,
  sortAccounts
} from "./filters";
import type { Account } from "./types";

const admin = { uid: "a", role: "admin" } as const;
const now = new Date("2026-12-26T06:00:00Z"); // 11:30 in India
let template: Account;
const make = (changes: Partial<Account>): Account => ({ ...template, ...changes });

beforeAll(async () => {
  template = (await fetchSampleAccounts(admin, "campus", 0))[0]!;
});

it("puts every shared stage on the board once, with Not Interested last", () => {
  expect(BOARD_STAGES.map((stage) => stage.code)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 0]);
  expect(BOARD_STAGES).toHaveLength(STAGES.length);
});

it("separates overdue, due later today, and tomorrow", () => {
  const earlier = make({ next_callback_at: "2026-12-26T05:00:00Z" });
  const laterToday = make({ next_callback_at: "2026-12-26T18:00:00Z" }); // 23:30 in India
  const tomorrow = make({ next_callback_at: "2026-12-26T19:00:00Z" }); // 00:30 on the 27th
  expect([earlier, laterToday, tomorrow].map((account) => isDue(account, now))).toEqual([true, true, false]);
  expect([earlier, laterToday, tomorrow].map((account) => isOverdue(account, now))).toEqual([true, false, false]);
  expect(isDue(make({ next_callback_at: null }), now)).toBe(false);
});

it("counts only working stages as stalled, after 7 days", () => {
  const old = "2026-12-18T00:00:00Z";
  expect(isStalled(make({ stage: 1, last_activity_at: old }), now)).toBe(true);
  expect(isStalled(make({ stage: 1, last_activity_at: "2026-12-20T00:00:00Z" }), now)).toBe(false);
  expect(isStalled(make({ stage: 0, last_activity_at: old }), now)).toBe(false);
  expect(isStalled(make({ stage: 10, last_activity_at: old }), now)).toBe(false);
});

it("leaves Not Interested and Won out of the open pipeline, and adds string amounts as numbers", () => {
  const accounts = ([0, 1, 9, 10] as const).map((stage) => make({ stage, deal_value_inr: "100.50" }));
  expect(getOpenPipelineValue(accounts)).toBe(201);
});

it("combines filters and sorts without changing the original list", () => {
  const a = make({ account_id: "a", state_region: "Goa", assigned_rep_uid: "r1", deal_value_inr: "9" });
  const b = make({ account_id: "b", state_region: "Goa", assigned_rep_uid: null, deal_value_inr: "100" });
  const c = make({ account_id: "c", state_region: "Punjab", assigned_rep_uid: null, deal_value_inr: "50" });
  const list = [a, b, c];
  expect(applyBaseFilters(list, { ownerUid: "r1", state: null, partner: null })).toEqual([a]);
  const goa = applyBaseFilters(list, { ownerUid: null, state: "Goa", partner: null });
  expect(applyQuickFilters(goa, new Set(["unassigned"]), now)).toEqual([b]);
  expect(sortAccounts(list, "highest_value")).toEqual([b, c, a]);
  expect(list).toEqual([a, b, c]);
});

describe("sample data", () => {
  it.each(WORKSPACES)("uses only shared plans and partners, and fills every stage, in %s", async (workspace) => {
    const accounts = await fetchSampleAccounts(admin, workspace, 0);
    expect(new Set(accounts.map((account) => account.stage)).size).toBe(STAGES.length);
    for (const account of accounts) {
      expect(account.workspace).toBe(workspace);
      expect(PRICING_SLABS[workspace].map((slab) => slab.key)).toContain(account.pricing_slab);
      expect(CHANNEL_PARTNERS).toContain(account.channel_partner);
    }
  });

  it("gives an associate only their own leads and the unclaimed pool, like the API", async () => {
    const uid = SAMPLE_REPS[0]!.uid;
    const accounts = await fetchSampleAccounts({ uid, role: "associate" }, "campus", 0);
    expect(accounts.some((account) => account.assigned_rep_uid === uid)).toBe(true);
    for (const { assigned_rep_uid, stage } of accounts) {
      expect(assigned_rep_uid === uid || (assigned_rep_uid === null && stage === 1)).toBe(true);
    }
  });
});

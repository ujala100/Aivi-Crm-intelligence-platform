import { beforeAll, expect, it } from "vitest";
import { fetchSampleAccounts } from "@/mocks/sampleAccounts";
import {
  applyLeadFilters,
  getPageButtons,
  NO_LEAD_FILTERS,
  toSearchTerm,
  UNASSIGNED,
  type LeadFilterValues
} from "./leadFilters";
import type { Account } from "./types";

const now = new Date("2026-12-26T06:00:00Z"); // 11:30 in India
let template: Account;
const make = (changes: Partial<Account>): Account => ({ ...template, ...changes });
const matches = (account: Account, changes: Partial<LeadFilterValues>) =>
  applyLeadFilters([account], { ...NO_LEAD_FILTERS, ...changes }, now).length === 1;

beforeAll(async () => {
  template = (await fetchSampleAccounts({ uid: "a", role: "admin" }, "campus", 0))[0]!;
});

it("searches the name, contact, email, website and phone", () => {
  const account = make({
    name: "Cedar Slope",
    primary_contact_name: "Dr. A. Negi",
    primary_email: "hello@mail.invalid",
    website_domain: "slope.invalid",
    primary_phone: "+91 90000 00123"
  });
  for (const search of ["", "  cedar ", "negi", "hello@", "slope.inv", "90000 00123", "+91-90000", "9000000123"]) {
    expect(matches(account, { search }), search).toBe(true);
  }
  for (const search of ["maple", "555", "- -", "cedar 9"]) expect(matches(account, { search }), search).toBe(false);
  expect(matches(make({ primary_contact_name: null, primary_phone: null }), { search: "123" })).toBe(false);
});

it("filters callbacks like the API, using Indian days", () => {
  const callbacks = {
    earlierToday: "2026-12-26T05:00:00Z",
    laterToday: "2026-12-26T18:00:00Z", // 23:30 in India
    tomorrow: "2026-12-26T19:00:00Z", // 00:30 on the 27th
    none: null
  };
  const matching = (callback: LeadFilterValues["callback"]) =>
    Object.entries(callbacks)
      .filter(([, next_callback_at]) => matches(make({ next_callback_at }), { callback }))
      .map(([name]) => name);
  expect(matching("overdue")).toEqual(["earlierToday"]);
  expect(matching("today")).toEqual(["earlierToday", "laterToday"]);
  expect(matching("upcoming")).toEqual(["laterToday", "tomorrow"]);
});

it("filters by rep, unassigned, and Stage 0", () => {
  const owned = make({ assigned_rep_uid: "r1", stage: 0 });
  const free = make({ assigned_rep_uid: null, stage: 1 });
  expect([owned, free].map((account) => matches(account, { rep: "r1" }))).toEqual([true, false]);
  expect([owned, free].map((account) => matches(account, { rep: UNASSIGNED }))).toEqual([false, true]);
  expect([owned, free].map((account) => matches(account, { stage: 0 }))).toEqual([true, false]);
});

it.each([
  [1, 1, [1]],
  [1, 2, [1, 2]],
  [2, 3, [1, 2, 3]],
  [1, 667, [1, 2, 3, null, 667]],
  [3, 5, [1, 2, 3, 4, 5]],
  [4, 10, [1, 2, 3, 4, 5, null, 10]],
  [5, 10, [1, null, 4, 5, 6, null, 10]],
  [10, 10, [1, null, 8, 9, 10]]
])("on page %d of %d shows %j", (page, pageCount, expected) => {
  expect(getPageButtons(page, pageCount)).toEqual(expected);
});

it.each([
  ["  clay fort ", "clay fort"],
  ["cl", ""],
  ["+91 90000 00123", "9000000123"],
  ["919000000123", "9000000123"],
  ["09000000123", "9000000123"],
  ["90000 0", "900000"],
  ["+91 9", ""],
  ["---", "---"]
])("sends the search %j as %j", (typed, sent) => {
  expect(toSearchTerm(typed)).toBe(sent);
});

import { reclaimStalledSchema, STAGES, type StageCode, type Workspace } from "@aivi/shared";
import { vi } from "vitest";
import type { Account, TeamMember } from "@/components/pipeline/types";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const BASE_URL = "http://api.invalid/api/crm";

export function makeAccount(id: number, changes: Partial<Account> = {}): Account {
  const stage = changes.stage ?? 1;
  const anHourAgo = new Date(Date.now() - HOUR).toISOString();
  return {
    account_id: String(id),
    workspace: "campus",
    name: `Lead ${id}`,
    stage,
    stage_key: STAGES[stage]!.key,
    assigned_rep_uid: null,
    claimed_at: null,
    last_activity_at: anHourAgo,
    next_callback_at: null,
    primary_contact_name: "Asha Rao",
    primary_contact_role: null,
    primary_email: null,
    primary_phone: "+91 90000 00123",
    phone_normalized: "9000000123",
    linkedin_url: null,
    website_url: null,
    website_domain: null,
    state_region: "Goa",
    city: "Panaji",
    pricing_slab: null,
    deal_value_inr: "100000.00",
    channel_partner: "Direct",
    tech_stack: [],
    security_score: null,
    missing_headers_count: null,
    disqualified_reason: null,
    reopen_after_date: null,
    demo_scheduled_at: null,
    demo_link: null,
    mou_sent_at: null,
    mou_doc_url: null,
    mou_signed_at: null,
    pilot_started_at: null,
    closed_won_at: null,
    version: 1,
    created_at: "2026-12-01T06:00:00.000Z",
    updated_at: anHourAgo,
    ...changes
  };
}

const isStale = (row: Account, days: number) => Date.now() - new Date(row.last_activity_at).getTime() > days * DAY;

/** For `last_activity_at` and `next_callback_at`. */
export const daysFromNow = (days: number) => new Date(Date.now() + days * DAY).toISOString();

export interface FakeRequest {
  method: string;
  /** Path under /api/crm, such as "/accounts". */
  path: string;
  query: Record<string, string>;
  body: Record<string, unknown> | undefined;
}

export interface FakeFailure {
  status: number;
  code: string;
  message: string;
}

const ok = (data: unknown, pagination?: object) =>
  Response.json({ ok: true, data, meta: { requestId: "test", ...(pagination && { pagination }) } });

const fail = ({ status, code, message }: FakeFailure) =>
  Response.json({ ok: false, error: { code, message, requestId: "test" } }, { status });

const ALREADY_ARCHIVED = { status: 404, code: "NOT_FOUND", message: "Account not found or already archived." };
const SOME_ARCHIVED = {
  status: 404,
  code: "NOT_FOUND",
  message: "One or more accounts were not found or are archived."
};

export const TEAM: TeamMember[] = [
  { uid: "a1", fullName: "Alok Verma", role: "admin", assignedProducts: ["campus"] },
  { uid: "r1", fullName: "Rohan Kapoor", role: "associate", assignedProducts: ["campus", "hmw"] },
  { uid: "r2", fullName: "Neha Kulkarni", role: "associate", assignedProducts: ["campus"] },
  { uid: "u1", fullName: "Test Person", role: "admin", assignedProducts: ["campus", "hmw"] }
];

/**
 * Answers the accounts and users requests in the API's own format, from `accounts` and `TEAM`. It is a stand-in
 * for tests, not proof of what the real server does.
 */
export function startFakeApi(accounts: Account[]) {
  const requests: FakeRequest[] = [];
  const api = {
    accounts,
    requests,
    /** Return a failure to make that request fail. */
    failWhen: (_request: FakeRequest): FakeFailure | undefined => undefined,
    /** Return a promise to hold that request's answer back. */
    holdWhen: (_request: FakeRequest): Promise<void> | undefined => undefined,
    /** Requests so far for one path, newest last. */
    sent: (path: string) => {
      const [requestPath, queryString] = path.split("?", 2);
      const query = new URLSearchParams(queryString);
      return requests.filter((request) =>
        request.path === requestPath &&
        [...query.entries()].every(([key, value]) => request.query[key] === value)
      );
    },
    forget: () => void requests.splice(0)
  };

  const matching = ({ query }: FakeRequest, useStage: boolean) =>
    api.accounts.filter(
      (row) =>
        row.workspace === (query.workspace as Workspace) &&
        (!useStage || query.stage === undefined || row.stage === Number(query.stage)) &&
        (query.assigned_rep_uid === undefined ||
          (row.assigned_rep_uid ?? "unassigned") === query.assigned_rep_uid) &&
        (query.callback_due !== "overdue" ||
          (row.next_callback_at !== null && new Date(row.next_callback_at) < new Date())) &&
        (query.rotting !== "true" || (row.stage >= 1 && row.stage <= 9 && isStale(row, 7))) &&
        (query.callback_due !== "today" ||
          (row.next_callback_at !== null && new Date(row.next_callback_at).toDateString() === new Date().toDateString())) &&
        (query.q === undefined || row.name.toLowerCase().includes(query.q.toLowerCase()))
    );

  const answer = (request: FakeRequest): Response => {
    const { method, path, query, body } = request;
    if (method === "GET" && path === "/accounts/stage-counts") {
      const rows = matching(request, false);
      const stages = STAGES.map(({ code }) => {
        const inStage = rows.filter((row) => row.stage === code);
        const totalValueInr = inStage.reduce((sum, row) => sum + Number(row.deal_value_inr), 0);
        return { stage: code, count: inStage.length, totalValueInr };
      });
      return ok({ workspace: query.workspace, stages });
    }
    if (method === "GET" && path === "/accounts") {
      const rows = matching(request, true);
      const page = Number(query.page);
      const limit = Number(query.limit);
      const totalPages = Math.max(1, Math.ceil(rows.length / limit));
      return ok(
        { accounts: rows.slice((page - 1) * limit, page * limit) },
        { page, limit, total: rows.length, totalPages }
      );
    }
    if (method === "GET" && path === "/users") {
      return ok({ users: TEAM.filter((member) => member.assignedProducts.includes(query.workspace as Workspace)) });
    }
    if (method === "POST" && path === "/accounts/bulk-assign") {
      const { account_ids, assigned_rep_uid } = body as { account_ids: number[]; assigned_rep_uid: string };
      const isChosen = (row: Account) => account_ids.includes(Number(row.account_id));
      if (api.accounts.filter(isChosen).length !== account_ids.length) return fail(SOME_ARCHIVED);
      api.accounts = api.accounts.map((row) => (isChosen(row) ? { ...row, assigned_rep_uid } : row));
      return ok({ assignedCount: account_ids.length, assignedRepUid: assigned_rep_uid });
    }
    if (method === "POST" && path === "/accounts/reclaim") {
      const rules = reclaimStalledSchema.parse(body);
      const chosen = api.accounts.filter(
        (row) =>
          row.workspace === rules.workspace &&
          rules.stages.includes(row.stage) &&
          row.assigned_rep_uid !== null &&
          isStale(row, rules.stale_days) &&
          (!rules.skip_future_callbacks || !row.next_callback_at || new Date(row.next_callback_at) <= new Date())
      );
      const last_activity_at = new Date().toISOString();
      api.accounts = api.accounts.map((row) =>
        chosen.includes(row) ? { ...row, stage: 1, assigned_rep_uid: null, last_activity_at } : row
      );
      return ok({ reclaimedCount: chosen.length, accountIds: chosen.map((row) => Number(row.account_id)) });
    }
    const archivedId = /^\/accounts\/(\d+)$/.exec(path)?.[1];
    if (method === "DELETE" && archivedId) {
      if (!api.accounts.some((row) => row.account_id === archivedId)) return fail(ALREADY_ARCHIVED);
      api.accounts = api.accounts.filter((row) => row.account_id !== archivedId);
      return ok({ accountId: Number(archivedId), archived: true });
    }
    if (method === "GET" && path === "/analytics/summary") {
      const rows = matching(request, false);
      const countsByStage: Record<string, number> = {};
      const valueByStageInr: Record<string, number> = {};
      for (const stage of STAGES) {
        const inStage = rows.filter((row) => row.stage === stage.code);
        countsByStage[String(stage.code)] = inStage.length;
        valueByStageInr[String(stage.code)] = inStage.reduce((sum, row) => sum + Number(row.deal_value_inr), 0);
      }
      const activeLeadsCount = rows.filter((row) => STAGES[row.stage]?.includedInOpenPipeline).length;
      const openPipelineInr = rows.filter((row) => STAGES[row.stage]?.includedInOpenPipeline).reduce((sum, row) => sum + Number(row.deal_value_inr), 0);
      const committedRevenueInr = rows.filter((row) => row.stage === 8 || row.stage === 9).reduce((sum, row) => sum + Number(row.deal_value_inr), 0);
      const wonRevenueInr = rows.filter((row) => row.stage === 10).reduce((sum, row) => sum + Number(row.deal_value_inr), 0);
      return ok({ workspace: query.workspace, wins: countsByStage["10"] ?? 0, activeLeadsCount, openPipelineInr, committedRevenueInr, wonRevenueInr,
        poolToWinRate: 0, qualifiedWinRate: 0, countsByStage, valueByStageInr });
    }
    if (method === "POST" && /^\/accounts\/\d+\/calls$/.test(path) && body) {
      return ok({ call: { ...body, account_id: path.split("/")[2] } });
    }
    if (method === "GET" && /^\/accounts\/\d+\/calls$/.test(path)) {
      return ok({ calls: [] });
    }
    const detailId = /^\/accounts\/(\d+)$/.exec(path)?.[1];
    if (method === "GET" && detailId) {
      const account = api.accounts.find((row) => row.account_id === detailId);
      if (!account) throw new Error(`No fake account exists for ${detailId}.`);
      return ok({ account, recentCalls: [], recentActivity: [] });
    }
    const id = /^\/accounts\/(\d+)\/transition$/.exec(path)?.[1];
    const account = api.accounts.find((row) => row.account_id === id);
    if (method === "POST" && account && body) {
      const { to_stage, version: _version, ...details } = body;
      const stage = to_stage as StageCode;
      const moved = { ...account, ...details, stage, version: account.version + 1 };
      api.accounts = api.accounts.map((row) => (row === account ? moved : row));
      return ok({ account: moved });
    }
    throw new Error(`The fake API has no answer for ${method} ${path}`);
  };

  vi.stubEnv("VITE_USE_MOCK_AUTH", "false");
  vi.stubEnv("VITE_API_BASE_URL", BASE_URL);
  vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
    const url = new URL(input);
    const request: FakeRequest = {
      method: init.method ?? "GET",
      path: url.pathname.replace("/api/crm", ""),
      query: Object.fromEntries(url.searchParams),
      body: typeof init.body === "string" ? (JSON.parse(init.body) as Record<string, unknown>) : undefined
    };
    requests.push(request);
    await api.holdWhen(request);
    const failure = api.failWhen(request);
    return failure ? fail(failure) : answer(request);
  });
  return api;
}

/** A promise to hold a request with, and the function that lets it go. */
export function hold() {
  let release = () => {};
  const promise = new Promise<void>((resolve) => (release = resolve));
  return { promise, release };
}

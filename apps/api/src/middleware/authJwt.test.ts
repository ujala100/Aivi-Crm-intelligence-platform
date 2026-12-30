import assert from "node:assert/strict";
import { test } from "node:test";
import type { Request, Response } from "express";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { createFirebaseAuth } from "./authJwt.js";
import { errorHandler } from "./errorHandler.js";
import { AppError } from "../utils/errors.js";

const project = "unit-test";
const { privateKey, publicKey } = await generateKeyPair("RS256");
const keys = createLocalJWKSet({ keys: [{ ...await exportJWK(publicKey), kid: "local" }] });
const now = Math.floor(Date.now() / 1000);
const row = {
  uid: "rep", email: "rep@example.invalid", full_name: "Test Rep",
  role: "associate" as const, assigned_products: ["campus"], is_active: true
};

async function bearer(overrides: Record<string, unknown> = {}, kid = "local",
                      alg = "RS256", key = privateKey) {
  const token = await new SignJWT({
    iss: `https://securetoken.google.com/${project}`, aud: project, sub: row.uid,
    exp: now + 3600, iat: now, auth_time: now - 20,
    email: "other@example.invalid", role: "super_admin", assignedProducts: ["hmw"],
    ...overrides
  }).setProtectedHeader({ alg, kid }).sign(key);
  return `Bearer ${token}`;
}

type Dependencies = Parameters<typeof createFirebaseAuth>;
async function run(header?: string, lookup: Dependencies[2] = async () => row,
                   resolve: Dependencies[1] = keys, getProject = () => project as string) {
  const queries: string[] = [];
  const middleware = createFirebaseAuth(getProject, resolve, async uid => {
    queries.push(uid);
    return lookup(uid);
  });
  const req = { header: (name: string) => name === "authorization" ? header : undefined } as Request;
  const res = { locals: { requestId: "request" } } as Response;
  const calls: unknown[] = [];
  await middleware(req, res, err => calls.push(err));
  assert.equal(calls.length, 1);
  return { err: calls[0], user: res.locals.user, queries };
}

function failure(result: Awaited<ReturnType<typeof run>>, status: number, code: string) {
  assert.equal(result.user, undefined);
  assert.deepEqual(result.queries, status === 401 || status === 503 ? [] : [row.uid]);
  assert.ok(result.err instanceof AppError);
  assert.equal(result.err.status, status);
  assert.equal(result.err.code, code);
}

for (const [label, header] of Object.entries({
  missing: undefined, basic: "Basic abc", empty: "Bearer ", malformed: "Bearer bad",
  invalidHeader: "Bearer abc.def.ghi"
})) {
  test(`401 for ${label} credentials`, async () => failure(await run(header), 401, "UNAUTHORIZED"));
}

const invalid: Record<string, Record<string, unknown>> = {
  expired: { exp: now - 10 }, missingExpiration: { exp: undefined }, stringExpiration: { exp: "later" },
  wrongIssuer: { iss: "other" }, missingIssuer: { iss: undefined },
  wrongAudience: { aud: "other" }, missingAudience: { aud: undefined }, multipleAudiences: { aud: [project, "other"] },
  missingUid: { sub: undefined }, emptyUid: { sub: "" }, blankUid: { sub: " " },
  numericUid: { sub: 42 }, longUid: { sub: "x".repeat(129) }, nullByte: { sub: "a\0b" },
  missingIssuedAt: { iat: undefined }, futureIssuedAt: { iat: now + 600 },
  missingAuthTime: { auth_time: undefined }, futureAuthTime: { auth_time: now + 600 },
  invalidAuthTime: { auth_time: "today" }
};
for (const [label, claims] of Object.entries(invalid)) {
  test(`401 for ${label}`, async () => failure(await run(await bearer(claims)), 401, "UNAUTHORIZED"));
}

for (const claim of ["iat", "auth_time"]) {
  for (const offset of [0, 1, 2, 30, 31]) {
    test(`${claim} at +${offset}s: ${offset <= 30 ? "accepted" : "401"}`, async t => {
      t.mock.method(Date, "now", () => now * 1000);
      const result = await run(await bearer({ [claim]: now + offset }));
      if (offset > 30) {
        failure(result, 401, "UNAUTHORIZED");
      } else {
        assert.equal(result.err, undefined);
        assert.deepEqual(result.queries, [row.uid]);
        assert.equal(result.user?.uid, row.uid);
      }
    });
  }
}

test("clock skew does not extend expiration", async () => {
  failure(await run(await bearer({ exp: now - 1 })), 401, "UNAUTHORIZED");
});

test("401 for incorrect signature", async () => {
  const other = await generateKeyPair("RS256");
  failure(await run(await bearer({}, "local", "RS256", other.privateKey)), 401, "UNAUTHORIZED");
});

test("401 for RS512 signed by the same key", async () => {
  failure(await run(await bearer({}, "local", "RS512")), 401, "UNAUTHORIZED");
});

for (const kid of ["", "unknown"]) {
  test(`401 for empty or unknown kid '${kid}'`, async () => {
    failure(await run(await bearer({}, kid)), 401, "UNAUTHORIZED");
  });
}

test("403 for unknown user", async () => {
  failure(await run(await bearer(), async () => undefined), 403, "FORBIDDEN");
});

test("403 for inactive user", async () => {
  failure(await run(await bearer(), async () => ({ ...row, is_active: false })), 403, "FORBIDDEN");
});

test("uses only the active database identity despite conflicting token claims", async () => {
  const result = await run(await bearer());
  assert.equal(result.err, undefined);
  assert.deepEqual(result.queries, ["rep"]);
  assert.deepEqual(result.user, {
    uid: "rep", email: row.email, fullName: "Test Rep", role: "associate", assignedProducts: ["campus"]
  });
});

test("database failure gives a sanitized 500 with the existing error envelope", async () => {
  const result = await run(await bearer(), async () => { throw new Error("private database details"); });
  failure(result, 500, "INTERNAL_ERROR");
  let body: unknown;
  const res = {
    locals: { requestId: "request" },
    status(value: number) { assert.equal(value, 500); return this; },
    json(value: unknown) { body = value; }
  } as Response;
  errorHandler(result.err, {} as Request, res, () => {});
  assert.deepEqual(body, {
    ok: false, error: { code: "INTERNAL_ERROR", message: "An unexpected internal error occurred.", requestId: "request" }
  });
});

test("503 on JWKS outage without database access", async () => {
  failure(await run(await bearer(), undefined, async () => { throw new Error("network"); }),
    503, "SERVICE_UNAVAILABLE");
});

test("500 on unavailable configuration", async () => {
  const result = await run(await bearer(), undefined, keys, () => { throw new Error("configuration"); });
  assert.deepEqual(result.queries, []);
  assert.equal(result.user, undefined);
  assert.ok(result.err instanceof AppError);
  assert.equal(result.err.status, 500);
});

test("CRM identity must match the verified subject and have a recognized role", async () => {
  const header = await bearer();
  failure(await run(header, async () => ({ ...row, uid: "someone-else" })), 403, "FORBIDDEN");
  failure(await run(header, async () => ({ ...row, role: JSON.parse('"unknown"') })), 403, "FORBIDDEN");
});

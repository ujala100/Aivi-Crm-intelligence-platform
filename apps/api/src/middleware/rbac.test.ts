import assert from "node:assert/strict";
import { test } from "node:test";
import type { Request, Response } from "express";
import { STAGE_CODES, USER_ROLES, type UserRole } from "@aivi/shared";
import { generateKeyPair, SignJWT } from "jose";
import { createFirebaseAuth, type AuthenticatedUser } from "./authJwt.js";
import { AppError } from "../utils/errors.js";
import { evaluateStageTransition, type LockedAccountSnapshot } from "../services/stageBlueprint.js";
import {
  canAttemptTransition, canChangeUserRole, canEditLead, canLogCall, canManageUser,
  canAccessWorkspace, canClaimOpenPoolLead, canPerformAdminAction,
  canViewAttendance, canViewLead, isAdministrator, requireRoles
} from "./rbac.js";

const rep: AuthenticatedUser = {
  uid: "rep", role: "associate", email: "rep@example.invalid",
  fullName: "Test Rep", assignedProducts: ["campus"]
};
const pool = { workspace: "campus", stage: 1, assigned_rep_uid: null, archived_at: null };
const adminRoles: UserRole[] = ["admin", "super_admin"];

function guard(user: AuthenticatedUser | undefined, ...allowed: UserRole[]) {
  const req = {
    body: { role: "super_admin", assignedProducts: ["hmw"] },
    query: { simulateRole: "admin" }, headers: { "x-role": "admin" }
  } as unknown as Request;
  const res = { locals: { user, simulatedRole: "super_admin" } } as unknown as Response;
  const calls: unknown[] = [];
  requireRoles(...allowed)(req, res, err => calls.push(err));
  assert.equal(calls.length, 1);
  const err = calls[0];
  if (err === undefined) return;
  assert.ok(err instanceof AppError);
  assert.equal(err.code, err.status === 401 ? "UNAUTHORIZED" : "FORBIDDEN");
  return err.status;
}

test("missing session returns 401 and denies every helper", () => {
  assert.equal(guard(undefined, ...adminRoles), 401);
  assert.equal(canAccessWorkspace(undefined, "campus"), false);
  assert.equal(canViewLead(undefined, pool), false);
  assert.equal(canClaimOpenPoolLead(undefined, pool), false);
  assert.equal(canViewAttendance(undefined, "rep"), false);
  assert.equal(canPerformAdminAction(undefined, "role_simulator"), false);
});

test("unsupported roles fail closed even in a malformed allowlist", () => {
  for (const role of ["owner", "ADMIN", "", null, undefined] as unknown as UserRole[]) {
    const actor = { ...rep, role };
    assert.equal(guard(actor, role), 403);
    assert.equal(canViewLead(actor, pool), false);
    assert.equal(canAccessWorkspace(actor, "campus"), false);
    assert.equal(canViewAttendance(actor, rep.uid), false);
    assert.equal(isAdministrator(actor), false);
  }
});

test("empty role list and invalid identity deny access", () => {
  assert.equal(guard(rep), 403);
  assert.equal(guard({ ...rep, uid: " ", role: "admin" }, ...adminRoles), 403);
  assert.equal(canAccessWorkspace({ ...rep, assignedProducts: null! }, "campus"), false);
});

test("body, header and simulator roles cannot elevate an associate", () => {
  assert.equal(guard(rep, ...adminRoles), 403);
  assert.equal(guard(rep, "associate"), undefined);
  assert.equal(canAccessWorkspace(rep, "hmw"), false);
});

for (const role of USER_ROLES) {
  const admin = role !== "associate";
  const actor = { ...rep, role, assignedProducts: role === "super_admin" ? [] : ["campus"] };

  test(`${role}: requireRoles honors exact allowlist`, () => {
    assert.equal(guard(actor, role), undefined);
    assert.equal(guard(actor, ...adminRoles), admin ? undefined : 403);
    assert.equal(guard(actor, "super_admin"), role === "super_admin" ? undefined : 403);
  });

  test(`${role}: workspace and cross-workspace visibility`, () => {
    assert.equal(canAccessWorkspace(actor, "campus"), true);
    assert.equal(canAccessWorkspace(actor, "hmw"), role === "super_admin");
    assert.equal(canAccessWorkspace(actor, "unknown"), false);
    assert.equal(canViewLead(actor, { ...pool, workspace: "hmw" }), role === "super_admin");
    assert.equal(canViewLead(actor, { ...pool, workspace: "hmw", assigned_rep_uid: rep.uid }), role === "super_admin");
    assert.equal(canClaimOpenPoolLead(actor, { ...pool, workspace: "hmw" }), role === "super_admin");
  });

  test(`${role}: own, other and unassigned leads at every stage`, () => {
    for (const stage of STAGE_CODES) {
      const lead = { ...pool, stage };
      assert.equal(canViewLead(actor, lead), admin || stage === 1);
      assert.equal(canViewLead(actor, { ...lead, assigned_rep_uid: rep.uid }), true);
      assert.equal(canViewLead(actor, { ...lead, assigned_rep_uid: "other" }), admin);
      assert.equal(canClaimOpenPoolLead(actor, lead), stage === 1);
      assert.equal(canClaimOpenPoolLead(actor, { ...lead, assigned_rep_uid: "other" }), false);
      assert.equal(canClaimOpenPoolLead(actor, { ...lead, assigned_rep_uid: rep.uid }), false);
    }
  });

  test(`${role}: archived and incomplete records never qualify`, () => {
    for (const lead of [
      { ...pool, archived_at: new Date() }, { ...pool, stage: 11 },
      { ...pool, assigned_rep_uid: "" }, { ...pool, archived_at: undefined! }
    ]) {
      assert.equal(canViewLead(actor, lead), false);
      assert.equal(canClaimOpenPoolLead(actor, lead), false);
    }
  });

  test(`${role}: attendance, administrative actions and simulator`, () => {
    assert.equal(canViewAttendance(actor, rep.uid), true);
    assert.equal(canViewAttendance(actor, "other"), admin);
    for (const action of ["archive", "bulk_assign", "reclaim", "import", "export",
      "attendance_report", "webhook_logs", "dialer_settings", "health_integrity", "role_simulator"] as const) {
      assert.equal(canPerformAdminAction(actor, action), admin);
    }
    assert.equal(canPerformAdminAction(actor, "unknown" as never), false);
  });
}

test("an associate loses visibility when another rep claims an open lead", () => {
  assert.equal(canClaimOpenPoolLead(rep, pool), true);
  const claimed = { ...pool, stage: 2, assigned_rep_uid: "other" };
  assert.equal(canViewLead(rep, claimed), false);
  assert.equal(canClaimOpenPoolLead(rep, claimed), false);
});

test("Phase 2 middleware passes only database-backed privileges to RBAC", async () => {
  const { publicKey, privateKey } = await generateKeyPair("RS256");
  const now = Math.floor(Date.now() / 1000);
  const token = await new SignJWT({
    sub: rep.uid, iss: "https://securetoken.google.com/unit-test", aud: "unit-test",
    iat: now, auth_time: now, exp: now + 600, role: "super_admin", assignedProducts: ["hmw"]
  }).setProtectedHeader({ alg: "RS256", kid: "local" }).sign(privateKey);
  const auth = createFirebaseAuth(() => "unit-test", async () => publicKey, async uid => ({
    uid, email: rep.email, role: rep.role, full_name: rep.fullName,
    assigned_products: rep.assignedProducts, is_active: true
  }));
  const res = { locals: {} } as Response;
  const calls: unknown[] = [];
  await auth({ header: (name: string) => name === "authorization" ? `Bearer ${token}` : undefined } as Request, res, err => calls.push(err));
  assert.deepEqual(calls, [undefined]);
  assert.deepEqual(res.locals.user, rep);
  assert.equal(guard(res.locals.user, ...adminRoles), 403);
  assert.equal(canAccessWorkspace(res.locals.user, "hmw"), false);
});

const leadActions = [canEditLead, canLogCall, canAttemptTransition];
const associateRow = { uid: "target", role: "associate", is_active: true } as const;
const adminRow = { ...associateRow, role: "admin" } as const;
const privilegedRow = { ...associateRow, role: "super_admin" } as const;
const admin = { ...rep, role: "admin", assignedProducts: [] } satisfies AuthenticatedUser;
const root = { ...admin, role: "super_admin" } satisfies AuthenticatedUser;
const rename = { action: "update", profile: { full_name: "New Name" } } as const;
const disable = { action: "deactivate" } as const;

for (const role of USER_ROLES) {
  const actor = { ...rep, role, assignedProducts: role === "super_admin" ? [] : ["campus"] };
  const administrator = role !== "associate";

  test(`${role}: edit, log and attempt transitions across stages and workspaces`, () => {
    for (const check of leadActions) {
      for (const stage of STAGE_CODES) {
        for (const workspace of ["campus", "hmw", "unknown"]) {
          const allowed = workspace === "campus" || (workspace === "hmw" && role === "super_admin");
          const lead = Object.freeze({ ...pool, workspace, stage });
          const context = `${check.name} ${workspace} stage ${stage}`;
          assert.equal(check(actor, lead), allowed && (administrator || stage === 1), context);
          assert.equal(check(actor, { ...lead, assigned_rep_uid: actor.uid }), allowed, context);
          assert.equal(check(actor, { ...lead, assigned_rep_uid: "other" }), allowed && administrator, context);
        }
      }
    }
  });

  test(`${role}: malformed or archived leads deny every lead operation`, () => {
    for (const check of [...leadActions, canViewLead, canClaimOpenPoolLead]) {
      for (const lead of [null, {}, { ...pool, archived_at: new Date() }, { ...pool, archived_at: undefined },
        ...[-1, 11, 1.5, NaN, "1"].map(stage => ({ ...pool, stage })),
        ...[undefined, 0, "", "   ", " rep", "x\0", "x".repeat(129)].map(assigned_rep_uid =>
          ({ ...pool, assigned_rep_uid }))]) {
        assert.equal(check(actor, lead as never), false, check.name);
      }
    }
  });

  test(`${role}: target-aware create, profile update and deactivation`, () => {
    for (const row of [associateRow, adminRow, privilegedRow]) {
      const allowed = row.role === "associate" ? administrator : row.role === "admin" && role === "super_admin";
      const create = { action: "create", uid: row.uid, role: row.role } as const;
      assert.equal(canManageUser(actor, null, create as never), allowed);
      assert.equal(canManageUser(actor, row, create as never), false);
      for (const op of [rename, disable]) {
        assert.equal(canManageUser(actor, row, op), allowed);
        assert.equal(canManageUser(actor, null, op), false);
      }
    }
    assert.equal(canPerformAdminAction(actor, "manage_users" as never), false);
  });

  test(`${role}: only super_admin can switch associate and admin roles`, () => {
    for (const row of [associateRow, adminRow, privilegedRow]) {
      for (const next of [...USER_ROLES, "owner", null]) {
        const supported = row === associateRow ? next === "admin" : row === adminRow && next === "associate";
        assert.equal(canChangeUserRole(actor, row, next as UserRole), role === "super_admin" && supported);
      }
    }
  });
}

test("no management action can override the persisted target or smuggle protected fields", () => {
  assert.equal(canManageUser(admin, adminRow, { ...rename, targetRole: "associate" } as never), false);
  for (const key of ["uid", "role", "assigned_products", "assignedProducts", "is_active", "email",
    "dialer_agent_id", "territories", "daily_call_target", "updated_at", "__proto__", "unknown"]) {
    const profile = { ...rename.profile, [key]: "associate" };
    assert.equal(canManageUser(root, associateRow, { action: "update", profile }), false, key);
  }
  for (const profile of [null, {}, [], { full_name: " " }, { full_name: 1 }, { full_name: "x\0" }]) {
    assert.equal(canManageUser(root, associateRow, { action: "update", profile } as never), false);
  }
});

test("self-management, inactive targets, reactivation and extra action fields fail closed", () => {
  const self = { ...adminRow, uid: root.uid };
  assert.equal(canManageUser(root, self, disable), false);
  assert.equal(canChangeUserRole(root, self, "associate"), false);
  assert.equal(canManageUser(root, null, { action: "create", role: "admin", uid: root.uid }), false);
  for (const op of [null, {}, { action: "reactivate" }, { action: "assign_products" },
    { ...disable, role: "associate" }, { action: "delete" }]) {
    assert.equal(canManageUser(root, associateRow, op as never), false);
  }
  for (const extra of [{ assigned_products: ["hmw"] }, { is_active: true }, { role: "unknown" }]) {
    const op = { action: "create", uid: "new", role: "associate", ...extra };
    assert.equal(canManageUser(root, null, op as never), false);
  }
});

test("invalid or inactive persisted targets cannot be renamed, deactivated or promoted", () => {
  for (const row of [null, {}, { ...associateRow, role: "owner" }, { ...associateRow, is_active: false },
    { ...associateRow, is_active: "true" }, { ...associateRow, is_active: undefined },
    ...["", " ", null, 1, "bad\0id", "x".repeat(129)].map(uid => ({ ...associateRow, uid }))]) {
    assert.equal(canManageUser(root, row as never, rename), false);
    assert.equal(canManageUser(root, row as never, disable), false);
    assert.equal(canChangeUserRole(root, row as never, "admin"), false);
  }
});

test("invalid actors cannot access leads, attendance or user management", () => {
  for (const bad of [undefined, null, { ...root, role: "owner" },
    ...["", " ", 1, "bad\0uid", "x".repeat(129), " rep"].map(uid => ({ ...root, uid }))]) {
    const actor = bad as AuthenticatedUser;
    for (const check of leadActions) assert.equal(check(actor, pool), false);
    assert.equal(canManageUser(actor, associateRow, rename), false);
    assert.equal(canChangeUserRole(actor, associateRow, "admin"), false);
    assert.equal(canViewAttendance(actor, "target"), false);
  }
});

const scopeChecks = [canViewLead, ...leadActions, canClaimOpenPoolLead];

test("identity boundaries agree for actors, owners, attendance and CRM creation", () => {
  for (const uid of ["x", "x".repeat(128), "sales.rep-1"]) {
    const actor = { ...rep, uid };
    assert.equal(guard(actor, "associate"), undefined);
    assert.equal(canViewLead(actor, { ...pool, stage: 2, assigned_rep_uid: uid }), true);
    assert.equal(canViewAttendance(actor, uid), true);
    assert.equal(canManageUser(admin, null, { action: "create", uid, role: "associate" }), true);
  }
  for (const uid of [undefined, null, false, {}, ["rep"], 0, "", " \t", "rep ", "x".repeat(129),
    "a\tb", "a\nb", "a\x1fb", "a\x7fb"]) {
    assert.equal(guard({ ...root, uid } as AuthenticatedUser, ...adminRoles), 403);
    assert.equal(canViewAttendance(root, uid as string), false);
    assert.equal(canManageUser(root, null, { action: "create", uid: uid as string, role: "admin" }), false);
  }
});

test("embedded C1 controls must not pass administrator UID validation", () => {
  for (const uid of ["a\u0085b", "a\u009fb"]) {
    assert.equal(isAdministrator({ ...admin, uid }), false, JSON.stringify(uid));
  }
});

test("incomplete actor objects and missing sessions deny all lead and admin operations", () => {
  for (const value of [null, undefined, {}, { uid: "rep" }, { role: "admin" },
    { ...admin, role: ["admin"] }, { ...admin, role: "admin " }]) {
    const actor = value as AuthenticatedUser;
    for (const check of scopeChecks) assert.equal(check(actor, pool), false);
    assert.equal(canPerformAdminAction(actor, "archive"), false);
    assert.equal(canManageUser(actor, null, { action: "create", role: "associate", uid: "new" }), false);
    assert.equal(canChangeUserRole(actor, adminRow, "associate"), false);
  }
});

for (const assignedProducts of [[], ["campus"], ["hmw"], ["campus", "hmw"]]) {
  test("admin workspace and lead access with assignments: " + JSON.stringify(assignedProducts), () => {
    const actor = { ...admin, assignedProducts };
    for (const workspace of ["campus", "hmw"]) {
      const allowed = assignedProducts.includes(workspace);
      assert.equal(canAccessWorkspace(actor, workspace), allowed);
      for (const check of scopeChecks) assert.equal(check(actor, { ...pool, workspace }), allowed, check.name);
    }
  });
}

test("invalid admin assignments deny access even when a valid product matches", () => {
  const sparse = ["campus"];
  sparse.length = 2;
  for (const products of [null, undefined, "campus", {}, sparse, ["campus", null], ["unknown", "hmw"]]) {
    const actor = { ...admin, assignedProducts: products as string[] };
    for (const workspace of ["campus", "hmw"]) {
      assert.equal(canAccessWorkspace(actor, workspace), false);
      for (const check of scopeChecks) assert.equal(check(actor, { ...pool, workspace }), false, check.name);
    }
  }
});

test("workspace authorization requires a valid UID for every role", () => {
  for (const role of USER_ROLES) {
    for (const uid of ["", " rep", "x".repeat(129)]) {
      assert.equal(canAccessWorkspace({ ...rep, role, uid }, "campus"), false);
    }
  }
});

test("unassigned admins retain classification, attendance and user management privileges", () => {
  assert.equal(isAdministrator(admin), true);
  assert.equal(isAdministrator(root), true);
  assert.equal(isAdministrator(rep), false);
  assert.equal(canViewAttendance(admin, associateRow.uid), true);
  assert.equal(canManageUser(admin, associateRow, rename), true);
  assert.equal(canChangeUserRole(admin, associateRow, "admin"), false);
  assert.equal(canPerformAdminAction(admin, "export"), true);
});

test("missing, non-array and unusable product assignments grant no associate workspace", () => {
  for (const products of [undefined, null, [], "campus", { campus: true }, [null], ["Campus"], [["campus"]]]) {
    const actor = { ...rep, assignedProducts: products as string[] };
    assert.equal(canAccessWorkspace(actor, "campus"), false);
    for (const check of scopeChecks) assert.equal(check(actor, pool), false);
  }
});

test("a malformed product entry must invalidate an otherwise matching associate assignment", () => {
  const actor = { ...rep, assignedProducts: ["campus", null] as unknown as string[] };
  assert.equal(canAccessWorkspace(actor, "campus"), false);
});

test("mixed or sparse assignments deny associate workspace and lead access even after a match", () => {
  const sparse = ["campus"];
  sparse.length = 2;
  for (const products of [sparse, ["campus", undefined], ["campus", null], ["campus", "unknown"],
    ["HMW", "campus"], ["campus", " hmw"], ["campus", 1]]) {
    const actor = { ...rep, assignedProducts: products as string[] };
    assert.equal(canAccessWorkspace(actor, "campus"), false);
    for (const check of scopeChecks) assert.equal(check(actor, pool), false, check.name);
  }
});

test("valid multi-product assignments work and only super admins bypass only the assignment check", () => {
  for (const actor of [{ ...rep, assignedProducts: ["campus", "hmw"] },
    { ...admin, assignedProducts: ["campus", "hmw"] }, { ...root, assignedProducts: null! }]) {
    assert.equal(canAccessWorkspace(actor, "campus"), true);
    assert.equal(canAccessWorkspace(actor, "hmw"), true);
    assert.equal(canAccessWorkspace(actor, "unknown"), false);
  }
});

for (const actor of [rep, { ...admin, assignedProducts: ["campus"] }, root]) {
  test(`${actor.role}: all lead operations reject invalid workspace and incomplete snapshots`, () => {
    const { assigned_rep_uid, ...missingOwner } = pool;
    const { archived_at, ...missingArchive } = pool;
    for (const workspace of [null, undefined, 1, ["campus"], {}, "campus ", "HMW", "__proto__"]) {
      assert.equal(canAccessWorkspace(actor, workspace as string), false);
      for (const check of scopeChecks) assert.equal(check(actor, { ...pool, workspace } as never), false);
    }
    for (const lead of [missingOwner, missingArchive,
      ...[false, 0, "", {}, "invalid"].map(archived_at => ({ ...pool, archived_at })),
      ...[null, false, Infinity, -Infinity, -1, 1.5, NaN, 11].map(stage => ({ ...pool, stage })),
      ...[[], {}, false, "other\nrep"].map(assigned_rep_uid => ({ ...pool, assigned_rep_uid }))]) {
      for (const check of scopeChecks) assert.equal(check(actor, lead as never), false, check.name);
    }
  });

  test(`${actor.role}: claim is narrower than visibility and pre-claim operations preserve the row`, () => {
    for (const workspace of ["campus", "hmw"]) {
      const permitted = actor.role === "super_admin" || workspace === "campus";
      for (const [stage, owner, visible, claim] of [
        [1, null, true, true], [1, actor.uid, true, false], [2, actor.uid, true, false],
        [1, "other", actor.role !== "associate", false], [0, null, actor.role !== "associate", false],
        [10, null, actor.role !== "associate", false]
      ] as const) {
        const lead = Object.freeze({ ...pool, workspace, stage, assigned_rep_uid: owner });
        for (const check of [canViewLead, ...leadActions]) {
          assert.equal(check(actor, lead), permitted && visible, check.name);
        }
        assert.equal(canClaimOpenPoolLead(actor, lead), permitted && claim);
        assert.equal(lead.assigned_rep_uid, owner);
      }
    }
  });
}

test("preliminary transition eligibility still requires the blueprint's version, contact and stage gates", () => {
  const account: LockedAccountSnapshot = {
    account_id: 1, workspace: "campus", stage: 1, assigned_rep_uid: null, version: 3,
    phone_normalized: null, linkedin_url: null, demo_scheduled_at: null, mou_sent_at: null,
    mou_signed_at: null, pilot_started_at: null, closed_won_at: null
  };
  assert.equal(canAttemptTransition(rep, { ...account, archived_at: null }), true);
  for (const [version, to_stage, status] of [[2, 2, 409], [3, 2, 422], [3, 10, 403]] as const) {
    assert.throws(() => evaluateStageTransition(account, rep, { version, to_stage }),
      (err: unknown) => err instanceof AppError && err.status === status);
  }
});

test("target identity and literal active flag are mandatory for every existing-user action", () => {
  for (const row of [undefined, { uid: "target", role: "associate" }, { uid: "target", is_active: true },
    { role: "associate", is_active: true }, ...[null, 0, 1, {}, [], "false"].map(is_active =>
      ({ ...associateRow, is_active }))]) {
    for (const op of [rename, disable]) assert.equal(canManageUser(root, row as never, op), false);
    assert.equal(canChangeUserRole(root, row as never, "admin"), false);
  }
});

test("profile and operation allowlists reject unexpected own keys and custom prototypes", () => {
  const hidden = Object.defineProperty({ ...rename.profile }, "role", { value: "admin" });
  const inherited = Object.assign(Object.create({ uid: "other" }), rename.profile);
  for (const profile of [hidden, inherited, { ...rename.profile, [Symbol("role")]: "admin" },
    { full_name: "A\0B" }, { full_name: ["Name"] }, { full_name: "\t\n" }]) {
    assert.equal(canManageUser(admin, associateRow, { action: "update", profile }), false);
  }
  for (const field of ["uid", "role", "assigned_products", "is_active", "target", "unexpected"]) {
    assert.equal(canManageUser(admin, associateRow, { ...rename, [field]: true }), false);
  }
});

test("generic administrative permissions cannot substitute for target-aware user operations", () => {
  for (const actor of [rep, admin, root]) {
    for (const action of [null, undefined, {}, "constructor", "archive ", "update", "create", "deactivate",
      "reactivate", "change_role", "assign_products"]) {
      assert.equal(canPerformAdminAction(actor, action as never), false);
    }
    for (const role of ["admin", "super_admin"] as const) {
      const self = { ...associateRow, uid: actor.uid, role };
      assert.equal(canManageUser(actor, self, disable), false);
      assert.equal(canChangeUserRole(actor, self, "associate"), false);
    }
  }
});

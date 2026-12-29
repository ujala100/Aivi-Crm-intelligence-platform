import type { NextFunction, Request, Response } from "express";
import { isStageCode, USER_ROLES, WORKSPACES, type UserRole } from "@aivi/shared";
import type { AuthenticatedUser } from "./authJwt.js";
import { AppError } from "../utils/errors.js";

// Only pass the identity populated by requireFirebaseAuth, never a simulated view.
type Actor = AuthenticatedUser | null | undefined;

function validUid(uid: unknown): uid is string {
  return typeof uid === "string" && uid.length > 0 && uid.length <= 128 &&
    uid === uid.trim() && !/[\x00-\x1f\x7f-\x9f]/.test(uid);
}

function hasIdentity(actor: Actor): actor is AuthenticatedUser {
  return !!actor && validUid(actor.uid) && USER_ROLES.includes(actor.role);
}

// Administrator privileges and workspace assignments are independent.
const adminRoles: readonly UserRole[] = ["admin", "super_admin"];

export function isAdministrator(actor: Actor): boolean {
  return hasIdentity(actor) && adminRoles.includes(actor.role);
}

export function canAccessWorkspace(actor: Actor, workspace: string): boolean {
  if (!hasIdentity(actor) || !WORKSPACES.some(value => value === workspace)) return false;
  if (actor.role === "super_admin") return true;
  if (actor.role !== "admin" && actor.role !== "associate") return false;
  const products = actor.assignedProducts;
  if (!Array.isArray(products)) return false;

  // Validate every slot, including holes, before granting a matching assignment.
  let assigned = false;
  for (let i = 0; i < products.length; i++) {
    if (!Object.hasOwn(products, i)) return false;
    const product = products[i];
    if (!WORKSPACES.some(value => value === product)) return false;
    if (product === workspace) assigned = true;
  }
  return assigned;
}

// Use persisted values. For claims, recheck the locked row inside the transaction.
interface LeadScope {
  workspace: string;
  stage: number;
  assigned_rep_uid: string | null;
  archived_at: Date | string | null;
}

export function canViewLead(actor: Actor, lead: LeadScope): boolean {
  if (!actor || !lead || lead.archived_at !== null || !isStageCode(lead.stage) ||
      !canAccessWorkspace(actor, lead.workspace)) return false;
  const owner = lead.assigned_rep_uid;
  if (owner !== null && !validUid(owner)) return false;
  return isAdministrator(actor) || owner === actor.uid || (lead.stage === 1 && owner === null);
}

// Record scope only. Keep the editable column allowlist and never transfer ownership here.
export function canEditLead(actor: Actor, lead: LeadScope): boolean {
  return canViewLead(actor, lead);
}

export function canLogCall(actor: Actor, lead: LeadScope): boolean {
  return canViewLead(actor, lead);
}

// Recheck on the locked row. The blueprint still controls version, contact gates and atomic claims.
export function canAttemptTransition(actor: Actor, lead: LeadScope): boolean {
  return canViewLead(actor, lead);
}

// Visibility alone never grants ownership or permission to transition a lead.
export function canClaimOpenPoolLead(actor: Actor, lead: LeadScope): boolean {
  return canViewLead(actor, lead) && lead.stage === 1 && lead.assigned_rep_uid === null;
}

export function canViewAttendance(actor: Actor, repUid: string): boolean {
  return hasIdentity(actor) && validUid(repUid) &&
    (isAdministrator(actor) || actor.uid === repUid);
}

// Only a server-loaded crm_users row may supply an existing target. Never spread a request into it.
type UserTarget = Readonly<{ uid: string; role: UserRole; is_active: boolean }>;
type ManagedRole = "associate" | "admin";
type UserOperation =
  | { action: "create"; uid: string; role: ManagedRole }
  | { action: "update"; profile: { full_name: string } }
  | { action: "deactivate" };

function exactFields(value: unknown, ...fields: string[]): boolean {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return (proto === Object.prototype || proto === null) &&
    Reflect.ownKeys(value).length === fields.length && fields.every(key => Object.hasOwn(value, key));
}

function mayManageRole(actor: AuthenticatedUser, role: UserRole): boolean {
  return role === "associate" || (role === "admin" && actor.role === "super_admin");
}

// Conservative safeguards pending hierarchy and field decisions: active non-self targets only,
// no super_admin targets, reactivation, product changes or integration fields.
function eligibleTarget(actor: AuthenticatedUser, target: UserTarget | null): target is UserTarget {
  return !!target && validUid(target.uid) && target.uid !== actor.uid &&
    target.is_active === true && mayManageRole(actor, target.role);
}

export function canManageUser(actor: Actor, target: UserTarget | null, op: UserOperation): boolean {
  if (!hasIdentity(actor) || !isAdministrator(actor) || !op) return false;
  if (op.action === "create") {
    // New CRM identity only. The persistence layer must use insert, never an upsert.
    return target === null && exactFields(op, "action", "uid", "role") &&
      validUid(op.uid) && op.uid !== actor.uid && mayManageRole(actor, op.role);
  }
  if (!eligibleTarget(actor, target)) return false;
  if (op.action === "deactivate") return exactFields(op, "action");
  return op.action === "update" && exactFields(op, "action", "profile") &&
    exactFields(op.profile, "full_name") && typeof op.profile.full_name === "string" &&
    !!op.profile.full_name.trim() && !op.profile.full_name.includes("\0");
}

export function canChangeUserRole(actor: Actor, target: UserTarget | null, nextRole: UserRole): boolean {
  return hasIdentity(actor) && actor.role === "super_admin" && eligibleTarget(actor, target) &&
    ((target.role === "associate" && nextRole === "admin") ||
     (target.role === "admin" && nextRole === "associate"));
}

// No generic admin grant for user management or role changes.
const adminActions = [
  "archive", "bulk_assign", "reclaim", "import", "export", "attendance_report",
  "webhook_logs", "dialer_settings", "health_integrity", "role_simulator"
] as const;

export function canPerformAdminAction(actor: Actor, action: typeof adminActions[number]): boolean {
  return isAdministrator(actor) && adminActions.includes(action);
}

export function requireRoles(...allowed: UserRole[]) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const user = res.locals.user;
    if (!user) {
      next(new AppError(401, "UNAUTHORIZED", "Authentication required."));
      return;
    }
    if (!hasIdentity(user) || !allowed.includes(user.role)) {
      next(new AppError(403, "FORBIDDEN", "Insufficient role permissions for this action."));
      return;
    }
    next();
  };
}

import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { WORKSPACES, USER_ROLES, workspaceSchema, type UserRole } from "@aivi/shared";
import { getPool, withTransaction } from "../db/pool.js";
import { requireFirebaseAuth, type AuthenticatedUser } from "../middleware/authJwt.js";
import { canAccessWorkspace, canChangeUserRole, canManageUser, requireRoles } from "../middleware/rbac.js";
import { sensitiveActionLimiter } from "../middleware/rateLimit.js";
import { getDateIst } from "../utils/istDate.js";
import { AppError, sendSuccess } from "../utils/errors.js";

export const usersRouter = Router();
usersRouter.use(requireFirebaseAuth);
usersRouter.use((_req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  next();
});

export const currentProfile: RequestHandler = async (_req, res, next) => {
  try {
    res.setHeader("Cache-Control", "no-store");
    const user = res.locals.user!;
    const date = getDateIst();
    const { rows } = await getPool().query(
      `SELECT date_ist::text, sign_in_at, sign_out_at, last_seen_at, total_shift_minutes, status
       FROM crm_attendance WHERE uid = $1 AND date_ist = $2::date`, [user.uid, date]
    );
    sendSuccess(res, { user, date_ist: date, attendance: rows[0] ?? null });
  } catch (err) { next(err); }
};
usersRouter.get("/me", currentProfile);

const uid = z.string().min(1).max(128).refine(s => s.trim() === s && !/[\x00-\x1f\x7f-\x9f]/.test(s));
const name = z.string().trim().min(1).max(160).refine(s => !s.includes("\0"));
const role = z.enum(["associate", "admin"]);
const products = z.array(workspaceSchema).min(1).max(WORKSPACES.length)
  .refine(values => new Set(values).size === values.length);
const create = z.strictObject({ uid, full_name: name, email: z.string().trim().email().max(254),
  role, assigned_products: products, dialer_agent_id: name.nullable().optional() });
const patch = z.union([
  z.strictObject({ full_name: name }), z.strictObject({ role }), z.strictObject({ is_active: z.boolean() }),
  z.strictObject({ assigned_products: products })
]);
const roster = z.strictObject({ workspace: workspaceSchema.optional() });
type Row = { uid: string; full_name: string; role: UserRole; assigned_products: string[]; is_active: boolean };
function denied(): never { throw new AppError(403, "FORBIDDEN", "Access denied."); }

usersRouter.get("/", async (req, res, next) => {
  try {
    const actor = res.locals.user!;
    const { workspace } = roster.parse(req.query);
    const scope = WORKSPACES.filter(w => (!workspace || workspace === w) && canAccessWorkspace(actor, w));
    if (!scope.length) denied();
    const result = await getPool().query<Row>(
      `SELECT uid, full_name, role, assigned_products, is_active FROM crm_users
       WHERE is_active AND (role = 'super_admin' OR assigned_products && $1::text[])
       ORDER BY full_name, uid`, [scope]
    );
    const users = result.rows.flatMap(row => {
      if (row.is_active !== true || !uid.safeParse(row.uid).success || !USER_ROLES.includes(row.role) ||
          !name.safeParse(row.full_name).success) return [];
      const shared = row.role === "super_admin" ? scope :
        products.safeParse(row.assigned_products).success ? scope.filter(w => row.assigned_products.includes(w)) : [];
      return shared.length ? [{ uid: row.uid, fullName: row.full_name, role: row.role, assignedProducts: shared }] : [];
    });
    sendSuccess(res, { users });
  } catch (err) { next(err); }
});

type Change = z.infer<typeof create> | z.infer<typeof patch>;
function isCreation(input: Change): input is z.infer<typeof create> { return "uid" in input; }
function authorize(actor: AuthenticatedUser, input: Change, target?: Row) {
  if (isCreation(input)) {
    if (input.uid === actor.uid || !canManageUser(actor, null, { action: "create", uid: input.uid, role: input.role }) ||
        !input.assigned_products.every(w => canAccessWorkspace(actor, w))) denied();
    return;
  }
  if (!target || (target.role !== "associate" && target.role !== "admin")) denied();
  if ("assigned_products" in input || ("is_active" in input && input.is_active)) {
    if (actor.role !== "super_admin") denied();
    if ("is_active" in input && (target.is_active !== false || !products.safeParse(target.assigned_products).success)) denied();
    return;
  }
  if (!products.safeParse(target.assigned_products).success ||
      !target.assigned_products.every(w => canAccessWorkspace(actor, w))) denied();
  const ok = "role" in input ? canChangeUserRole(actor, target, input.role) :
    "full_name" in input ? canManageUser(actor, target, { action: "update", profile: input }) :
      canManageUser(actor, target, { action: "deactivate" });
  if (!ok) denied();
}

// CRM mappings only. No Firebase account creation, password operations or upserts.
const manage: RequestHandler = async (req, res, next) => {
  try {
    const session = res.locals.user!;
    const input: Change = req.method === "POST" ? create.parse(req.body) : patch.parse(req.body);
    const id = isCreation(input) ? input.uid : uid.parse(req.params.uid);
    if (id === session.uid) denied();
    if (isCreation(input)) authorize(session, input);
    else if (session.role !== "super_admin" &&
      ("role" in input || "assigned_products" in input || ("is_active" in input && input.is_active))) denied();
    const result = await withTransaction(async client => {
      // Read-only deployments must never fall back to a privileged connection.
      const fields = "uid, email, full_name, role, assigned_products, is_active, dialer_agent_id";
      const locked = await client.query<Row>(
        `SELECT ${fields} FROM crm_users
         WHERE uid = ANY($1::text[]) ORDER BY uid FOR UPDATE`, [[session.uid, id]]
      );
      const current = locked.rows.find(r => r.uid === session.uid);
      if (!current || current.is_active !== true || current.role !== session.role) denied();
      const actor = { ...session, assignedProducts: current.assigned_products };
      const target = locked.rows.find(r => r.uid === id);
      authorize(actor, input, target);
      let action: string;
      let saved;
      if (isCreation(input)) {
        saved = await client.query(
          `INSERT INTO crm_users (uid, email, full_name, role, assigned_products, dialer_agent_id)
           VALUES ($1,$2,$3,$4,$5::text[],$6) RETURNING ${fields}`,
          [id, input.email, input.full_name, input.role, input.assigned_products, input.dialer_agent_id ?? null]
        );
        action = "user.created";
      } else {
        // Only literal field names can reach the SQL identifier.
        const [field, value, event] = "role" in input ? ["role", input.role, "user.role_changed"] as const :
          "assigned_products" in input ? ["assigned_products", input.assigned_products, "user.workspaces_changed"] as const :
          "full_name" in input ? ["full_name", input.full_name, "user.updated"] as const :
          ["is_active", input.is_active, input.is_active ? "user.reactivated" : "user.deactivated"] as const;
        saved = await client.query(
          `UPDATE crm_users SET ${field} = $2 WHERE uid = $1 RETURNING ${fields}`, [id, value]
        );
        action = event;
      }
      if (saved.rowCount !== 1 || saved.rows[0]?.uid !== id) denied();
      const audit = await client.query(
        `INSERT INTO crm_activity_logs (account_id, actor_uid, action_type, prev_state, new_state, metadata)
         VALUES (NULL,$1,$2,$3::jsonb,$4::jsonb,$5::jsonb)`,
        [actor.uid, action, target ? JSON.stringify(target) : null,
          JSON.stringify(saved.rows[0]), JSON.stringify({ target_uid: id })]
      );
      if (audit.rowCount !== 1) throw new Error("Missing audit");
      return { uid: id };
    });
    sendSuccess(res, result, req.method === "POST" ? 201 : 200);
  } catch (err) {
    if (err instanceof AppError || err instanceof z.ZodError) return next(err);
    if (err && typeof err === "object" && "code" in err && err.code === "23505") return next(new AppError(409, "BAD_REQUEST", "User conflict."));
    next(new AppError(503, "SERVICE_UNAVAILABLE", "User management unavailable."));
  }
};
const admins = requireRoles("admin", "super_admin");
usersRouter.post("/", admins, sensitiveActionLimiter, manage);
usersRouter.patch("/:uid", admins, sensitiveActionLimiter, manage);

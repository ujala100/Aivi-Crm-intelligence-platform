import { Router, type RequestHandler } from "express";
import { z } from "zod";
import { WORKSPACES, USER_ROLES, workspaceSchema, type UserRole } from "@aivi/shared";
import { getPool } from "../db/pool.js";
import { requireFirebaseAuth } from "../middleware/authJwt.js";
import { canAccessWorkspace } from "../middleware/rbac.js";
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
const products = z.array(workspaceSchema).min(1).max(WORKSPACES.length)
  .refine(values => new Set(values).size === values.length);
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

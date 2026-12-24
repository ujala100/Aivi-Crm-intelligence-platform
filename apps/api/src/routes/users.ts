import { Router } from "express";
import { requireFirebaseAuth } from "../middleware/authJwt.js";
import { AppError, sendSuccess } from "../utils/errors.js";

/**
 * Owner: Kiran (Auth, Security & QA Automation Lead)
 * Planned endpoints (see docs/04_AIVI_CRM_FRD.md §2):
 * - GET   /api/crm/me
 * - GET   /api/crm/users
 * - POST  /api/crm/users         (Admin)
 * - PATCH /api/crm/users/:uid    (Admin)
 */
export const usersRouter = Router();
usersRouter.use(requireFirebaseAuth);

usersRouter.get("/me", (_req, res) => {
  sendSuccess(res, { user: res.locals.user });
});

usersRouter.all("*", (_req, _res, next) => {
  next(new AppError(501 as unknown as 400, "SERVICE_UNAVAILABLE", "Users roster routes pending implementation."));
});

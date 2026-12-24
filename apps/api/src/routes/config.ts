import { Router } from "express";
import { requireFirebaseAuth } from "../middleware/authJwt.js";
import { requireRoles } from "../middleware/rbac.js";
import { AppError } from "../utils/errors.js";

/**
 * Owner: Ujala (Dialer Config — AES-256-GCM encrypted secrets, masked GET)
 * Planned endpoints (see docs/04_AIVI_CRM_FRD.md §2):
 * - GET /api/crm/config/dialer   (Admin — NEVER return plaintext secrets)
 * - PUT /api/crm/config/dialer   (Admin — encrypt secret via services/cryptoSecrets.ts)
 */
export const configRouter = Router();
configRouter.use(requireFirebaseAuth, requireRoles("super_admin", "admin"));

configRouter.all("*", (_req, _res, next) => {
  next(new AppError(501 as unknown as 400, "SERVICE_UNAVAILABLE", "Dialer config routes pending implementation."));
});

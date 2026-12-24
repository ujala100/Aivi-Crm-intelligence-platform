import type { NextFunction, Request, Response } from "express";
import type { UserRole } from "@aivi/shared";
import { AppError } from "../utils/errors.js";

export function requireRoles(...allowed: UserRole[]) {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const user = res.locals.user;
    if (!user) {
      next(new AppError(401, "UNAUTHORIZED", "Authentication required."));
      return;
    }
    if (!allowed.includes(user.role)) {
      next(new AppError(403, "FORBIDDEN", "Insufficient role permissions for this action."));
      return;
    }
    next();
  };
}

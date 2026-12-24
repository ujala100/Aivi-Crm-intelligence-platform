import type { NextFunction, Request, Response } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";
import type { UserRole } from "@aivi/shared";
import { getEnv } from "../config/env.js";
import { getPool } from "../db/pool.js";
import { AppError } from "../utils/errors.js";

export interface AuthenticatedUser {
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  assignedProducts: string[];
}

declare global {
  namespace Express {
    interface Locals {
      requestId?: string;
      user?: AuthenticatedUser;
      rawBody?: Buffer;
    }
  }
}

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")
);

/**
 * Verifies Firebase RS256 ID Token via jose JWKS (Auth ONLY — zero Firestore)
 * and confirms the user exists and is active in PostgreSQL crm_users.
 */
export async function requireFirebaseAuth(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const authHeader = req.header("authorization") ?? "";
    const match = /^Bearer\s+(.+)$/i.exec(authHeader);
    const token = match?.[1]?.trim();
    if (!token) {
      throw new AppError(401, "UNAUTHORIZED", "Missing Bearer Firebase ID token.");
    }

    const env = getEnv();
    const { payload } = await jwtVerify(token, FIREBASE_JWKS, {
      issuer: `https://securetoken.google.com/${env.FIREBASE_PROJECT_ID}`,
      audience: env.FIREBASE_PROJECT_ID
    });

    const uid = typeof payload.sub === "string" ? payload.sub : "";
    if (!uid) {
      throw new AppError(401, "UNAUTHORIZED", "Invalid Firebase token subject.");
    }

    const result = await getPool().query<{
      uid: string;
      email: string;
      full_name: string;
      role: UserRole;
      assigned_products: string[];
      is_active: boolean;
    }>(
      `SELECT uid, email, full_name, role, assigned_products, is_active
       FROM crm_users
       WHERE uid = $1`,
      [uid]
    );

    const row = result.rows[0];
    if (!row || !row.is_active) {
      throw new AppError(403, "FORBIDDEN", "Account is missing or inactive in crm_users.");
    }

    res.locals.user = {
      uid: row.uid,
      email: row.email,
      fullName: row.full_name,
      role: row.role,
      assignedProducts: row.assigned_products
    };
    next();
  } catch (err) {
    if (err instanceof AppError) {
      next(err);
      return;
    }
    next(new AppError(401, "UNAUTHORIZED", "Invalid or expired Firebase ID token."));
  }
}

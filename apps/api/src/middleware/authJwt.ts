import type { NextFunction, Request, Response } from "express";
import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from "jose";
import { USER_ROLES, type UserRole } from "@aivi/shared";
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

const MAX_FUTURE_SKEW_SECONDS = 30;

const FIREBASE_JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com")
);

interface UserRow {
  uid: string;
  email: string;
  full_name: string;
  role: UserRole;
  assigned_products: string[];
  is_active: boolean;
}

export async function findUser(uid: string): Promise<UserRow | undefined> {
  const result = await getPool().query<UserRow>(
    `SELECT uid, email, full_name, role, assigned_products, is_active
     FROM crm_users
     WHERE uid = $1`,
    [uid]
  );
  return result.rows[0];
}

function invalidToken() {
  return new AppError(401, "UNAUTHORIZED", "Invalid or expired Firebase ID token.");
}

async function verifyUid(token: string, projectId: string, keys: JWTVerifyGetKey) {
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) throw invalidToken();

  try {
    const { payload } = await jwtVerify(token, async (header, jws) => {
      if (typeof header.kid !== "string" || !header.kid.trim()) throw invalidToken();
      return keys(header, jws);
    }, {
      algorithms: ["RS256"],
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      requiredClaims: ["exp", "iat", "auth_time", "sub"]
    });

    // Keep jose's expiration and not-before checks strict.
    const latestAllowed = Math.floor(Date.now() / 1000) + MAX_FUTURE_SKEW_SECONDS;
    const { sub, aud, iat, auth_time, exp } = payload;
    if (aud !== projectId || !Number.isFinite(exp) ||
        typeof iat !== "number" || iat < 0 || iat > latestAllowed ||
        typeof auth_time !== "number" || auth_time < 0 || auth_time > latestAllowed) {
      throw invalidToken();
    }
    if (typeof sub !== "string" || !sub.trim() || sub.length > 128 || sub.includes("\0")) {
      throw new AppError(401, "UNAUTHORIZED", "Invalid Firebase token subject.");
    }
    return sub;
  } catch (err) {
    if (err instanceof AppError) throw err;
    // Only credential failures are 401s. JWKS transport and service errors must fail closed.
    if (err instanceof errors.JWTInvalid || err instanceof errors.JWTExpired ||
        err instanceof errors.JWTClaimValidationFailed || err instanceof errors.JWSInvalid ||
        err instanceof errors.JWSSignatureVerificationFailed || err instanceof errors.JOSEAlgNotAllowed ||
        err instanceof errors.JOSENotSupported || err instanceof errors.JWKSNoMatchingKey) {
      throw invalidToken();
    }
    throw new AppError(503, "SERVICE_UNAVAILABLE", "Token verification unavailable.");
  }
}

export function createFirebaseAuth(
  projectId: () => string,
  keys: JWTVerifyGetKey,
  lookup: typeof findUser
) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = /^Bearer\s+(.+)$/i.exec(req.header("authorization") ?? "")?.[1]?.trim();
      if (!token) throw new AppError(401, "UNAUTHORIZED", "Missing Bearer Firebase ID token.");

      const uid = await verifyUid(token, projectId(), keys);
      const row = await lookup(uid);
      if (!row || row.uid !== uid || row.is_active !== true || !USER_ROLES.includes(row.role)) {
        throw new AppError(403, "FORBIDDEN", "Account is missing or inactive in crm_users.");
      }
      res.locals.user = {
        uid: row.uid,
        email: row.email,
        fullName: row.full_name,
        role: row.role,
        assignedProducts: row.assigned_products
      };
    } catch (err) {
      next(err instanceof AppError ? err :
        new AppError(500, "INTERNAL_ERROR", "An unexpected internal error occurred."));
      return;
    }
    next();
  };
}

export const requireFirebaseAuth = createFirebaseAuth(
  () => getEnv().FIREBASE_PROJECT_ID,
  FIREBASE_JWKS,
  findUser
);

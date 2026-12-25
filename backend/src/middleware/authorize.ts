import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ERROR_CODES } from '../constants/http';
import {
  isPortalRole,
  type AccessContextResolver,
  type PortalRole,
  type VerifiedAccessContext,
} from '../types/auth';
import {
  AppError,
  ForbiddenError,
  ServiceUnavailableError,
  UnauthorizedError,
} from '../utils/AppError';

export interface AuthorizeMiddlewareDependencies {
  resolveAccessContext?: AccessContextResolver;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function validateAccessContext(
  candidate: unknown,
  authenticatedUserId: string,
): VerifiedAccessContext | null {
  if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
    return null;
  }

  const record = candidate as Partial<VerifiedAccessContext>;

  if (
    !isNonEmptyString(record.userId) ||
    record.userId !== authenticatedUserId ||
    !isNonEmptyString(record.profileId) ||
    typeof record.active !== 'boolean' ||
    !isPortalRole(record.role)
  ) {
    return null;
  }

  return {
    userId: record.userId,
    role: record.role,
    active: record.active,
    profileId: record.profileId,
  };
}

/**
 * Builds role-based authorization middleware using an optional injectable access-context
 * resolver. Requires prior `authenticate` execution (`req.user` and `req.supabase`), rejects
 * missing/invalid access contexts (`403`), inactive accounts (`403 ACCOUNT_INACTIVE`), and
 * disallowed portal roles (`403 INSUFFICIENT_PERMISSIONS`).
 */
export function createRequireRoleMiddleware(
  allowedRoles: readonly PortalRole[],
  dependencies: AuthorizeMiddlewareDependencies = {},
): RequestHandler {
  const normalizedAllowedRoles = allowedRoles.filter(isPortalRole);

  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    if (!req.user || !isNonEmptyString(req.user.id) || !req.supabase) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }

    let rawContext: unknown = req.accessContext;

    if (rawContext === undefined && dependencies.resolveAccessContext) {
      try {
        rawContext = await dependencies.resolveAccessContext({
          req,
          user: req.user,
          supabase: req.supabase,
        });
      } catch (err) {
        if (err instanceof AppError) {
          next(err);
          return;
        }
        next(new ServiceUnavailableError('Authorization service is temporarily unavailable'));
        return;
      }
    }

    const verifiedContext = validateAccessContext(rawContext, req.user.id);
    if (!verifiedContext) {
      req.accessContext = undefined;
      next(new ForbiddenError('Account access context is missing or invalid', ERROR_CODES.FORBIDDEN));
      return;
    }

    req.accessContext = verifiedContext;

    if (!verifiedContext.active) {
      next(
        new ForbiddenError(
          'This account has been deactivated. Please contact an administrator.',
          ERROR_CODES.ACCOUNT_INACTIVE,
        ),
      );
      return;
    }

    if (
      normalizedAllowedRoles.length === 0 ||
      !normalizedAllowedRoles.includes(verifiedContext.role)
    ) {
      next(
        new ForbiddenError(
          'You do not have permission to access this portal resource',
          ERROR_CODES.INSUFFICIENT_PERMISSIONS,
        ),
      );
      return;
    }

    next();
  };
}

/**
 * Creates a reusable `requireRole(...allowedRoles)` guard bound to a shared
 * `AccessContextResolver` (for wiring DB lookups per router once schema is verified).
 */
export function createRoleGuard(dependencies: AuthorizeMiddlewareDependencies = {}) {
  return (...allowedRoles: PortalRole[]): RequestHandler =>
    createRequireRoleMiddleware(allowedRoles, dependencies);
}

/**
 * Default reusable `requireRole(...allowedRoles)` middleware for routes where
 * `req.accessContext` is populated upstream. Rejects unauthenticated (`401`),
 * missing/invalid access context (`403`), inactive (`403 ACCOUNT_INACTIVE`),
 * and unauthorized roles (`403 INSUFFICIENT_PERMISSIONS`).
 */
export function requireRole(...allowedRoles: PortalRole[]): RequestHandler {
  return createRequireRoleMiddleware(allowedRoles);
}

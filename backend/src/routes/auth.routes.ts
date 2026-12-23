import type { SupabaseClient } from '@supabase/supabase-js';
import { Router } from 'express';
import type { RateLimitRequestHandler } from 'express-rate-limit';
import type { EnvConfig } from '../config/env';
import type { EphemeralSupabaseClientFactory } from '../config/supabase';
import { createAuthController } from '../controllers/auth.controller';
import { createAuthenticateMiddleware } from '../middleware/authenticate';
import { validateRequest } from '../middleware/validate';
import {
  forgotPasswordBodySchema,
  loginBodySchema,
  logoutBodySchema,
  registerBodySchema,
  updatePasswordBodySchema,
} from '../schemas/auth.schema';
import { asyncHandler } from '../utils/asyncHandler';

export interface AuthRouterDependencies {
  config: EnvConfig;
  supabaseClient: SupabaseClient | null;
  authClientFactory?: EphemeralSupabaseClientFactory;
  rateLimiters: {
    api: RateLimitRequestHandler;
    auth: RateLimitRequestHandler;
    passwordReset: RateLimitRequestHandler;
  };
}

export function createAuthRouter({
  config,
  supabaseClient,
  authClientFactory,
  rateLimiters,
}: AuthRouterDependencies): Router {
  const router = Router();
  const controller = createAuthController({ config, supabaseClient, authClientFactory });
  const authenticate = createAuthenticateMiddleware({ config, supabaseClient });

  router.post(
    '/register',
    rateLimiters.auth,
    validateRequest({ body: registerBodySchema }),
    asyncHandler(controller.register),
  );
  router.post(
    '/login',
    rateLimiters.auth,
    validateRequest({ body: loginBodySchema }),
    asyncHandler(controller.login),
  );
  router.get('/me', rateLimiters.api, authenticate, asyncHandler(controller.me));
  router.post(
    '/logout',
    rateLimiters.auth,
    authenticate,
    validateRequest({ body: logoutBodySchema }),
    asyncHandler(controller.logout),
  );
  router.post(
    '/forgot-password',
    rateLimiters.passwordReset,
    validateRequest({ body: forgotPasswordBodySchema }),
    asyncHandler(controller.forgotPassword),
  );
  router.patch(
    '/password',
    rateLimiters.auth,
    authenticate,
    validateRequest({ body: updatePasswordBodySchema }),
    asyncHandler(controller.updatePassword),
  );

  return router;
}

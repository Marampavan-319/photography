import type { SupabaseClient } from '@supabase/supabase-js';
import { Router } from 'express';
import type { EnvConfig } from '../config/env';
import { createAuthController } from '../controllers/auth.controller';
import { createAuthenticateMiddleware } from '../middleware/authenticate';
import { validateRequest } from '../middleware/validate';
import { loginBodySchema, registerBodySchema } from '../schemas/auth.schema';
import { asyncHandler } from '../utils/asyncHandler';

export interface AuthRouterDependencies {
  config: EnvConfig;
  supabaseClient: SupabaseClient | null;
}

export function createAuthRouter({ config, supabaseClient }: AuthRouterDependencies): Router {
  const router = Router();
  const controller = createAuthController(supabaseClient);
  const authenticate = createAuthenticateMiddleware({ config, supabaseClient });

  router.post(
    '/register',
    validateRequest({ body: registerBodySchema }),
    asyncHandler(controller.register),
  );
  router.post(
    '/login',
    validateRequest({ body: loginBodySchema }),
    asyncHandler(controller.login),
  );
  router.get('/me', authenticate, asyncHandler(controller.me));

  return router;
}

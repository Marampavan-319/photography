import type { SupabaseClient } from '@supabase/supabase-js';
import { Router } from 'express';
import type { EnvConfig } from '../config/env';
import { createCustomerController } from '../controllers/customer.controller';
import { createAuthenticateMiddleware } from '../middleware/authenticate';
import { validateRequest } from '../middleware/validate';
import { updateCustomerStateBodySchema } from '../schemas/customer.schema';
import { asyncHandler } from '../utils/asyncHandler';

export interface CustomerRouterDependencies {
  config: EnvConfig;
  supabaseClient: SupabaseClient | null;
}

export function createCustomerRouter({ config, supabaseClient }: CustomerRouterDependencies): Router {
  const router = Router();
  const controller = createCustomerController();
  const authenticate = createAuthenticateMiddleware({ config, supabaseClient });

  router.use(authenticate);

  // Profile UPDATE is intentionally not exposed because `photo_profiles` lacks an UPDATE table grant.
  router.get('/me', asyncHandler(controller.getMe));
  router.get('/me/state', asyncHandler(controller.getMyState));
  router.put(
    '/me/state',
    validateRequest({ body: updateCustomerStateBodySchema }),
    asyncHandler(controller.updateMyState),
  );

  return router;
}

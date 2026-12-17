import type { SupabaseClient } from '@supabase/supabase-js';
import { Router } from 'express';
import type { EnvConfig } from '../config/env';
import { createCartController } from '../controllers/cart.controller';
import { createAuthenticateMiddleware } from '../middleware/authenticate';
import { validateRequest } from '../middleware/validate';
import { updateSavedCartBodySchema } from '../schemas/cart.schema';
import { asyncHandler } from '../utils/asyncHandler';

export interface CartRouterDependencies {
  config: EnvConfig;
  supabaseClient: SupabaseClient | null;
}

export function createCartRouter({ config, supabaseClient }: CartRouterDependencies): Router {
  const router = Router();
  const controller = createCartController();
  const authenticate = createAuthenticateMiddleware({ config, supabaseClient });

  router.use(authenticate);

  router.get('/', asyncHandler(controller.getCart));
  router.put(
    '/',
    validateRequest({ body: updateSavedCartBodySchema }),
    asyncHandler(controller.updateCart),
  );

  return router;
}

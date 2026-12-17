import type { SupabaseClient } from '@supabase/supabase-js';
import { Router } from 'express';
import type { EnvConfig } from '../config/env';
import { createOrdersController } from '../controllers/orders.controller';
import { createAuthenticateMiddleware } from '../middleware/authenticate';
import { validateRequest } from '../middleware/validate';
import { orderParamsSchema, ordersQuerySchema } from '../schemas/orders.schema';
import { asyncHandler } from '../utils/asyncHandler';

export interface OrdersRouterDependencies {
  config: EnvConfig;
  supabaseClient: SupabaseClient | null;
}

export function createOrdersRouter({ config, supabaseClient }: OrdersRouterDependencies): Router {
  const router = Router();
  const controller = createOrdersController();
  const authenticate = createAuthenticateMiddleware({ config, supabaseClient });

  router.use(authenticate);

  router.get(
    '/',
    validateRequest({ query: ordersQuerySchema }),
    asyncHandler(controller.list),
  );
  router.get(
    '/:id',
    validateRequest({ params: orderParamsSchema }),
    asyncHandler(controller.getById),
  );
  router.get(
    '/:id/history',
    validateRequest({ params: orderParamsSchema }),
    asyncHandler(controller.getHistory),
  );

  return router;
}

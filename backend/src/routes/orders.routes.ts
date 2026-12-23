import type { SupabaseClient } from '@supabase/supabase-js';
import { Router, type RequestHandler } from 'express';
import type { EnvConfig } from '../config/env';
import { createOrdersController } from '../controllers/orders.controller';
import { createAuthenticateMiddleware } from '../middleware/authenticate';
import { createRoleGuard } from '../middleware/authorize';
import { validateRequest } from '../middleware/validate';
import {
  checkoutOrderBodySchema,
  orderParamsSchema,
  ordersQuerySchema,
} from '../schemas/orders.schema';
import { createAccessContextResolver } from '../services/access.service';
import type { PortalRole } from '../types/auth';
import { asyncHandler } from '../utils/asyncHandler';

export interface OrdersRouterDependencies {
  config: EnvConfig;
  supabaseClient: SupabaseClient | null;
  requireRole?: (...allowedRoles: PortalRole[]) => RequestHandler;
}

export function createOrdersRouter({
  config,
  supabaseClient,
  requireRole = createRoleGuard({ resolveAccessContext: createAccessContextResolver() }),
}: OrdersRouterDependencies): Router {
  const router = Router();
  const controller = createOrdersController();
  const authenticate = createAuthenticateMiddleware({ config, supabaseClient });

  router.use(authenticate);
  router.use(requireRole('customer'));

  router.post(
    '/checkout',
    validateRequest({ body: checkoutOrderBodySchema }),
    asyncHandler(controller.checkout),
  );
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

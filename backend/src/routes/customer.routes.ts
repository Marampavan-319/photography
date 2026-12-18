import type { SupabaseClient } from '@supabase/supabase-js';
import { Router, type RequestHandler } from 'express';
import type { EnvConfig } from '../config/env';
import { createCustomerController } from '../controllers/customer.controller';
import { createAuthenticateMiddleware } from '../middleware/authenticate';
import { createRoleGuard } from '../middleware/authorize';
import { validateRequest } from '../middleware/validate';
import {
  updateCustomerProfileBodySchema,
  updateCustomerStateBodySchema,
} from '../schemas/customer.schema';
import { createAccessContextResolver } from '../services/access.service';
import type { PortalRole } from '../types/auth';
import { asyncHandler } from '../utils/asyncHandler';

export interface CustomerRouterDependencies {
  config: EnvConfig;
  supabaseClient: SupabaseClient | null;
  requireRole?: (...allowedRoles: PortalRole[]) => RequestHandler;
}

export function createCustomerRouter({
  config,
  supabaseClient,
  requireRole = createRoleGuard({ resolveAccessContext: createAccessContextResolver() }),
}: CustomerRouterDependencies): Router {
  const router = Router();
  const controller = createCustomerController();
  const authenticate = createAuthenticateMiddleware({ config, supabaseClient });

  router.use(authenticate);
  router.use(requireRole('customer'));

  router.get('/me', asyncHandler(controller.getMe));
  router.patch(
    '/me',
    validateRequest({ body: updateCustomerProfileBodySchema }),
    asyncHandler(controller.updateMe),
  );
  router.get('/me/state', asyncHandler(controller.getMyState));
  router.put(
    '/me/state',
    validateRequest({ body: updateCustomerStateBodySchema }),
    asyncHandler(controller.updateMyState),
  );

  return router;
}

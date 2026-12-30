import type { SupabaseClient } from '@supabase/supabase-js';
import { Router, type RequestHandler } from 'express';
import type { EnvConfig } from '../config/env';
import { createSupportController } from '../controllers/support.controller';
import { createAuthenticateMiddleware } from '../middleware/authenticate';
import { createRoleGuard } from '../middleware/authorize';
import { validateRequest } from '../middleware/validate';
import { createSupportBodySchema, listSupportQuerySchema } from '../schemas/support.schema';
import { createAccessContextResolver } from '../services/access.service';
import type { PortalRole } from '../types/auth';
import { asyncHandler } from '../utils/asyncHandler';

export interface SupportRouterDependencies {
  config: EnvConfig;
  supabaseClient: SupabaseClient | null;
  requireRole?: (...allowedRoles: PortalRole[]) => RequestHandler;
}

export function createSupportRouter({
  config,
  supabaseClient,
  requireRole = createRoleGuard({ resolveAccessContext: createAccessContextResolver() }),
}: SupportRouterDependencies): Router {
  const router = Router();
  const controller = createSupportController();
  const authenticate = createAuthenticateMiddleware({ config, supabaseClient });

  router.use(authenticate);
  router.use(requireRole('customer'));

  router.get(
    '/',
    validateRequest({ query: listSupportQuerySchema }),
    asyncHandler(controller.list),
  );
  router.post(
    '/',
    validateRequest({ body: createSupportBodySchema }),
    asyncHandler(controller.create),
  );

  return router;
}

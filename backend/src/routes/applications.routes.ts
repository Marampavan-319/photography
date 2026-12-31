import type { SupabaseClient } from '@supabase/supabase-js';
import { Router, type RequestHandler } from 'express';
import type { EnvConfig } from '../config/env';
import { createApplicationsController } from '../controllers/applications.controller';
import { createAuthenticateMiddleware } from '../middleware/authenticate';
import { createRoleGuard } from '../middleware/authorize';
import { validateRequest } from '../middleware/validate';
import { createAmbassadorApplicationBodySchema } from '../schemas/applications.schema';
import { createAccessContextResolver } from '../services/access.service';
import type { PortalRole } from '../types/auth';
import { asyncHandler } from '../utils/asyncHandler';

export interface ApplicationsRouterDependencies {
  config: EnvConfig;
  supabaseClient: SupabaseClient | null;
  requireRole?: (...allowedRoles: PortalRole[]) => RequestHandler;
}

export function createApplicationsRouter({
  config,
  supabaseClient,
  requireRole = createRoleGuard({ resolveAccessContext: createAccessContextResolver() }),
}: ApplicationsRouterDependencies): Router {
  const router = Router();
  const controller = createApplicationsController();
  const authenticate = createAuthenticateMiddleware({ config, supabaseClient });

  router.use(authenticate);

  router.get('/me', requireRole('customer', 'ambassador'), asyncHandler(controller.getMine));
  router.post(
    '/',
    requireRole('customer'),
    validateRequest({ body: createAmbassadorApplicationBodySchema }),
    asyncHandler(controller.create),
  );

  return router;
}

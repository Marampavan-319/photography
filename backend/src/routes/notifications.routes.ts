import type { SupabaseClient } from '@supabase/supabase-js';
import { Router, type RequestHandler } from 'express';
import type { EnvConfig } from '../config/env';
import { createApplicationsController } from '../controllers/applications.controller';
import { createAuthenticateMiddleware } from '../middleware/authenticate';
import { createRoleGuard } from '../middleware/authorize';
import { validateRequest } from '../middleware/validate';
import { listNotificationsQuerySchema } from '../schemas/applications.schema';
import { createAccessContextResolver } from '../services/access.service';
import type { PortalRole } from '../types/auth';
import { asyncHandler } from '../utils/asyncHandler';

export interface NotificationsRouterDependencies {
  config: EnvConfig;
  supabaseClient: SupabaseClient | null;
  requireRole?: (...allowedRoles: PortalRole[]) => RequestHandler;
}

export function createNotificationsRouter({
  config,
  supabaseClient,
  requireRole = createRoleGuard({ resolveAccessContext: createAccessContextResolver() }),
}: NotificationsRouterDependencies): Router {
  const router = Router();
  const controller = createApplicationsController();
  const authenticate = createAuthenticateMiddleware({ config, supabaseClient });

  router.use(authenticate);
  router.get(
    '/',
    requireRole('customer', 'ambassador'),
    validateRequest({ query: listNotificationsQuerySchema }),
    asyncHandler(controller.listNotifications),
  );

  return router;
}

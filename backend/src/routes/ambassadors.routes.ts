import type { SupabaseClient } from '@supabase/supabase-js';
import { Router, type RequestHandler } from 'express';
import type { EnvConfig } from '../config/env';
import { createAmbassadorsController } from '../controllers/ambassadors.controller';
import { createAuthenticateMiddleware } from '../middleware/authenticate';
import { createRoleGuard } from '../middleware/authorize';
import { validateRequest } from '../middleware/validate';
import {
  listAmbassadorReferralsQuerySchema,
  updateAmbassadorProfileBodySchema,
} from '../schemas/ambassadors.schema';
import { createAccessContextResolver } from '../services/access.service';
import type { PortalRole } from '../types/auth';
import { asyncHandler } from '../utils/asyncHandler';

export interface AmbassadorsRouterDependencies {
  config: EnvConfig;
  supabaseClient: SupabaseClient | null;
  requireRole?: (...allowedRoles: PortalRole[]) => RequestHandler;
}

export function createAmbassadorsRouter({
  config,
  supabaseClient,
  requireRole = createRoleGuard({ resolveAccessContext: createAccessContextResolver() }),
}: AmbassadorsRouterDependencies): Router {
  const router = Router();
  const controller = createAmbassadorsController();
  const authenticate = createAuthenticateMiddleware({ config, supabaseClient });

  router.use(authenticate);
  router.use(requireRole('ambassador'));

  router.get('/me', asyncHandler(controller.getMe));
  router.patch(
    '/me',
    validateRequest({ body: updateAmbassadorProfileBodySchema }),
    asyncHandler(controller.updateMe),
  );
  router.get(
    '/me/referrals',
    validateRequest({ query: listAmbassadorReferralsQuerySchema }),
    asyncHandler(controller.listReferrals),
  );

  return router;
}

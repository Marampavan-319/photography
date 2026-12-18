import type { SupabaseClient } from '@supabase/supabase-js';
import { Router, type RequestHandler } from 'express';
import type { EnvConfig } from '../config/env';
import { createReviewsController } from '../controllers/reviews.controller';
import { createAuthenticateMiddleware } from '../middleware/authenticate';
import { createRoleGuard } from '../middleware/authorize';
import { validateRequest } from '../middleware/validate';
import { createReviewBodySchema, listReviewsQuerySchema } from '../schemas/reviews.schema';
import { createAccessContextResolver } from '../services/access.service';
import type { PortalRole } from '../types/auth';
import { asyncHandler } from '../utils/asyncHandler';

export interface ReviewsRouterDependencies {
  config: EnvConfig;
  supabaseClient: SupabaseClient | null;
  requireRole?: (...allowedRoles: PortalRole[]) => RequestHandler;
}

export function createReviewsRouter({
  config,
  supabaseClient,
  requireRole = createRoleGuard({ resolveAccessContext: createAccessContextResolver() }),
}: ReviewsRouterDependencies): Router {
  const router = Router();
  const controller = createReviewsController(supabaseClient);
  const authenticate = createAuthenticateMiddleware({ config, supabaseClient });

  router.get(
    '/',
    validateRequest({ query: listReviewsQuerySchema }),
    asyncHandler(controller.list),
  );

  router.post(
    '/',
    authenticate,
    requireRole('customer'),
    validateRequest({ body: createReviewBodySchema }),
    asyncHandler(controller.create),
  );

  return router;
}

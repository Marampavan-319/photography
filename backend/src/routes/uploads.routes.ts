import type { SupabaseClient } from '@supabase/supabase-js';
import { Router, type RequestHandler } from 'express';
import type { RateLimitRequestHandler } from 'express-rate-limit';
import type { EnvConfig } from '../config/env';
import { createUploadsController } from '../controllers/uploads.controller';
import { createAuthenticateMiddleware } from '../middleware/authenticate';
import { createRoleGuard } from '../middleware/authorize';
import { uploadSinglePhotoMiddleware } from '../middleware/uploadPhoto';
import { validateRequest } from '../middleware/validate';
import { deletePhotosBodySchema, signedUrlsBodySchema } from '../schemas/uploads.schema';
import { createAccessContextResolver } from '../services/access.service';
import type { PortalRole } from '../types/auth';
import { asyncHandler } from '../utils/asyncHandler';

export interface UploadsRouterDependencies {
  config: EnvConfig;
  supabaseClient: SupabaseClient | null;
  requireRole?: (...allowedRoles: PortalRole[]) => RequestHandler;
  rateLimiters: {
    upload: RateLimitRequestHandler;
    signedUrl: RateLimitRequestHandler;
  };
}

export function createUploadsRouter({
  config,
  supabaseClient,
  requireRole = createRoleGuard({ resolveAccessContext: createAccessContextResolver() }),
  rateLimiters,
}: UploadsRouterDependencies): Router {
  const router = Router();
  const controller = createUploadsController(config.uploadSignedUrlTtlSeconds);
  const authenticate = createAuthenticateMiddleware({ config, supabaseClient });
  const requireCustomerRole = requireRole('customer');

  router.post(
    '/photos',
    rateLimiters.upload,
    authenticate,
    requireCustomerRole,
    uploadSinglePhotoMiddleware,
    asyncHandler(controller.uploadPhoto),
  );
  router.post(
    '/photos/signed-urls',
    rateLimiters.signedUrl,
    authenticate,
    requireCustomerRole,
    validateRequest({ body: signedUrlsBodySchema }),
    asyncHandler(controller.createSignedUrls),
  );
  router.delete(
    '/photos',
    rateLimiters.upload,
    authenticate,
    requireCustomerRole,
    validateRequest({ body: deletePhotosBodySchema }),
    asyncHandler(controller.deletePhotos),
  );

  return router;
}

import type { SupabaseClient } from '@supabase/supabase-js';
import { Router } from 'express';
import type { RateLimitRequestHandler } from 'express-rate-limit';
import type { EnvConfig } from '../config/env';
import { createUploadsController } from '../controllers/uploads.controller';
import { createAuthenticateMiddleware } from '../middleware/authenticate';
import { uploadSinglePhotoMiddleware } from '../middleware/uploadPhoto';
import { validateRequest } from '../middleware/validate';
import { signedUrlsBodySchema } from '../schemas/uploads.schema';
import { asyncHandler } from '../utils/asyncHandler';

export interface UploadsRouterDependencies {
  config: EnvConfig;
  supabaseClient: SupabaseClient | null;
  rateLimiters: {
    upload: RateLimitRequestHandler;
    signedUrl: RateLimitRequestHandler;
  };
}

export function createUploadsRouter({
  config,
  supabaseClient,
  rateLimiters,
}: UploadsRouterDependencies): Router {
  const router = Router();
  const controller = createUploadsController(config.uploadSignedUrlTtlSeconds);
  const authenticate = createAuthenticateMiddleware({ config, supabaseClient });

  router.post(
    '/photos',
    rateLimiters.upload,
    authenticate,
    uploadSinglePhotoMiddleware,
    asyncHandler(controller.uploadPhoto),
  );
  router.post(
    '/photos/signed-urls',
    rateLimiters.signedUrl,
    authenticate,
    validateRequest({ body: signedUrlsBodySchema }),
    asyncHandler(controller.createSignedUrls),
  );

  return router;
}

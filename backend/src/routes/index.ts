import type { SupabaseClient } from '@supabase/supabase-js';
import { Router } from 'express';
import type { RateLimitRequestHandler } from 'express-rate-limit';
import type { EnvConfig } from '../config/env';
import { createAuthRouter } from './auth.routes';
import { createCartRouter } from './cart.routes';
import { createCatalogueRouter } from './catalogue.routes';
import { createCustomerRouter } from './customer.routes';
import { createHealthRouter } from './health.routes';
import { createOrdersRouter } from './orders.routes';
import { createUploadsRouter } from './uploads.routes';

export interface ApiRouterDependencies {
  config: EnvConfig;
  rateLimiters: {
    api: RateLimitRequestHandler;
    health: RateLimitRequestHandler;
    upload: RateLimitRequestHandler;
    signedUrl: RateLimitRequestHandler;
  };
  supabaseClient?: SupabaseClient | null;
}

export function createApiV1Router({
  config,
  rateLimiters,
  supabaseClient,
}: ApiRouterDependencies): Router {
  const router = Router();

  // Dedicated health endpoint with its own rate-limit policy
  router.use('/health', rateLimiters.health, createHealthRouter(config, supabaseClient));

  // Dedicated rate-limit policies for photo upload & signed URL endpoints
  router.use(
    '/uploads',
    createUploadsRouter({
      config,
      supabaseClient: supabaseClient ?? null,
      rateLimiters: {
        upload: rateLimiters.upload,
        signedUrl: rateLimiters.signedUrl,
      },
    }),
  );

  // General API rate limiter for all other /api/v1/* endpoints
  router.use(rateLimiters.api);

  // Phase 1 authentication routes
  router.use('/auth', createAuthRouter({ config, supabaseClient: supabaseClient ?? null }));

  // Phase 2 public & customer APIs
  router.use('/catalogue', createCatalogueRouter(supabaseClient ?? null));
  router.use('/customers', createCustomerRouter({ config, supabaseClient: supabaseClient ?? null }));
  router.use('/cart', createCartRouter({ config, supabaseClient: supabaseClient ?? null }));
  router.use('/orders', createOrdersRouter({ config, supabaseClient: supabaseClient ?? null }));

  return router;
}

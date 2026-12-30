import type { SupabaseClient } from '@supabase/supabase-js';
import { Router, type RequestHandler } from 'express';
import type { RateLimitRequestHandler } from 'express-rate-limit';
import type { EnvConfig } from '../config/env';
import type { EphemeralSupabaseClientFactory } from '../config/supabase';
import { createRoleGuard } from '../middleware/authorize';
import { createAccessContextResolver } from '../services/access.service';
import type { PortalRole } from '../types/auth';
import { createApplicationsRouter } from './applications.routes';
import { createAuthRouter } from './auth.routes';
import { createCartRouter } from './cart.routes';
import { createCatalogueRouter } from './catalogue.routes';
import { createCustomerRouter } from './customer.routes';
import { createHealthRouter } from './health.routes';
import { createAdminV2Router } from './admin-v2.routes';
import { createAmbassadorsRouter } from './ambassadors.routes';
import { createManufacturerV2Router } from './manufacturer-v2.routes';
import { createNotificationsRouter } from './notifications.routes';
import { createOrdersRouter } from './orders.routes';
import { createReviewsRouter } from './reviews.routes';
import { createSupportRouter } from './support.routes';
import { createUploadsRouter } from './uploads.routes';
import { createPortalSessionRouter } from './portal-session.routes';
import { createPortalDataRouter } from './portal-data.routes';
import { createPavanStaffRouter } from './pavan-staff.routes';
import { createChatbotRouter } from './chatbot.routes';

export interface ApiRouterDependencies {
  config: EnvConfig;
  rateLimiters: {
    api: RateLimitRequestHandler;
    auth: RateLimitRequestHandler;
    passwordReset: RateLimitRequestHandler;
    health: RateLimitRequestHandler;
    upload: RateLimitRequestHandler;
    signedUrl: RateLimitRequestHandler;
  };
  supabaseClient?: SupabaseClient | null;
  authClientFactory?: EphemeralSupabaseClientFactory;
}

export function createApiV1Router({
  config,
  rateLimiters,
  supabaseClient,
  authClientFactory,
}: ApiRouterDependencies): Router {
  const router = Router();
  const requireRole: (...allowedRoles: PortalRole[]) => RequestHandler = createRoleGuard({
    resolveAccessContext: createAccessContextResolver(),
  });

  // Dedicated health endpoint with its own rate-limit policy
  router.use('/health', rateLimiters.health, createHealthRouter(config, supabaseClient));
  router.use('/portal-session', createPortalSessionRouter(config));
  router.use('/portal-data', createPortalDataRouter(config, supabaseClient ?? null));
  router.use('/pavan-staff', createPavanStaffRouter(config, supabaseClient ?? null));
  // Fail-closed chatbot routes: require X-MP-Gateway-Key, CHATBOT_ENABLED=true, and approved Pavan project URL.
  router.use('/chatbot', createChatbotRouter({ envConfig: config, supabaseClient: supabaseClient ?? null }));
  // Integrated Pavan runtime exposes only the verified gateway contracts + health.
  // The imported Karthi routes remain available to their isolated test harness, not as a legacy production bypass.
  if (process.env.PAVAN_GATEWAY_ONLY === 'true' && process.env.NODE_ENV !== 'test') {
    router.use((_req, res) => { res.status(404).json({error:'Legacy API is not enabled in Pavan gateway mode.'}); });
    return router;
  }

  // Dedicated rate-limit policies for authentication & password recovery endpoints
  router.use(
    '/auth',
    createAuthRouter({
      config,
      supabaseClient: supabaseClient ?? null,
      authClientFactory,
      rateLimiters: {
        api: rateLimiters.api,
        auth: rateLimiters.auth,
        passwordReset: rateLimiters.passwordReset,
      },
    }),
  );

  // Dedicated rate-limit policies for photo upload & signed URL endpoints
  router.use(
    '/uploads',
    createUploadsRouter({
      config,
      supabaseClient: supabaseClient ?? null,
      requireRole,
      rateLimiters: {
        upload: rateLimiters.upload,
        signedUrl: rateLimiters.signedUrl,
      },
    }),
  );

  // General API rate limiter for all other /api/v1/* endpoints
  router.use(rateLimiters.api);

  // Public & role-protected customer APIs
  router.use('/catalogue', createCatalogueRouter(supabaseClient ?? null));
  router.use(
    '/customers',
    createCustomerRouter({ config, supabaseClient: supabaseClient ?? null, requireRole }),
  );
  router.use(
    '/cart',
    createCartRouter({ config, supabaseClient: supabaseClient ?? null, requireRole }),
  );
  router.use(
    '/orders',
    createOrdersRouter({ config, supabaseClient: supabaseClient ?? null, requireRole }),
  );
  router.use(
    '/reviews',
    createReviewsRouter({ config, supabaseClient: supabaseClient ?? null, requireRole }),
  );
  router.use(
    '/support',
    createSupportRouter({ config, supabaseClient: supabaseClient ?? null, requireRole }),
  );
  router.use(
    '/ambassadors',
    createAmbassadorsRouter({ config, supabaseClient: supabaseClient ?? null, requireRole }),
  );
  router.use(
    '/ambassador-applications',
    createApplicationsRouter({ config, supabaseClient: supabaseClient ?? null, requireRole }),
  );
  router.use(
    '/notifications',
    createNotificationsRouter({ config, supabaseClient: supabaseClient ?? null, requireRole }),
  );
  router.use(
    '/admin',
    createAdminV2Router({ config, supabaseClient: supabaseClient ?? null, requireRole }),
  );
  router.use(
    '/manufacturer',
    createManufacturerV2Router({ config, supabaseClient: supabaseClient ?? null, requireRole }),
  );

  return router;
}

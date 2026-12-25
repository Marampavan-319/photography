import type { SupabaseClient } from '@supabase/supabase-js';
import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { createCorsOptions } from './config/cors';
import { getEnv, type EnvConfig } from './config/env';
import { createLogger } from './config/logger';
import { createRateLimiters } from './config/rateLimit';
import { createHelmetOptions } from './config/security';
import { createSupabaseClient } from './config/supabase';
import { createHealthController } from './controllers/health.controller';
import { createErrorHandler } from './middleware/errorHandler';
import { notFoundMiddleware } from './middleware/notFound';
import { requestIdMiddleware } from './middleware/requestId';
import { createRequestLogger } from './middleware/requestLogger';
import { createApiV1Router } from './routes';
import { asyncHandler } from './utils/asyncHandler';

export interface CreateAppOptions {
  config?: EnvConfig;
  logger?: Logger;
  supabaseClient?: SupabaseClient | null;
}

/**
 * Creates and configures the Express application instance without binding to a network port.
 */
export function createApp(options: CreateAppOptions = {}): Express {
  const config = options.config ?? getEnv();
  const logger = options.logger ?? createLogger(config);
  const rateLimiters = createRateLimiters(config);
  const hasInjectedClient = options.supabaseClient !== undefined;
  const supabaseClient = hasInjectedClient ? options.supabaseClient! : createSupabaseClient(config);
  const authClientFactory = hasInjectedClient
    ? () => supabaseClient
    : () => createSupabaseClient(config);

  const app = express();

  app.disable('x-powered-by');
  if (config.trustProxy > 0) {
    app.set('trust proxy', config.trustProxy);
  }

  // Request correlation & structured logging
  app.use(requestIdMiddleware);
  app.use(createRequestLogger(logger));

  // Security headers & explicit CORS allowlist
  app.use(helmet(createHelmetOptions(config.isProduction)));
  app.use(cors(createCorsOptions(config)));

  // Body parsers with strict payload size limits
  app.use(express.json({ limit: config.requestBodyLimit }));
  app.use(express.urlencoded({ extended: false, limit: config.requestBodyLimit }));

  // Root API status endpoint
  const rootController = createHealthController(config, supabaseClient);
  app.get('/', rateLimiters.health, asyncHandler(rootController.getRoot));

  // Versioned API routes
  app.use(
    config.apiPrefix,
    createApiV1Router({ config, rateLimiters, supabaseClient, authClientFactory }),
  );

  // 404 & centralized error handling
  app.use(notFoundMiddleware);
  app.use(createErrorHandler(logger));

  return app;
}

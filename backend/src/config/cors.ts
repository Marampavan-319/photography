import type { CorsOptions } from 'cors';
import { ERROR_CODES, HTTP_STATUS } from '../constants/http';
import { AppError } from '../utils/AppError';
import type { EnvConfig } from './env';

/**
 * Builds strict CORS options backed by an explicit origin allowlist.
 */
export function createCorsOptions(config: Pick<EnvConfig, 'corsOrigins' | 'isProduction'>): CorsOptions {
  const allowWildcard = !config.isProduction && config.corsOrigins.includes('*');
  const allowedOriginSet = new Set(config.corsOrigins);

  return {
    origin(requestOrigin, callback) {
      // Allow non-browser clients (curl, health checks, server-to-server) with no Origin header
      if (!requestOrigin) {
        callback(null, true);
        return;
      }

      if (allowWildcard || allowedOriginSet.has(requestOrigin)) {
        callback(null, true);
        return;
      }

      callback(
        new AppError({
          statusCode: HTTP_STATUS.FORBIDDEN,
          code: ERROR_CODES.CORS_ORIGIN_DENIED,
          message: 'Origin is not permitted by CORS policy',
        }),
      );
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id', 'RateLimit-Limit', 'RateLimit-Remaining', 'RateLimit-Reset'],
    maxAge: 600,
    optionsSuccessStatus: HTTP_STATUS.NO_CONTENT,
  };
}

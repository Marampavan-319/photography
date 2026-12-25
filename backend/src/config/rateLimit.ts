import { rateLimit, type RateLimitRequestHandler } from 'express-rate-limit';
import { ERROR_CODES, HTTP_STATUS } from '../constants/http';
import type { ApiErrorResponse } from '../types/api';
import type { EnvConfig } from './env';

export interface RateLimiterPolicyOptions {
  windowMs: number;
  max: number;
  message?: string;
}

/**
 * Creates a standardized JSON rate limiter middleware.
 */
export function createRateLimiter(options: RateLimiterPolicyOptions): RateLimitRequestHandler {
  return rateLimit({
    windowMs: options.windowMs,
    limit: options.max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler(req, res) {
      const body: ApiErrorResponse = {
        success: false,
        error: {
          code: ERROR_CODES.RATE_LIMIT_EXCEEDED,
          message: options.message ?? 'Too many requests, please try again later.',
          requestId: req.requestId,
        },
      };
      res.status(HTTP_STATUS.TOO_MANY_REQUESTS).json(body);
    },
  });
}

/**
 * Builds route-specific rate limiters for the foundation and upcoming modules.
 */
export function createRateLimiters(
  config: Pick<
    EnvConfig,
    | 'rateLimitWindowMs'
    | 'rateLimitMaxRequests'
    | 'authRateLimitMaxRequests'
    | 'passwordResetRateLimitMaxRequests'
    | 'healthRateLimitMaxRequests'
    | 'uploadRateLimitMaxRequests'
    | 'signedUrlRateLimitMaxRequests'
  >,
) {
  return {
    api: createRateLimiter({
      windowMs: config.rateLimitWindowMs,
      max: config.rateLimitMaxRequests,
      message: 'API rate limit exceeded. Please try again later.',
    }),
    auth: createRateLimiter({
      windowMs: config.rateLimitWindowMs,
      max: config.authRateLimitMaxRequests,
      message: 'Too many authentication attempts. Please try again later.',
    }),
    passwordReset: createRateLimiter({
      windowMs: config.rateLimitWindowMs,
      max: config.passwordResetRateLimitMaxRequests,
      message: 'Too many password reset attempts. Please try again later.',
    }),
    health: createRateLimiter({
      windowMs: config.rateLimitWindowMs,
      max: config.healthRateLimitMaxRequests,
      message: 'Health check rate limit exceeded.',
    }),
    upload: createRateLimiter({
      windowMs: config.rateLimitWindowMs,
      max: config.uploadRateLimitMaxRequests,
      message: 'Photo upload rate limit exceeded. Please try again later.',
    }),
    signedUrl: createRateLimiter({
      windowMs: config.rateLimitWindowMs,
      max: config.signedUrlRateLimitMaxRequests,
      message: 'Signed URL request rate limit exceeded. Please try again later.',
    }),
  };
}

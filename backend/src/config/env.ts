import dotenv from 'dotenv';
import { z } from 'zod';

const NODE_ENVS = ['development', 'test', 'production'] as const;
const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

const booleanStringSchema = z
  .enum(['true', 'false', '1', '0'])
  .transform((val) => val === 'true' || val === '1');

const optionalNonEmptyString = z.preprocess((val) => {
  if (typeof val !== 'string') {
    return undefined;
  }
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}, z.string().optional());

const envSchema = z
  .object({
    NODE_ENV: z.enum(NODE_ENVS).default('development'),
    HOST: z.string().trim().min(1).default('0.0.0.0'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    APP_NAME: z.string().trim().min(1).max(100).default('mindful-photography-backend'),
    APP_VERSION: z.string().trim().min(1).max(50).default('1.0.0'),
    API_PREFIX: z
      .string()
      .trim()
      .min(1)
      .regex(/^\/[a-zA-Z0-9/_-]*$/, 'API_PREFIX must start with "/" and contain valid path characters')
      .transform((val) => (val.length > 1 && val.endsWith('/') ? val.slice(0, -1) : val))
      .default('/api/v1'),
    TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),
    CORS_ORIGINS: z.string().optional(),
    REQUEST_BODY_LIMIT: z
      .string()
      .trim()
      .regex(/^\d+(b|kb|mb)$/i, 'REQUEST_BODY_LIMIT must be a size like 100kb or 1mb')
      .default('100kb'),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().min(1000).max(86_400_000).default(900_000),
    RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).max(100_000).default(100),
    AUTH_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).max(10_000).default(15),
    PASSWORD_RESET_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).max(10_000).default(5),
    HEALTH_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).max(100_000).default(300),
    UPLOAD_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).max(10_000).default(120),
    SIGNED_URL_RATE_LIMIT_MAX_REQUESTS: z.coerce.number().int().min(1).max(100_000).default(300),
    UPLOAD_SIGNED_URL_TTL_SECONDS: z.coerce.number().int().min(30).max(3600).default(300),
    LOG_LEVEL: z.enum(LOG_LEVELS).optional(),
    LOG_PRETTY: booleanStringSchema.optional(),
    SHUTDOWN_TIMEOUT_MS: z.coerce.number().int().min(500).max(120_000).default(10_000),
    SUPABASE_URL: optionalNonEmptyString,
    SUPABASE_PUBLISHABLE_KEY: optionalNonEmptyString,
    SUPABASE_SERVICE_ROLE_KEY: optionalNonEmptyString,
  })
  .superRefine((data, ctx) => {
    const rawOrigins = data.CORS_ORIGINS?.trim();

    if (data.NODE_ENV === 'production' && (!rawOrigins || rawOrigins.length === 0)) {
      ctx.addIssue({
        code: 'custom',
        path: ['CORS_ORIGINS'],
        message: 'CORS_ORIGINS must be explicitly configured in production',
      });
      return;
    }

    const originList = (rawOrigins && rawOrigins.length > 0 ? rawOrigins : 'http://localhost:3000')
      .split(',')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0);

    if (originList.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['CORS_ORIGINS'],
        message: 'CORS_ORIGINS must contain at least one valid origin',
      });
      return;
    }

    for (const origin of originList) {
      if (origin === '*') {
        if (data.NODE_ENV === 'production') {
          ctx.addIssue({
            code: 'custom',
            path: ['CORS_ORIGINS'],
            message: 'Wildcard "*" origin is not permitted in production',
          });
        }
        continue;
      }

      try {
        const parsed = new URL(origin);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          ctx.addIssue({
            code: 'custom',
            path: ['CORS_ORIGINS'],
            message: `Origin "${origin}" must use http or https protocol`,
          });
          continue;
        }
        if (parsed.origin !== origin) {
          ctx.addIssue({
            code: 'custom',
            path: ['CORS_ORIGINS'],
            message: `Origin "${origin}" must not include trailing slashes, paths, or query parameters`,
          });
        }
      } catch {
        ctx.addIssue({
          code: 'custom',
          path: ['CORS_ORIGINS'],
          message: `Origin "${origin}" is not a valid URL`,
        });
      }
    }

    if (data.SUPABASE_URL) {
      try {
        const supabaseUrl = new URL(data.SUPABASE_URL);
        if (supabaseUrl.protocol !== 'http:' && supabaseUrl.protocol !== 'https:') {
          ctx.addIssue({
            code: 'custom',
            path: ['SUPABASE_URL'],
            message: 'SUPABASE_URL must use http or https protocol',
          });
        }
      } catch {
        ctx.addIssue({
          code: 'custom',
          path: ['SUPABASE_URL'],
          message: 'SUPABASE_URL must be a valid URL',
        });
      }
    }
  });

export interface EnvConfig {
  nodeEnv: (typeof NODE_ENVS)[number];
  isProduction: boolean;
  isTest: boolean;
  isDevelopment: boolean;
  host: string;
  port: number;
  appName: string;
  appVersion: string;
  apiPrefix: string;
  trustProxy: number;
  corsOrigins: string[];
  requestBodyLimit: string;
  rateLimitWindowMs: number;
  rateLimitMaxRequests: number;
  authRateLimitMaxRequests: number;
  passwordResetRateLimitMaxRequests: number;
  healthRateLimitMaxRequests: number;
  uploadRateLimitMaxRequests: number;
  signedUrlRateLimitMaxRequests: number;
  uploadSignedUrlTtlSeconds: number;
  logLevel: (typeof LOG_LEVELS)[number];
  logPretty: boolean;
  shutdownTimeoutMs: number;
  supabase: {
    url?: string;
    publishableKey?: string;
    serviceRoleKey?: string;
    isConfigured: boolean;
    isProvisioningConfigured: boolean;
  };
}

export class EnvValidationError extends Error {
  public readonly issues: Array<{ path: string; message: string }>;

  constructor(issues: Array<{ path: string; message: string }>) {
    const summary = issues.map((issue) => `${issue.path}: ${issue.message}`).join('; ');
    super(`Invalid environment configuration: ${summary}`);
    this.name = 'EnvValidationError';
    this.issues = issues;
  }
}

/**
 * Parses and validates environment variables without exposing secret values in error messages.
 */
export function parseEnv(rawEnv: NodeJS.ProcessEnv): EnvConfig {
  const result = envSchema.safeParse(rawEnv);

  if (!result.success) {
    const formattedIssues = result.error.issues.map((issue) => ({
      path: issue.path.length > 0 ? issue.path.join('.') : 'env',
      message: issue.message,
    }));
    throw new EnvValidationError(formattedIssues);
  }

  const data = result.data;
  const rawOrigins = data.CORS_ORIGINS?.trim();
  const corsOrigins = (rawOrigins && rawOrigins.length > 0 ? rawOrigins : 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  const isProduction = data.NODE_ENV === 'production';
  const isTest = data.NODE_ENV === 'test';
  const isDevelopment = data.NODE_ENV === 'development';

  const defaultLogLevel = isTest ? 'silent' : 'info';
  const defaultLogPretty = isDevelopment;

  const isPlaceholder = (value: string | undefined): boolean =>
    !value ||
    value.includes('your-project-ref') ||
    value.startsWith('your-supabase-') ||
    value.startsWith('your_');

  const supabaseConfigured =
    !isPlaceholder(data.SUPABASE_URL) &&
    !isPlaceholder(data.SUPABASE_PUBLISHABLE_KEY);

  return {
    nodeEnv: data.NODE_ENV,
    isProduction,
    isTest,
    isDevelopment,
    host: data.HOST,
    port: data.PORT,
    appName: data.APP_NAME,
    appVersion: data.APP_VERSION,
    apiPrefix: data.API_PREFIX,
    trustProxy: data.TRUST_PROXY,
    corsOrigins,
    requestBodyLimit: data.REQUEST_BODY_LIMIT,
    rateLimitWindowMs: data.RATE_LIMIT_WINDOW_MS,
    rateLimitMaxRequests: data.RATE_LIMIT_MAX_REQUESTS,
    authRateLimitMaxRequests: data.AUTH_RATE_LIMIT_MAX_REQUESTS,
    passwordResetRateLimitMaxRequests: data.PASSWORD_RESET_RATE_LIMIT_MAX_REQUESTS,
    healthRateLimitMaxRequests: data.HEALTH_RATE_LIMIT_MAX_REQUESTS,
    uploadRateLimitMaxRequests: data.UPLOAD_RATE_LIMIT_MAX_REQUESTS,
    signedUrlRateLimitMaxRequests: data.SIGNED_URL_RATE_LIMIT_MAX_REQUESTS,
    uploadSignedUrlTtlSeconds: data.UPLOAD_SIGNED_URL_TTL_SECONDS,
    logLevel: data.LOG_LEVEL ?? defaultLogLevel,
    logPretty: data.LOG_PRETTY ?? defaultLogPretty,
    shutdownTimeoutMs: data.SHUTDOWN_TIMEOUT_MS,
    supabase: {
      url: data.SUPABASE_URL,
      publishableKey: data.SUPABASE_PUBLISHABLE_KEY,
      serviceRoleKey: data.SUPABASE_SERVICE_ROLE_KEY,
      isConfigured: supabaseConfigured,
      isProvisioningConfigured:
        supabaseConfigured && !isPlaceholder(data.SUPABASE_SERVICE_ROLE_KEY),
    },
  };
}

let cachedEnv: EnvConfig | undefined;

/**
 * Loads `.env` (outside test mode unless specified) and validates process environment once.
 */
export function getEnv(forceReload = false): EnvConfig {
  if (!cachedEnv || forceReload) {
    if (process.env.NODE_ENV !== 'test') {
      dotenv.config({ quiet: true });
    }
    cachedEnv = parseEnv(process.env);
  }
  return cachedEnv;
}

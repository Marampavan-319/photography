import pino, { type Logger, type LoggerOptions } from 'pino';
import type { EnvConfig } from './env';

export const REDACTED_FIELDS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers.apikey',
  'req.headers["x-api-key"]',
  'req.headers["x-mp-gateway-key"]',
  'req.headers["x-mp-session-handle"]',
  'req.body.payload.password',
  'req.body.session',
  'PORTAL_GATEWAY_KEY',
  'req.headers["x-supabase-auth"]',
  'res.headers["set-cookie"]',
  'req.body.password',
  'req.body.currentPassword',
  'req.body.newPassword',
  'body.password',
  'body.currentPassword',
  'body.newPassword',
  'req.file.buffer',
  'file.buffer',
  'buffer',
  'password',
  'currentPassword',
  'newPassword',
  'token',
  'accessToken',
  'access_token',
  'refreshToken',
  'refresh_token',
  'secret',
  'apiKey',
  'apikey',
  'publishableKey',
  'supabasePublishableKey',
  'serviceRoleKey',
  'supabaseServiceRoleKey',
  'SUPABASE_PUBLISHABLE_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'GROQ_API_KEY',
];

/**
 * Creates a configured Pino logger with sensitive field redaction.
 */
export function createLogger(config: Pick<EnvConfig, 'appName' | 'nodeEnv' | 'logLevel' | 'logPretty'>): Logger {
  const options: LoggerOptions = {
    name: config.appName,
    level: config.logLevel,
    base: {
      service: config.appName,
      env: config.nodeEnv,
    },
    redact: {
      paths: REDACTED_FIELDS,
      censor: '[REDACTED]',
    },
    timestamp: pino.stdTimeFunctions.isoTime,
  };

  if (config.logPretty && config.nodeEnv === 'development') {
    options.transport = {
      target: 'pino-pretty',
      options: {
        colorize: true,
        translateTime: 'SYS:standard',
        ignore: 'pid,hostname',
      },
    };
  }

  return pino(options);
}

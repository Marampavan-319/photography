import { describe, expect, it } from 'vitest';
import { EnvValidationError, parseEnv } from '../../src/config/env';

describe('Environment configuration validation', () => {
  it('applies safe defaults in development mode', () => {
    const config = parseEnv({ NODE_ENV: 'development' });

    expect(config.nodeEnv).toBe('development');
    expect(config.isDevelopment).toBe(true);
    expect(config.isProduction).toBe(false);
    expect(config.port).toBe(4000);
    expect(config.host).toBe('0.0.0.0');
    expect(config.apiPrefix).toBe('/api/v1');
    expect(config.corsOrigins).toEqual(['http://localhost:3000']);
    expect(config.requestBodyLimit).toBe('100kb');
    expect(config.supabase.isConfigured).toBe(false);
  });

  it('parses valid explicit configuration values', () => {
    const config = parseEnv({
      NODE_ENV: 'production',
      PORT: '8080',
      CORS_ORIGINS: 'https://mindfulphoto.com, https://www.mindfulphoto.com',
      TRUST_PROXY: '1',
      RATE_LIMIT_WINDOW_MS: '60000',
      RATE_LIMIT_MAX_REQUESTS: '250',
      HEALTH_RATE_LIMIT_MAX_REQUESTS: '500',
      REQUEST_BODY_LIMIT: '256kb',
      LOG_LEVEL: 'warn',
      LOG_PRETTY: 'false',
      SHUTDOWN_TIMEOUT_MS: '15000',
    });

    expect(config.isProduction).toBe(true);
    expect(config.port).toBe(8080);
    expect(config.trustProxy).toBe(1);
    expect(config.corsOrigins).toEqual([
      'https://mindfulphoto.com',
      'https://www.mindfulphoto.com',
    ]);
    expect(config.rateLimitWindowMs).toBe(60_000);
    expect(config.rateLimitMaxRequests).toBe(250);
    expect(config.healthRateLimitMaxRequests).toBe(500);
    expect(config.requestBodyLimit).toBe('256kb');
    expect(config.logLevel).toBe('warn');
    expect(config.logPretty).toBe(false);
    expect(config.shutdownTimeoutMs).toBe(15_000);
  });

  it('requires explicit CORS_ORIGINS in production', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
      }),
    ).toThrow(EnvValidationError);
  });

  it('rejects wildcard "*" CORS origin in production', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'production',
        CORS_ORIGINS: '*',
      }),
    ).toThrow(/Wildcard "\*" origin is not permitted in production/);
  });

  it('rejects invalid CORS origin URLs or origins with paths/trailing slashes', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        CORS_ORIGINS: 'https://example.com/',
      }),
    ).toThrow(EnvValidationError);

    expect(() =>
      parseEnv({
        NODE_ENV: 'development',
        CORS_ORIGINS: 'not-a-valid-url',
      }),
    ).toThrow(EnvValidationError);
  });

  it('rejects invalid PORT and REQUEST_BODY_LIMIT values', () => {
    expect(() =>
      parseEnv({
        NODE_ENV: 'test',
        PORT: '70000',
      }),
    ).toThrow(EnvValidationError);

    expect(() =>
      parseEnv({
        NODE_ENV: 'test',
        REQUEST_BODY_LIMIT: 'invalid',
      }),
    ).toThrow(EnvValidationError);
  });

  it('rejects invalid SUPABASE_URL without leaking secret values in errors', () => {
    const fakeSecret = 'super-secret-service-role-token-12345';

    let caught: unknown;
    try {
      parseEnv({
        NODE_ENV: 'test',
        SUPABASE_URL: 'ftp://invalid.supabase.co',
        SUPABASE_SERVICE_ROLE_KEY: fakeSecret,
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(EnvValidationError);
    expect((caught as Error).message).not.toContain(fakeSecret);
  });

  it('configures Supabase with SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY without requiring a service-role key', () => {
    const config = parseEnv({
      NODE_ENV: 'test',
      SUPABASE_URL: 'https://example-project.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example_key',
    });

    expect(config.supabase.isConfigured).toBe(true);
    expect(config.supabase.url).toBe('https://example-project.supabase.co');
    expect(config.supabase.publishableKey).toBe('sb_publishable_example_key');
  });

  it('treats placeholder or partial Supabase configuration as not configured', () => {
    const placeholderConfig = parseEnv({
      NODE_ENV: 'test',
      SUPABASE_URL: 'https://your-project-ref.supabase.co',
      SUPABASE_PUBLISHABLE_KEY: 'your-supabase-publishable-key',
    });
    expect(placeholderConfig.supabase.isConfigured).toBe(false);

    const missingKeyConfig = parseEnv({
      NODE_ENV: 'test',
      SUPABASE_URL: 'https://example-project.supabase.co',
    });
    expect(missingKeyConfig.supabase.isConfigured).toBe(false);
  });
});

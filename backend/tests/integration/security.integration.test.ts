import express from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { createApp } from '../../src/app';
import { parseEnv } from '../../src/config/env';
import { createLogger } from '../../src/config/logger';
import { createErrorHandler } from '../../src/middleware/errorHandler';
import { requestIdMiddleware } from '../../src/middleware/requestId';
import { validateRequest } from '../../src/middleware/validate';
import { paginationQuerySchema, sanitizedNonEmptyString } from '../../src/schemas/common.schema';
import { asyncHandler } from '../../src/utils/asyncHandler';
import { sendSuccess } from '../../src/utils/response';

describe('Security middleware & error handling integration', () => {
  describe('CORS allowlist enforcement', () => {
    const config = parseEnv({
      NODE_ENV: 'production',
      CORS_ORIGINS: 'https://mindfulphoto.com,https://admin.mindfulphoto.com',
      LOG_LEVEL: 'silent',
    });
    const app = createApp({ config });

    it('allows requests from explicitly allowlisted origins', async () => {
      const response = await request(app)
        .get('/api/v1/health')
        .set('Origin', 'https://mindfulphoto.com');

      expect(response.status).toBe(200);
      expect(response.headers['access-control-allow-origin']).toBe('https://mindfulphoto.com');
    });

    it('blocks requests from disallowed origins with 403 CORS_ORIGIN_DENIED', async () => {
      const response = await request(app)
        .get('/api/v1/health')
        .set('Origin', 'https://attacker.example.com');

      expect(response.status).toBe(403);
      expect(response.headers['access-control-allow-origin']).toBeUndefined();
      expect(response.body).toMatchObject({
        success: false,
        error: {
          code: 'CORS_ORIGIN_DENIED',
          message: 'Origin is not permitted by CORS policy',
        },
      });
    });
  });

  describe('Rate limiting', () => {
    it('enforces health rate limits and returns 429 RATE_LIMIT_EXCEEDED', async () => {
      const config = parseEnv({
        NODE_ENV: 'test',
        HEALTH_RATE_LIMIT_MAX_REQUESTS: '2',
        RATE_LIMIT_WINDOW_MS: '60000',
      });
      const app = createApp({ config });

      const first = await request(app).get('/api/v1/health');
      const second = await request(app).get('/api/v1/health');
      const third = await request(app).get('/api/v1/health');

      expect(first.status).toBe(200);
      expect(second.status).toBe(200);
      expect(third.status).toBe(429);
      expect(third.body).toMatchObject({
        success: false,
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
        },
      });
    });

    it('enforces general API rate limits on non-health routes', async () => {
      const config = parseEnv({
        NODE_ENV: 'test',
        RATE_LIMIT_MAX_REQUESTS: '2',
        RATE_LIMIT_WINDOW_MS: '60000',
      });
      const app = createApp({ config });

      const first = await request(app).get('/api/v1/unknown-resource');
      const second = await request(app).get('/api/v1/unknown-resource');
      const third = await request(app).get('/api/v1/unknown-resource');

      expect(first.status).toBe(404);
      expect(second.status).toBe(404);
      expect(third.status).toBe(429);
      expect(third.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    });
  });

  describe('404, malformed JSON, and payload size limits', () => {
    const config = parseEnv({
      NODE_ENV: 'test',
      REQUEST_BODY_LIMIT: '1kb',
    });
    const app = createApp({ config });

    it('returns structured 404 NOT_FOUND for unknown routes', async () => {
      const response = await request(app).get('/api/v1/does-not-exist');

      expect(response.status).toBe(404);
      expect(response.body).toMatchObject({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Endpoint not found',
        },
      });
      expect(typeof response.body.error.requestId).toBe('string');
    });

    it('returns 400 BAD_REQUEST on malformed JSON payloads', async () => {
      const response = await request(app)
        .post('/api/v1/does-not-exist')
        .set('Content-Type', 'application/json')
        .send('{"broken": ');

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        success: false,
        error: {
          code: 'BAD_REQUEST',
          message: 'Malformed JSON request body',
        },
      });
    });

    it('returns 413 PAYLOAD_TOO_LARGE when JSON body exceeds REQUEST_BODY_LIMIT', async () => {
      const oversizedPayload = { data: 'x'.repeat(2048) };
      const response = await request(app)
        .post('/api/v1/does-not-exist')
        .send(oversizedPayload);

      expect(response.status).toBe(413);
      expect(response.body).toMatchObject({
        success: false,
        error: {
          code: 'PAYLOAD_TOO_LARGE',
        },
      });
    });
  });

  describe('Validation middleware and internal error masking', () => {
    const config = parseEnv({ NODE_ENV: 'test' });
    const logger = createLogger(config);
    const testApp = express();

    testApp.use(requestIdMiddleware);
    testApp.use(express.json({ limit: '10kb' }));

    testApp.post(
      '/test/validate/:id',
      validateRequest({
        params: z.object({ id: z.string().uuid() }),
        query: paginationQuerySchema,
        body: z.object({ title: sanitizedNonEmptyString(50) }),
      }),
      asyncHandler((_req, res) => {
        sendSuccess(res, res.locals.validated);
      }),
    );

    testApp.get(
      '/test/crash',
      asyncHandler(async () => {
        throw new Error('Sensitive internal connection string leaked here');
      }),
    );

    testApp.use(createErrorHandler(logger));

    it('validates params, query, and body with Express 5 and strips control chars', async () => {
      const validId = '550e8400-e29b-41d4-a716-446655440000';
      const response = await request(testApp)
        .post(`/test/validate/${validId}?page=2&limit=10`)
        .send({ title: '  Print\u0000 Edition  ' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual({
        params: { id: validId },
        query: { page: 2, limit: 10 },
        body: { title: 'Print Edition' },
      });
    });

    it('returns 422 VALIDATION_ERROR with field details on invalid input', async () => {
      const response = await request(testApp)
        .post('/test/validate/not-a-uuid?page=0')
        .send({ title: '' });

      expect(response.status).toBe(422);
      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
      expect(Array.isArray(response.body.error.details)).toBe(true);
      expect(response.body.error.details.length).toBeGreaterThanOrEqual(2);
    });

    it('masks internal unhandled errors as 500 INTERNAL_ERROR without leaking details', async () => {
      const response = await request(testApp).get('/test/crash');

      expect(response.status).toBe(500);
      expect(response.body).toMatchObject({
        success: false,
        error: {
          code: 'INTERNAL_ERROR',
          message: 'An unexpected internal error occurred',
        },
      });
      expect(JSON.stringify(response.body)).not.toContain('Sensitive internal connection string');
    });
  });
});

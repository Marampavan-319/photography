import { Writable } from 'node:stream';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import pino from 'pino';
import request from 'supertest';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { parseEnv } from '../../src/config/env';
import { REDACTED_FIELDS } from '../../src/config/logger';
import { PHOTO_STORAGE_BUCKET } from '../../src/repositories';

const { requestScopedClientRef, factoryCalls } = vi.hoisted(() => ({
  requestScopedClientRef: { current: null as SupabaseClient | null },
  factoryCalls: vi.fn<(token: string) => void>(),
}));

vi.mock('../../src/config/supabase', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/config/supabase')>();
  return {
    ...actual,
    createRequestScopedSupabaseClientFactory: () => {
      return (verifiedAccessToken: string) => {
        factoryCalls(verifiedAccessToken);
        return requestScopedClientRef.current;
      };
    },
  };
});

import { createApp } from '../../src/app';

const USER_ID = 'aaaa1111-1111-4111-8111-111111111111';
const OTHER_USER_ID = 'bbbb2222-2222-4222-8222-222222222222';

const JPEG_BYTES = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]),
  Buffer.from('RAW_JPEG_MARKER_CONTENT_DO_NOT_LOG'),
]);

const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
]);

const WEBP_BYTES = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00,
  0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);

function createConfiguredEnv(overrides: Record<string, string> = {}) {
  return parseEnv({
    NODE_ENV: 'test',
    CORS_ORIGINS: 'http://localhost:3000',
    SUPABASE_URL: 'https://example-project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_upload_test',
    ...overrides,
  });
}

function createFakeUser(): User {
  return {
    id: USER_ID,
    app_metadata: {},
    user_metadata: {},
    aud: 'authenticated',
    created_at: '2026-01-01T00:00:00.000Z',
    email: 'uploader@example.com',
  };
}

function createLogCapture() {
  const chunks: string[] = [];
  const stream = new Writable({
    write(chunk, _encoding, callback) {
      chunks.push(chunk.toString());
      callback();
    },
  });
  const logger = pino(
    {
      level: 'info',
      redact: { paths: REDACTED_FIELDS, censor: '[REDACTED]' },
    },
    stream,
  );
  return {
    logger,
    getLogs: () => chunks.join(''),
  };
}

function createCustomerAccessFrom(
  userId: string = USER_ID,
  overrides: {
    staff?: { user_id: string; active: boolean } | null;
    profile?: { id: string; active: boolean } | null;
    ambassador?: { user_id: string; active: boolean } | null;
  } = {},
) {
  return vi.fn((table: string) => {
    const data =
      table === 'photo_v2_staff'
        ? (overrides.staff ?? null)
        : table === 'photo_ambassadors'
          ? (overrides.ambassador ?? null)
          : table === 'photo_profiles'
            ? (overrides.profile === undefined ? { id: userId, active: true } : overrides.profile)
            : null;
    return {
      select: vi.fn().mockReturnValue({
        eq: vi.fn().mockReturnValue({
          maybeSingle: vi.fn().mockResolvedValue({ data, error: null }),
        }),
      }),
    };
  });
}

describe('Customer Photo Upload API (/api/v1/uploads)', () => {
  beforeEach(() => {
    requestScopedClientRef.current = null;
    factoryCalls.mockReset();
  });

  it('returns 503 when Supabase is unconfigured for upload and signed-urls endpoints', async () => {
    const config = parseEnv({
      NODE_ENV: 'test',
      CORS_ORIGINS: 'http://localhost:3000',
    });
    const app = createApp({ config, supabaseClient: null });

    const uploadRes = await request(app)
      .post('/api/v1/uploads/photos')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .attach('file', JPEG_BYTES, { filename: 'photo.jpg', contentType: 'image/jpeg' });
    expect(uploadRes.status).toBe(503);
    expect(uploadRes.body.error.code).toBe('SERVICE_UNAVAILABLE');

    const signRes = await request(app)
      .post('/api/v1/uploads/photos/signed-urls')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .send({ paths: [`${USER_ID}/550e8400-e29b-41d4-a716-446655440000.jpg`] });
    expect(signRes.status).toBe(503);
    expect(signRes.body.error.code).toBe('SERVICE_UNAVAILABLE');
  });

  it('requires authentication for upload and signed-urls endpoints', async () => {
    const config = createConfiguredEnv();
    const app = createApp({
      config,
      supabaseClient: { auth: { getUser: vi.fn() } } as unknown as SupabaseClient,
    });

    const uploadRes = await request(app)
      .post('/api/v1/uploads/photos')
      .attach('file', JPEG_BYTES, { filename: 'photo.jpg', contentType: 'image/jpeg' });
    expect(uploadRes.status).toBe(401);
    expect(uploadRes.body.error.code).toBe('UNAUTHORIZED');

    const signRes = await request(app)
      .post('/api/v1/uploads/photos/signed-urls')
      .send({ paths: [`${USER_ID}/photo.jpg`] });
    expect(signRes.status).toBe(401);
    expect(signRes.body.error.code).toBe('UNAUTHORIZED');
    expect(factoryCalls).not.toHaveBeenCalled();
  });

  it('uploads a single valid multipart image via req.supabase, ignores client paths, and never logs file buffer', async () => {
    const config = createConfiguredEnv({ LOG_LEVEL: 'info' });
    const { logger, getLogs } = createLogCapture();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const uploadMock = vi.fn(
      async (
        storagePath: string,
        _fileBody: Buffer,
        _fileOptions: { contentType: string; upsert: boolean },
      ) => ({
        data: { id: 'obj-1', path: storagePath, fullPath: `${PHOTO_STORAGE_BUCKET}/${storagePath}` },
        error: null,
      }),
    );
    const fromMock = vi.fn().mockReturnValue({ upload: uploadMock });
    requestScopedClientRef.current = {
      from: createCustomerAccessFrom(),
      storage: { from: fromMock },
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      logger,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const res = await request(app)
      .post('/api/v1/uploads/photos')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .field('path', `${OTHER_USER_ID}/spoofed.jpg`)
      .attach('file', JPEG_BYTES, { filename: 'wedding-portrait.jpg', contentType: 'image/jpeg' });

    expect(res.status).toBe(201);
    expect(factoryCalls).toHaveBeenCalledWith('verified.upload.jwt');
    expect(fromMock).toHaveBeenCalledWith(PHOTO_STORAGE_BUCKET);
    expect(uploadMock).toHaveBeenCalledTimes(1);

    const [generatedPath, uploadedBuffer, uploadOptions] = uploadMock.mock.calls[0]!;
    expect(generatedPath).toMatch(new RegExp(`^${USER_ID}/[0-9a-f-]{36}\\.jpg$`));
    expect(generatedPath).not.toContain('spoofed');
    expect(Buffer.compare(uploadedBuffer, JPEG_BYTES)).toBe(0);
    expect(uploadOptions).toEqual({ contentType: 'image/jpeg', upsert: false });

    expect(res.body).toMatchObject({
      success: true,
      data: {
        photoPath: generatedPath,
        fileName: 'wedding-portrait.jpg',
        fileSize: JPEG_BYTES.length,
        mimeType: 'image/jpeg',
      },
    });
    expect(res.body.data).not.toHaveProperty('publicUrl');
    expect(getLogs()).not.toContain('RAW_JPEG_MARKER_CONTENT_DO_NOT_LOG');
    expect(getLogs()).not.toContain('verified.upload.jwt');
  });

  it('uploads valid PNG and WebP files with preserved bytes', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const uploadMock = vi.fn(
      async (
        storagePath: string,
        _fileBody: Buffer,
        _fileOptions: { contentType: string; upsert: boolean },
      ) => ({
        data: { id: 'obj-1', path: storagePath, fullPath: `${PHOTO_STORAGE_BUCKET}/${storagePath}` },
        error: null,
      }),
    );
    requestScopedClientRef.current = {
      from: createCustomerAccessFrom(),
      storage: { from: vi.fn().mockReturnValue({ upload: uploadMock }) },
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const pngRes = await request(app)
      .post('/api/v1/uploads/photos')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .attach('photo', PNG_BYTES, { filename: 'portrait.png', contentType: 'image/png' });
    expect(pngRes.status).toBe(201);
    expect(pngRes.body.data.mimeType).toBe('image/png');
    expect(Buffer.compare(uploadMock.mock.calls[0]![1] as Buffer, PNG_BYTES)).toBe(0);

    const webpRes = await request(app)
      .post('/api/v1/uploads/photos')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .attach('file', WEBP_BYTES, { filename: 'album.webp', contentType: 'image/webp' });
    expect(webpRes.status).toBe(201);
    expect(webpRes.body.data.mimeType).toBe('image/webp');
    expect(Buffer.compare(uploadMock.mock.calls[1]![1] as Buffer, WEBP_BYTES)).toBe(0);
  });

  it('rejects missing file, multiple files, invalid magic bytes, and oversized (>5MB) files', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    const uploadMock = vi.fn();
    requestScopedClientRef.current = {
      from: createCustomerAccessFrom(),
      storage: { from: vi.fn().mockReturnValue({ upload: uploadMock }) },
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    // Missing multipart content
    const nonMultipartRes = await request(app)
      .post('/api/v1/uploads/photos')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .send({ file: 'not-multipart' });
    expect(nonMultipartRes.status).toBe(400);
    expect(nonMultipartRes.body.error.code).toBe('BAD_REQUEST');

    // Missing multipart boundary
    const missingBoundaryRes = await request(app)
      .post('/api/v1/uploads/photos')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .set('Content-Type', 'multipart/form-data')
      .send('raw-body-without-boundary');
    expect(missingBoundaryRes.status).toBe(400);
    expect(missingBoundaryRes.body.error.code).toBe('BAD_REQUEST');

    // Wrong multipart field name (rejected early by Multer fileFilter)
    const wrongFieldRes = await request(app)
      .post('/api/v1/uploads/photos')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .attach('avatar', JPEG_BYTES, { filename: 'photo.jpg', contentType: 'image/jpeg' });
    expect(wrongFieldRes.status).toBe(400);
    expect(wrongFieldRes.body.error.code).toBe('BAD_REQUEST');

    // Unsupported MIME type (rejected early by Multer fileFilter)
    const badMimeRes = await request(app)
      .post('/api/v1/uploads/photos')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .attach('file', Buffer.from('<svg></svg>'), {
        filename: 'vector.svg',
        contentType: 'image/svg+xml',
      });
    expect(badMimeRes.status).toBe(422);
    expect(badMimeRes.body.error.code).toBe('VALIDATION_ERROR');

    // Empty file (0 bytes)
    const emptyFileRes = await request(app)
      .post('/api/v1/uploads/photos')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .attach('file', Buffer.alloc(0), { filename: 'empty.jpg', contentType: 'image/jpeg' });
    expect(emptyFileRes.status).toBe(422);
    expect(emptyFileRes.body.error.code).toBe('VALIDATION_ERROR');

    // Multiple files
    const multiFileRes = await request(app)
      .post('/api/v1/uploads/photos')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .attach('file', JPEG_BYTES, { filename: 'one.jpg', contentType: 'image/jpeg' })
      .attach('file', PNG_BYTES, { filename: 'two.png', contentType: 'image/png' });
    expect(multiFileRes.status).toBe(400);

    // Invalid magic bytes
    const spoofedRes = await request(app)
      .post('/api/v1/uploads/photos')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .attach('file', Buffer.from('not-an-image'), {
        filename: 'fake.jpg',
        contentType: 'image/jpeg',
      });
    expect(spoofedRes.status).toBe(422);
    expect(spoofedRes.body.error.code).toBe('VALIDATION_ERROR');

    // Oversized (> 5 MB)
    const oversizedBuffer = Buffer.concat([JPEG_BYTES, Buffer.alloc(5 * 1024 * 1024 + 64)]);
    const oversizedRes = await request(app)
      .post('/api/v1/uploads/photos')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .attach('file', oversizedBuffer, { filename: 'huge.jpg', contentType: 'image/jpeg' });
    expect(oversizedRes.status).toBe(413);
    expect(oversizedRes.body.error.code).toBe('PAYLOAD_TOO_LARGE');

    expect(uploadMock).not.toHaveBeenCalled();
  });

  it('preserves the global 100kb JSON body limit on JSON endpoints', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    requestScopedClientRef.current = {
      from: createCustomerAccessFrom(),
      storage: { from: vi.fn() },
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const hugeJsonRes = await request(app)
      .post('/api/v1/uploads/photos/signed-urls')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .send({ paths: [`${USER_ID}/${'a'.repeat(120_000)}.jpg`] });

    expect(hugeJsonRes.status).toBe(413);
    expect(hugeJsonRes.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('generates short-lived signed URLs for owned paths and rejects paths outside user folder', async () => {
    const config = createConfiguredEnv({ UPLOAD_SIGNED_URL_TTL_SECONDS: '180' });
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const ownedPath = `${USER_ID}/550e8400-e29b-41d4-a716-446655440000.png`;
    const createSignedUrlsMock = vi.fn().mockResolvedValue({
      data: [
        {
          error: null,
          path: ownedPath,
          signedUrl: 'https://example.supabase.co/storage/v1/object/sign/photo-order-images/signed',
        },
      ],
      error: null,
    });
    const fromMock = vi.fn().mockReturnValue({ createSignedUrls: createSignedUrlsMock });
    requestScopedClientRef.current = {
      from: createCustomerAccessFrom(),
      storage: { from: fromMock },
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const foreignRes = await request(app)
      .post('/api/v1/uploads/photos/signed-urls')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .send({ paths: [`${OTHER_USER_ID}/secret.png`] });
    expect(foreignRes.status).toBe(403);
    expect(foreignRes.body.error.code).toBe('FORBIDDEN');
    expect(createSignedUrlsMock).not.toHaveBeenCalled();

    const okRes = await request(app)
      .post('/api/v1/uploads/photos/signed-urls')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .send({ paths: [ownedPath, ownedPath] });
    expect(okRes.status).toBe(200);
    expect(createSignedUrlsMock).toHaveBeenCalledWith([ownedPath], 180);
    expect(okRes.body.data.expiresIn).toBe(180);
    expect(okRes.body.data.urls[ownedPath]).toMatchObject({
      signedUrl: 'https://example.supabase.co/storage/v1/object/sign/photo-order-images/signed',
      expiresIn: 180,
    });
  });

  it('validates signed-urls request schemas, non-generated filenames, and handles partial failures', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const okPath = `${USER_ID}/550e8400-e29b-41d4-a716-446655440000.jpg`;
    const missingPath = `${USER_ID}/660e8400-e29b-41d4-a716-446655440001.png`;

    const createSignedUrlsMock = vi.fn().mockResolvedValue({
      data: [
        {
          error: null,
          path: okPath,
          signedUrl: 'https://example.supabase.co/storage/v1/object/sign/photo-order-images/ok',
        },
        {
          error: 'Object not found',
          path: missingPath,
          signedUrl: null,
        },
      ],
      error: null,
    });
    requestScopedClientRef.current = {
      from: createCustomerAccessFrom(),
      storage: { from: vi.fn().mockReturnValue({ createSignedUrls: createSignedUrlsMock }) },
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const emptyPathsRes = await request(app)
      .post('/api/v1/uploads/photos/signed-urls')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .send({ paths: [] });
    expect(emptyPathsRes.status).toBe(422);
    expect(emptyPathsRes.body.error.code).toBe('VALIDATION_ERROR');

    const extraFieldRes = await request(app)
      .post('/api/v1/uploads/photos/signed-urls')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .send({ paths: [okPath], extra: true });
    expect(extraFieldRes.status).toBe(422);
    expect(extraFieldRes.body.error.code).toBe('VALIDATION_ERROR');

    const badFilenameRes = await request(app)
      .post('/api/v1/uploads/photos/signed-urls')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .send({ paths: [`${USER_ID}/custom-name.jpg`] });
    expect(badFilenameRes.status).toBe(422);
    expect(badFilenameRes.body.error.code).toBe('VALIDATION_ERROR');
    expect(createSignedUrlsMock).not.toHaveBeenCalled();

    const partialRes = await request(app)
      .post('/api/v1/uploads/photos/signed-urls')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .send({ paths: [okPath, missingPath] });
    expect(partialRes.status).toBe(200);
    expect(partialRes.body.data.urls[okPath]).toMatchObject({
      signedUrl: 'https://example.supabase.co/storage/v1/object/sign/photo-order-images/ok',
    });
    expect(partialRes.body.data.urls[missingPath]).toEqual({
      signedUrl: null,
      error: 'Photo not found or inaccessible',
    });
  });

  it('maps Storage 403, 404, 429, and 503 errors safely without leaking internals', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    const uploadMock = vi.fn();
    const createSignedUrlsMock = vi.fn();
    requestScopedClientRef.current = {
      from: createCustomerAccessFrom(),
      storage: {
        from: vi.fn().mockReturnValue({
          upload: uploadMock,
          createSignedUrls: createSignedUrlsMock,
        }),
      },
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    for (const testCase of [
      { statusCode: 403, expectedHttp: 403, expectedCode: 'FORBIDDEN' },
      { statusCode: 429, expectedHttp: 429, expectedCode: 'RATE_LIMIT_EXCEEDED' },
      { statusCode: 503, expectedHttp: 503, expectedCode: 'SERVICE_UNAVAILABLE' },
    ]) {
      uploadMock.mockResolvedValueOnce({
        data: null,
        error: { statusCode: testCase.statusCode, message: 'internal storage.objects failure' },
      });

      const res = await request(app)
        .post('/api/v1/uploads/photos')
        .set('Authorization', 'Bearer verified.upload.jwt')
        .attach('file', JPEG_BYTES, { filename: 'photo.jpg', contentType: 'image/jpeg' });
      expect(res.status).toBe(testCase.expectedHttp);
      expect(res.body.error.code).toBe(testCase.expectedCode);
      expect(res.body.error.message).not.toContain('storage.objects');
    }

    createSignedUrlsMock.mockResolvedValueOnce({
      data: null,
      error: { statusCode: 404, message: 'internal storage.objects not found' },
    });
    const signNotFoundRes = await request(app)
      .post('/api/v1/uploads/photos/signed-urls')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .send({ paths: [`${USER_ID}/550e8400-e29b-41d4-a716-446655440000.jpg`] });
    expect(signNotFoundRes.status).toBe(404);
    expect(signNotFoundRes.body.error.code).toBe('NOT_FOUND');
    expect(signNotFoundRes.body.error.message).not.toContain('storage.objects');
  });

  it('enforces separate upload and signed-urls rate limits without cross-blocking', async () => {
    const config = createConfiguredEnv({
      RATE_LIMIT_WINDOW_MS: '60000',
      RATE_LIMIT_MAX_REQUESTS: '10',
      UPLOAD_RATE_LIMIT_MAX_REQUESTS: '2',
      SIGNED_URL_RATE_LIMIT_MAX_REQUESTS: '3',
    });
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

    const ownedPath = `${USER_ID}/550e8400-e29b-41d4-a716-446655440000.png`;
    const uploadMock = vi.fn(
      async (
        storagePath: string,
        _fileBody: Buffer,
        _fileOptions: { contentType: string; upsert: boolean },
      ) => ({
        data: { id: 'obj-1', path: storagePath, fullPath: `${PHOTO_STORAGE_BUCKET}/${storagePath}` },
        error: null,
      }),
    );
    const createSignedUrlsMock = vi.fn().mockResolvedValue({
      data: [
        {
          error: null,
          path: ownedPath,
          signedUrl: 'https://example.supabase.co/storage/v1/object/sign/photo-order-images/signed',
        },
      ],
      error: null,
    });
    requestScopedClientRef.current = {
      from: createCustomerAccessFrom(),
      storage: {
        from: vi.fn().mockReturnValue({
          upload: uploadMock,
          createSignedUrls: createSignedUrlsMock,
        }),
      },
    } as unknown as SupabaseClient;

    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    const first = await request(app)
      .post('/api/v1/uploads/photos')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .attach('file', PNG_BYTES, { filename: 'one.png', contentType: 'image/png' });
    const second = await request(app)
      .post('/api/v1/uploads/photos')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .attach('file', PNG_BYTES, { filename: 'two.png', contentType: 'image/png' });
    const third = await request(app)
      .post('/api/v1/uploads/photos')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .attach('file', PNG_BYTES, { filename: 'three.png', contentType: 'image/png' });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(third.status).toBe(429);
    expect(third.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(uploadMock).toHaveBeenCalledTimes(2);

    // Exhausting upload limit must not block signed-urls endpoint
    const sign1 = await request(app)
      .post('/api/v1/uploads/photos/signed-urls')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .send({ paths: [ownedPath] });
    const sign2 = await request(app)
      .post('/api/v1/uploads/photos/signed-urls')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .send({ paths: [ownedPath] });
    const sign3 = await request(app)
      .post('/api/v1/uploads/photos/signed-urls')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .send({ paths: [ownedPath] });
    const sign4 = await request(app)
      .post('/api/v1/uploads/photos/signed-urls')
      .set('Authorization', 'Bearer verified.upload.jwt')
      .send({ paths: [ownedPath] });

    expect(sign1.status).toBe(200);
    expect(sign2.status).toBe(200);
    expect(sign3.status).toBe(200);
    expect(sign4.status).toBe(429);
    expect(sign4.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    expect(createSignedUrlsMock).toHaveBeenCalledTimes(3);
  });

  it('rejects inactive accounts, ambassadors, and staff before buffering or generating signed URLs', async () => {
    const config = createConfiguredEnv();
    const user = createFakeUser();
    const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
    const uploadMock = vi.fn();
    const app = createApp({
      config,
      supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
    });

    // Ambassador denied on customer upload route
    requestScopedClientRef.current = {
      from: createCustomerAccessFrom(user.id, {
        ambassador: { user_id: user.id, active: true },
      }),
      storage: { from: vi.fn().mockReturnValue({ upload: uploadMock }) },
    } as unknown as SupabaseClient;
    const ambUploadRes = await request(app)
      .post('/api/v1/uploads/photos')
      .set('Authorization', 'Bearer verified.ambassador.jwt')
      .attach('file', JPEG_BYTES, { filename: 'photo.jpg', contentType: 'image/jpeg' });
    expect(ambUploadRes.status).toBe(403);
    expect(ambUploadRes.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');
    expect(uploadMock).not.toHaveBeenCalled();

    // Inactive customer denied
    requestScopedClientRef.current = {
      from: createCustomerAccessFrom(user.id, {
        profile: { id: user.id, active: false },
      }),
      storage: { from: vi.fn() },
    } as unknown as SupabaseClient;
    const inactiveSignRes = await request(app)
      .post('/api/v1/uploads/photos/signed-urls')
      .set('Authorization', 'Bearer verified.inactive.jwt')
      .send({ paths: [`${USER_ID}/550e8400-e29b-41d4-a716-446655440000.jpg`] });
    expect(inactiveSignRes.status).toBe(403);
    expect(inactiveSignRes.body.error.code).toBe('ACCOUNT_INACTIVE');
  });

  describe('DELETE /api/v1/uploads/photos', () => {
    const ownedPath1 = `${USER_ID}/550e8400-e29b-41d4-a716-446655440000.jpg`;
    const ownedPath2 = `${USER_ID}/660e8400-e29b-41d4-a716-446655440001.png`;

    it('rejects unauthenticated requests, ambassadors, staff, and inactive customers', async () => {
      const config = createConfiguredEnv();
      const user = createFakeUser();
      const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });
      const removeMock = vi.fn();

      const app = createApp({
        config,
        supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
      });

      const unauthRes = await request(app)
        .delete('/api/v1/uploads/photos')
        .send({ paths: [ownedPath1] });
      expect(unauthRes.status).toBe(401);
      expect(unauthRes.body.error.code).toBe('UNAUTHORIZED');
      expect(factoryCalls).not.toHaveBeenCalled();

      requestScopedClientRef.current = {
        from: createCustomerAccessFrom(user.id, {
          ambassador: { user_id: user.id, active: true },
        }),
        storage: { from: vi.fn().mockReturnValue({ remove: removeMock }) },
      } as unknown as SupabaseClient;
      const ambRes = await request(app)
        .delete('/api/v1/uploads/photos')
        .set('Authorization', 'Bearer verified.ambassador.jwt')
        .send({ paths: [ownedPath1] });
      expect(ambRes.status).toBe(403);
      expect(ambRes.body.error.code).toBe('INSUFFICIENT_PERMISSIONS');

      requestScopedClientRef.current = {
        from: createCustomerAccessFrom(user.id, {
          staff: { user_id: user.id, active: true },
        }),
        storage: { from: vi.fn().mockReturnValue({ remove: removeMock }) },
      } as unknown as SupabaseClient;
      const staffRes = await request(app)
        .delete('/api/v1/uploads/photos')
        .set('Authorization', 'Bearer verified.staff.jwt')
        .send({ paths: [ownedPath1] });
      expect(staffRes.status).toBe(403);
      expect(staffRes.body.error.code).toBe('FORBIDDEN');

      requestScopedClientRef.current = {
        from: createCustomerAccessFrom(user.id, {
          profile: { id: user.id, active: false },
        }),
        storage: { from: vi.fn().mockReturnValue({ remove: removeMock }) },
      } as unknown as SupabaseClient;
      const inactiveRes = await request(app)
        .delete('/api/v1/uploads/photos')
        .set('Authorization', 'Bearer verified.inactive.jwt')
        .send({ paths: [ownedPath1] });
      expect(inactiveRes.status).toBe(403);
      expect(inactiveRes.body.error.code).toBe('ACCOUNT_INACTIVE');
      expect(removeMock).not.toHaveBeenCalled();
    });

    it('deletes confirmed unattached owned photos using request-scoped client', async () => {
      const config = createConfiguredEnv();
      const user = createFakeUser();
      const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

      const inMock = vi.fn().mockResolvedValue({ data: [], error: null });
      const existsMock = vi.fn().mockResolvedValue({ data: true, error: null });
      const removeMock = vi.fn().mockResolvedValue({
        data: [{ name: ownedPath1 }, { name: ownedPath2 }],
        error: null,
      });

      const baseFrom = createCustomerAccessFrom();
      const scopedFrom = vi.fn((table: string) => {
        if (table === 'photo_order_items') {
          return { select: vi.fn().mockReturnValue({ in: inMock }) };
        }
        return baseFrom(table);
      });

      requestScopedClientRef.current = {
        from: scopedFrom,
        storage: {
          from: vi.fn().mockReturnValue({ exists: existsMock, remove: removeMock }),
        },
      } as unknown as SupabaseClient;

      const app = createApp({
        config,
        supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
      });

      const res = await request(app)
        .delete('/api/v1/uploads/photos')
        .set('Authorization', 'Bearer verified.delete.jwt')
        .send({ paths: [ownedPath1, ownedPath2, ownedPath1] });

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual({
        deletedPaths: [ownedPath1, ownedPath2],
        deletedCount: 2,
      });
      expect(inMock).toHaveBeenCalledWith('photo_path', [ownedPath1, ownedPath2]);
      expect(existsMock).toHaveBeenCalledTimes(2);
      expect(removeMock).toHaveBeenCalledWith([ownedPath1, ownedPath2]);
      expect(factoryCalls).toHaveBeenCalledWith('verified.delete.jwt');
    });

    it('enforces batch limit, path traversal/cross-user rejection, attachment conflicts, missing objects, and safe error mapping', async () => {
      const config = createConfiguredEnv();
      const user = createFakeUser();
      const getUser = vi.fn().mockResolvedValue({ data: { user }, error: null });

      const inMock = vi
        .fn()
        .mockResolvedValueOnce({ data: [{ photo_path: ownedPath1 }], error: null })
        .mockResolvedValueOnce({ data: [], error: null })
        .mockResolvedValueOnce({ data: [], error: null })
        .mockResolvedValueOnce({ data: [], error: null });
      const existsMock = vi
        .fn()
        .mockResolvedValueOnce({ data: false, error: null })
        .mockResolvedValueOnce({ data: true, error: null })
        .mockResolvedValueOnce({ data: true, error: null });
      const removeMock = vi
        .fn()
        .mockResolvedValueOnce({
          data: null,
          error: { statusCode: 403, message: 'storage.objects delete policy violation' },
        })
        .mockRejectedValueOnce(new Error('unexpected network failure on storage.objects'));

      const baseFrom = createCustomerAccessFrom();
      requestScopedClientRef.current = {
        from: vi.fn((table: string) => {
          if (table === 'photo_order_items') {
            return { select: vi.fn().mockReturnValue({ in: inMock }) };
          }
          return baseFrom(table);
        }),
        storage: {
          from: vi.fn().mockReturnValue({ exists: existsMock, remove: removeMock }),
        },
      } as unknown as SupabaseClient;

      const app = createApp({
        config,
        supabaseClient: { auth: { getUser } } as unknown as SupabaseClient,
      });

      // Empty & > 20 paths rejected (422)
      const emptyRes = await request(app)
        .delete('/api/v1/uploads/photos')
        .set('Authorization', 'Bearer verified.delete.jwt')
        .send({ paths: [] });
      expect(emptyRes.status).toBe(422);

      const tooManyPaths = Array.from(
        { length: 21 },
        (_, i) => `${USER_ID}/550e8400-e29b-41d4-a716-4466554400${String(i).padStart(2, '0')}.jpg`,
      );
      const batchRes = await request(app)
        .delete('/api/v1/uploads/photos')
        .set('Authorization', 'Bearer verified.delete.jwt')
        .send({ paths: tooManyPaths });
      expect(batchRes.status).toBe(422);
      expect(batchRes.body.error.code).toBe('VALIDATION_ERROR');

      // Cross-user, bucket-prefixed, and traversal rejected (403)
      for (const forbiddenPath of [
        `${OTHER_USER_ID}/550e8400-e29b-41d4-a716-446655440000.jpg`,
        `${USER_ID}/../${OTHER_USER_ID}/550e8400-e29b-41d4-a716-446655440000.jpg`,
        `${PHOTO_STORAGE_BUCKET}/${ownedPath1}`,
      ]) {
        const forbiddenRes = await request(app)
          .delete('/api/v1/uploads/photos')
          .set('Authorization', 'Bearer verified.delete.jwt')
          .send({ paths: [forbiddenPath] });
        expect(forbiddenRes.status).toBe(403);
        expect(forbiddenRes.body.error.code).toBe('FORBIDDEN');
      }

      // Malformed owned path rejected (422)
      const malformedRes = await request(app)
        .delete('/api/v1/uploads/photos')
        .set('Authorization', 'Bearer verified.delete.jwt')
        .send({ paths: [`${USER_ID}/not-a-uuid.jpg`] });
      expect(malformedRes.status).toBe(422);

      expect(removeMock).not.toHaveBeenCalled();

      // Order-attached photo rejected with 409 CONFLICT without calling Storage remove
      const attachedRes = await request(app)
        .delete('/api/v1/uploads/photos')
        .set('Authorization', 'Bearer verified.delete.jwt')
        .send({ paths: [ownedPath1] });
      expect(attachedRes.status).toBe(409);
      expect(attachedRes.body.error.code).toBe('CONFLICT');
      expect(removeMock).not.toHaveBeenCalled();

      // Missing Storage object rejected with 404 NOT_FOUND without calling Storage remove
      const missingRes = await request(app)
        .delete('/api/v1/uploads/photos')
        .set('Authorization', 'Bearer verified.delete.jwt')
        .send({ paths: [ownedPath1] });
      expect(missingRes.status).toBe(404);
      expect(missingRes.body.error.code).toBe('NOT_FOUND');
      expect(removeMock).not.toHaveBeenCalled();

      // Storage 403 error masked safely
      const permRes = await request(app)
        .delete('/api/v1/uploads/photos')
        .set('Authorization', 'Bearer verified.delete.jwt')
        .send({ paths: [ownedPath1] });
      expect(permRes.status).toBe(403);
      expect(permRes.body.error.code).toBe('FORBIDDEN');
      expect(JSON.stringify(permRes.body)).not.toContain('storage.objects');

      // Unexpected Storage error returns 503 safely
      const errRes = await request(app)
        .delete('/api/v1/uploads/photos')
        .set('Authorization', 'Bearer verified.delete.jwt')
        .send({ paths: [ownedPath1] });
      expect(errRes.status).toBe(503);
      expect(errRes.body.error.code).toBe('SERVICE_UNAVAILABLE');
      expect(JSON.stringify(errRes.body)).not.toContain('storage.objects');
    });

    it('preserves file buffer while Storage upload is running on disconnect and releases it after settlement', async () => {
      const { EventEmitter } = await import('node:events');
      const { createUploadsController } = await import('../../src/controllers/uploads.controller');
      const { releaseRequestFileBuffers } = await import('../../src/middleware/uploadPhoto');

      const originalBytes = Buffer.from([
        0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48,
        0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02, 0x00, 0x00,
        0x00, 0x90, 0x77, 0x53, 0xde,
      ]);
      const file = {
        fieldname: 'file',
        originalname: 'disconnect-test.png',
        encoding: '7bit',
        mimetype: 'image/png',
        size: originalBytes.length,
        buffer: Buffer.from(originalBytes),
      } as Express.Multer.File;

      const emitter = new EventEmitter();
      const req = {
        user: { id: USER_ID },
        file,
        files: [file],
        supabase: {
          storage: {
            from: vi.fn().mockReturnValue({
              upload: vi.fn().mockImplementation(async (_path: string, buf: Buffer) => {
                // Simulate premature client disconnect before Storage upload finishes
                emitter.emit('close');
                // Buffer must still be intact while upload is in flight
                expect(file.buffer.length).toBe(originalBytes.length);
                expect(buf.equals(originalBytes)).toBe(true);
                return { data: { path: _path }, error: null };
              }),
            }),
          },
        },
      } as unknown as import('express').Request;

      const res = Object.assign(emitter, {
        writableEnded: false,
        req: { requestId: 'req-disconnect-test' },
        status: vi.fn().mockReturnThis(),
        json: vi.fn().mockReturnThis(),
      }) as unknown as import('express').Response;

      res.once('close', () => {
        if (res.writableEnded) {
          releaseRequestFileBuffers(req);
        }
      });

      const controller = createUploadsController(300);
      await controller.uploadPhoto(req, res);

      // After upload settles, buffer is released for GC even though finish never fired
      expect(file.buffer.length).toBe(0);
    });
  });
});

import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { PHOTO_STORAGE_BUCKET } from '../../src/repositories';
import {
  deleteCustomerPhotos,
  generateCustomerPhotoSignedUrls,
  uploadCustomerPhoto,
} from '../../src/services/uploads.service';
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
  ValidationError,
} from '../../src/utils/AppError';
import { MAX_PHOTO_UPLOAD_BYTES } from '../../src/utils/imageValidation';

const USER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_USER_ID = '99999999-9999-4999-8999-999999999999';

const JPEG_HEADER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
const PNG_HEADER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
]);
const WEBP_HEADER = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00,
  0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);

describe('Uploads service', () => {
  describe('uploadCustomerPhoto', () => {
    it('uploads original JPEG, PNG, and WebP bytes with server-generated path and upsert: false', async () => {
      const cases = [
        {
          originalname: '../../evil-path/portrait.JPG',
          mimetype: 'image/jpeg',
          buffer: JPEG_HEADER,
          expectedMime: 'image/jpeg',
          expectedExt: 'jpg',
          expectedName: 'portrait.JPG',
        },
        {
          originalname: 'family.png',
          mimetype: 'image/png',
          buffer: PNG_HEADER,
          expectedMime: 'image/png',
          expectedExt: 'png',
          expectedName: 'family.png',
        },
        {
          originalname: 'album.webp',
          mimetype: 'image/webp',
          buffer: WEBP_HEADER,
          expectedMime: 'image/webp',
          expectedExt: 'webp',
          expectedName: 'album.webp',
        },
      ];

      for (const testCase of cases) {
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
        const client = { storage: { from: fromMock } } as unknown as SupabaseClient;

        const result = await uploadCustomerPhoto(client, USER_ID, {
          originalname: testCase.originalname,
          mimetype: testCase.mimetype,
          buffer: testCase.buffer,
        });

        expect(fromMock).toHaveBeenCalledWith(PHOTO_STORAGE_BUCKET);
        expect(uploadMock).toHaveBeenCalledTimes(1);
        const [generatedPath, uploadedBuffer, uploadOptions] = uploadMock.mock.calls[0]!;
        expect(generatedPath).toMatch(
          new RegExp(`^${USER_ID}/[0-9a-f-]{36}\\.${testCase.expectedExt}$`),
        );
        expect(uploadedBuffer).toBe(testCase.buffer);
        expect(uploadOptions).toEqual({
          contentType: testCase.expectedMime,
          upsert: false,
        });
        expect(result).toEqual({
          photoPath: generatedPath,
          fileName: testCase.expectedName,
          fileSize: testCase.buffer.length,
          mimeType: testCase.expectedMime,
        });
        expect(result).not.toHaveProperty('publicUrl');
        expect(result).not.toHaveProperty('fullPath');
      }
    });

    it('rejects empty, oversized, spoofed signature, and mismatched MIME/extension files', async () => {
      const uploadMock = vi.fn();
      const client = {
        storage: { from: vi.fn().mockReturnValue({ upload: uploadMock }) },
      } as unknown as SupabaseClient;

      await expect(
        uploadCustomerPhoto(client, USER_ID, {
          originalname: 'empty.jpg',
          mimetype: 'image/jpeg',
          buffer: Buffer.alloc(0),
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      let oversizedErr: unknown;
      try {
        await uploadCustomerPhoto(client, USER_ID, {
          originalname: 'huge.jpg',
          mimetype: 'image/jpeg',
          buffer: Buffer.concat([JPEG_HEADER, Buffer.alloc(MAX_PHOTO_UPLOAD_BYTES)]),
        });
      } catch (err) {
        oversizedErr = err;
      }
      expect(oversizedErr).toBeInstanceOf(AppError);
      expect((oversizedErr as AppError).statusCode).toBe(413);

      // Text / SVG disguised as JPEG
      await expect(
        uploadCustomerPhoto(client, USER_ID, {
          originalname: 'fake.jpg',
          mimetype: 'image/jpeg',
          buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      // JPEG with invalid marker (0xFF 0xD8 0xFF 0x00)
      await expect(
        uploadCustomerPhoto(client, USER_ID, {
          originalname: 'bad-marker.jpg',
          mimetype: 'image/jpeg',
          buffer: Buffer.from([0xff, 0xd8, 0xff, 0x00, 0x10, 0x20]),
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      // PNG signature missing IHDR chunk
      await expect(
        uploadCustomerPhoto(client, USER_ID, {
          originalname: 'missing-ihdr.png',
          mimetype: 'image/png',
          buffer: Buffer.from([
            0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
            0x00, 0x00, 0x00, 0x0d, 0x4e, 0x4f, 0x50, 0x45,
            0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
          ]),
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      // WebP RIFF container missing VP8/VP8L/VP8X chunk
      await expect(
        uploadCustomerPhoto(client, USER_ID, {
          originalname: 'missing-vp8.webp',
          mimetype: 'image/webp',
          buffer: Buffer.from('RIFF\x24\x00\x00\x00WEBPTEXT', 'latin1'),
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      // PNG bytes with .jpg extension & image/jpeg MIME
      await expect(
        uploadCustomerPhoto(client, USER_ID, {
          originalname: 'mismatched.jpg',
          mimetype: 'image/jpeg',
          buffer: PNG_HEADER,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      // Unsupported MIME
      await expect(
        uploadCustomerPhoto(client, USER_ID, {
          originalname: 'photo.jpg',
          mimetype: 'image/svg+xml',
          buffer: JPEG_HEADER,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      expect(uploadMock).not.toHaveBeenCalled();
    });

    it('sanitizes returned fileName safely without modifying raw image bytes', async () => {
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
      const client = {
        storage: { from: vi.fn().mockReturnValue({ upload: uploadMock }) },
      } as unknown as SupabaseClient;

      const rawCopy = Buffer.from(JPEG_HEADER);
      const result = await uploadCustomerPhoto(client, USER_ID, {
        originalname: '..\\..\\..my*photo:name??!!.jpg',
        mimetype: 'image/jpeg',
        buffer: JPEG_HEADER,
      });

      expect(result.fileName).toBe('my_photo_name_.jpg');
      expect(Buffer.compare(uploadMock.mock.calls[0]![1] as Buffer, rawCopy)).toBe(0);
    });

    it('maps Storage failures safely without leaking bucket URLs or internal error details', async () => {
      const statusCases: Array<{
        error: { statusCode?: number; status?: number; message: string };
        expectedStatus: number;
      }> = [
        {
          error: { statusCode: 403, message: 'new row violates row-level security policy on storage.objects' },
          expectedStatus: 403,
        },
        {
          error: { status: 404, message: 'Bucket or object not found in storage.objects' },
          expectedStatus: 404,
        },
        {
          error: { statusCode: 429, message: 'Storage quota rate limit exceeded for tenant' },
          expectedStatus: 429,
        },
        {
          error: { statusCode: 422, message: 'Unsupported transform parameter' },
          expectedStatus: 422,
        },
        {
          error: { message: 'Unexpected internal error: invalid state in backend cluster' },
          expectedStatus: 503,
        },
      ];

      for (const testCase of statusCases) {
        const uploadMock = vi.fn().mockResolvedValue({
          data: null,
          error: testCase.error,
        });
        const client = {
          storage: { from: vi.fn().mockReturnValue({ upload: uploadMock }) },
        } as unknown as SupabaseClient;

        let caught: unknown;
        try {
          await uploadCustomerPhoto(client, USER_ID, {
            originalname: 'photo.jpg',
            mimetype: 'image/jpeg',
            buffer: JPEG_HEADER,
          });
        } catch (err) {
          caught = err;
        }

        expect(caught).toBeInstanceOf(AppError);
        expect((caught as AppError).statusCode).toBe(testCase.expectedStatus);
        expect((caught as Error).message).not.toContain('storage.objects');
        expect((caught as Error).message).not.toContain('backend cluster');
      }

      const rejectingClient = {
        storage: {
          from: vi.fn().mockReturnValue({
            upload: vi.fn().mockRejectedValue(new Error('ECONNRESET')),
          }),
        },
      } as unknown as SupabaseClient;

      await expect(
        uploadCustomerPhoto(rejectingClient, USER_ID, {
          originalname: 'photo.jpg',
          mimetype: 'image/jpeg',
          buffer: JPEG_HEADER,
        }),
      ).rejects.toBeInstanceOf(ServiceUnavailableError);
    });
  });

  describe('generateCustomerPhotoSignedUrls', () => {
    it('rejects paths outside the authenticated user folder and non-generated filename formats', async () => {
      const createSignedUrlsMock = vi.fn();
      const client = {
        storage: { from: vi.fn().mockReturnValue({ createSignedUrls: createSignedUrlsMock }) },
      } as unknown as SupabaseClient;

      for (const badPath of [
        `${OTHER_USER_ID}/550e8400-e29b-41d4-a716-446655440000.jpg`,
        `${USER_ID}/../${OTHER_USER_ID}/550e8400-e29b-41d4-a716-446655440000.jpg`,
        `${USER_ID}/%2e%2e/secret.jpg`,
        `${USER_ID}\\photo.jpg`,
        `${USER_ID}/photo.jpg?download=true`,
        'photo.jpg',
        `${USER_ID}/`,
      ]) {
        await expect(
          generateCustomerPhotoSignedUrls(client, USER_ID, [badPath], 300),
        ).rejects.toBeInstanceOf(ForbiddenError);
      }

      for (const badOwnedFilename of [
        `${USER_ID}/arbitrary.jpg`,
        `${USER_ID}/nested/550e8400-e29b-41d4-a716-446655440000.jpg`,
        `${USER_ID}/550e8400-e29b-41d4-a716-446655440000.txt`,
      ]) {
        await expect(
          generateCustomerPhotoSignedUrls(client, USER_ID, [badOwnedFilename], 300),
        ).rejects.toBeInstanceOf(ValidationError);
      }

      expect(createSignedUrlsMock).not.toHaveBeenCalled();
    });

    it('computes expiresAt before Storage request and ignores relative or invalid signed URLs', async () => {
      const ownedOkPath = `${USER_ID}/550e8400-e29b-41d4-a716-446655440000.jpg`;
      const ownedRelativePath = `${USER_ID}/660e8400-e29b-41d4-a716-446655440001.png`;
      const createSignedUrlsMock = vi.fn().mockImplementation(async () => {
        await new Promise((resolve) => setTimeout(resolve, 35));
        return {
          data: [
            {
              error: null,
              path: ownedOkPath,
              signedUrl: 'https://example.supabase.co/storage/v1/object/sign/photo-order-images/token',
            },
            {
              error: null,
              path: ownedRelativePath,
              signedURL: '/object/sign/photo-order-images/relative-only',
            },
          ],
          error: null,
        };
      });
      const fromMock = vi.fn().mockReturnValue({ createSignedUrls: createSignedUrlsMock });
      const client = { storage: { from: fromMock } } as unknown as SupabaseClient;

      const beforeMs = Date.now();
      const result = await generateCustomerPhotoSignedUrls(
        client,
        USER_ID,
        [ownedOkPath, ownedRelativePath],
        300,
      );
      const afterMs = Date.now();
      const expiresAtMs = Date.parse(result.expiresAt);

      expect(fromMock).toHaveBeenCalledWith(PHOTO_STORAGE_BUCKET);
      expect(createSignedUrlsMock).toHaveBeenCalledWith([ownedOkPath, ownedRelativePath], 300);
      expect(result.expiresIn).toBe(300);
      expect(expiresAtMs).toBeGreaterThanOrEqual(beforeMs + 300 * 1000);
      expect(expiresAtMs).toBeLessThan(afterMs + 300 * 1000 - 15);
      expect(result.urls[ownedOkPath]).toEqual({
        signedUrl: 'https://example.supabase.co/storage/v1/object/sign/photo-order-images/token',
        expiresIn: 300,
        expiresAt: result.expiresAt,
      });
      expect(result.urls[ownedRelativePath]).toEqual({
        signedUrl: null,
        error: 'Photo not found or inaccessible',
      });
    });

    it('maps Storage 404 errors during signed URL generation', async () => {
      const ownedPath = `${USER_ID}/550e8400-e29b-41d4-a716-446655440000.jpg`;
      const createSignedUrlsMock = vi.fn().mockResolvedValue({
        data: null,
        error: { statusCode: 404, message: 'Object not found in storage.objects' },
      });
      const client = {
        storage: { from: vi.fn().mockReturnValue({ createSignedUrls: createSignedUrlsMock }) },
      } as unknown as SupabaseClient;

      await expect(
        generateCustomerPhotoSignedUrls(client, USER_ID, [ownedPath], 300),
      ).rejects.toBeInstanceOf(NotFoundError);
    });
  });

  describe('deleteCustomerPhotos', () => {
    const ownedPath1 = `${USER_ID}/550e8400-e29b-41d4-a716-446655440000.jpg`;
    const ownedPath2 = `${USER_ID}/660e8400-e29b-41d4-a716-446655440001.png`;

    it('rejects cross-user, traversal, bucket-prefixed, and non-generated paths before checking DB or Storage', async () => {
      const fromDb = vi.fn();
      const existsMock = vi.fn();
      const removeMock = vi.fn();
      const client = {
        from: fromDb,
        storage: { from: vi.fn().mockReturnValue({ exists: existsMock, remove: removeMock }) },
      } as unknown as SupabaseClient;

      for (const badPath of [
        `${OTHER_USER_ID}/550e8400-e29b-41d4-a716-446655440000.jpg`,
        `${USER_ID}/../${OTHER_USER_ID}/550e8400-e29b-41d4-a716-446655440000.jpg`,
        `${USER_ID}/%2e%2e/secret.jpg`,
        `${PHOTO_STORAGE_BUCKET}/${ownedPath1}`,
        `${USER_ID}\\550e8400-e29b-41d4-a716-446655440000.jpg`,
      ]) {
        await expect(deleteCustomerPhotos(client, USER_ID, [badPath])).rejects.toBeInstanceOf(
          ForbiddenError,
        );
      }

      for (const badOwned of [
        `${USER_ID}/arbitrary.jpg`,
        `${USER_ID}/sub/550e8400-e29b-41d4-a716-446655440000.jpg`,
      ]) {
        await expect(deleteCustomerPhotos(client, USER_ID, [badOwned])).rejects.toBeInstanceOf(
          ValidationError,
        );
      }

      expect(fromDb).not.toHaveBeenCalled();
      expect(existsMock).not.toHaveBeenCalled();
      expect(removeMock).not.toHaveBeenCalled();
    });

    it('refuses deletion with 409 ConflictError when any photo is attached to photo_order_items', async () => {
      const inMock = vi.fn().mockResolvedValue({
        data: [{ photo_path: ownedPath1 }],
        error: null,
      });
      const selectMock = vi.fn().mockReturnValue({ in: inMock });
      const existsMock = vi.fn();
      const removeMock = vi.fn();

      const client = {
        from: vi.fn().mockReturnValue({ select: selectMock }),
        storage: { from: vi.fn().mockReturnValue({ exists: existsMock, remove: removeMock }) },
      } as unknown as SupabaseClient;

      await expect(
        deleteCustomerPhotos(client, USER_ID, [ownedPath1, ownedPath2]),
      ).rejects.toBeInstanceOf(ConflictError);

      expect(inMock).toHaveBeenCalledWith('photo_path', [ownedPath1, ownedPath2]);
      expect(existsMock).not.toHaveBeenCalled();
      expect(removeMock).not.toHaveBeenCalled();
    });

    it('refuses deletion with 404 NotFoundError when any photo does not exist in Storage', async () => {
      const inMock = vi.fn().mockResolvedValue({ data: [], error: null });
      const existsMock = vi
        .fn()
        .mockResolvedValueOnce({ data: true, error: null })
        .mockResolvedValueOnce({ data: false, error: null });
      const removeMock = vi.fn();

      const client = {
        from: vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ in: inMock }) }),
        storage: { from: vi.fn().mockReturnValue({ exists: existsMock, remove: removeMock }) },
      } as unknown as SupabaseClient;

      await expect(
        deleteCustomerPhotos(client, USER_ID, [ownedPath1, ownedPath2]),
      ).rejects.toBeInstanceOf(NotFoundError);

      expect(removeMock).not.toHaveBeenCalled();
    });

    it('deletes confirmed unattached existing photos and catches silent RLS removal omissions', async () => {
      const inMock = vi.fn().mockResolvedValue({ data: [], error: null });
      const existsMock = vi.fn().mockResolvedValue({ data: true, error: null });
      const removeMock = vi
        .fn()
        .mockResolvedValueOnce({
          data: [{ name: ownedPath1 }, { name: ownedPath2 }],
          error: null,
        })
        .mockResolvedValueOnce({
          data: [{ name: ownedPath1 }],
          error: null,
        });

      const client = {
        from: vi.fn().mockReturnValue({ select: vi.fn().mockReturnValue({ in: inMock }) }),
        storage: { from: vi.fn().mockReturnValue({ exists: existsMock, remove: removeMock }) },
      } as unknown as SupabaseClient;

      const okRes = await deleteCustomerPhotos(client, USER_ID, [ownedPath1, ownedPath2]);
      expect(okRes).toEqual({
        deletedPaths: [ownedPath1, ownedPath2],
        deletedCount: 2,
      });
      expect(removeMock).toHaveBeenNthCalledWith(1, [ownedPath1, ownedPath2]);

      await expect(
        deleteCustomerPhotos(client, USER_ID, [ownedPath1, ownedPath2]),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('maps Storage permission and DB attachment lookup errors safely', async () => {
      const clientPermDb = {
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockResolvedValue({
              data: null,
              error: { code: '42501', message: 'permission denied for table photo_order_items' },
            }),
          }),
        }),
        storage: { from: vi.fn() },
      } as unknown as SupabaseClient;

      let dbErr: unknown;
      try {
        await deleteCustomerPhotos(clientPermDb, USER_ID, [ownedPath1]);
      } catch (err) {
        dbErr = err;
      }
      expect(dbErr).toBeInstanceOf(ForbiddenError);
      expect((dbErr as Error).message).not.toContain('photo_order_items');

      const clientPermStorage = {
        from: vi.fn().mockReturnValue({
          select: vi.fn().mockReturnValue({
            in: vi.fn().mockResolvedValue({ data: [], error: null }),
          }),
        }),
        storage: {
          from: vi.fn().mockReturnValue({
            exists: vi.fn().mockResolvedValue({ data: true, error: null }),
            remove: vi.fn().mockResolvedValue({
              data: null,
              error: { statusCode: 403, message: 'violates storage.objects delete policy' },
            }),
          }),
        },
      } as unknown as SupabaseClient;

      let storageErr: unknown;
      try {
        await deleteCustomerPhotos(clientPermStorage, USER_ID, [ownedPath1]);
      } catch (err) {
        storageErr = err;
      }
      expect(storageErr).toBeInstanceOf(ForbiddenError);
      expect((storageErr as Error).message).not.toContain('storage.objects');
    });
  });
});

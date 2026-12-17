import type { SupabaseClient } from '@supabase/supabase-js';
import { ERROR_CODES, HTTP_STATUS } from '../constants/http';
import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
  UnauthorizedError,
  ValidationError,
} from '../utils/AppError';

export const PHOTO_STORAGE_BUCKET = 'photo-order-images';

interface StorageErrorLike {
  message?: string;
  status?: number;
  statusCode?: string | number;
}

export interface SignedUrlItemResult {
  signedUrl: string | null;
  error?: string;
}

function mapStorageError(error: StorageErrorLike, fallbackMessage: string): AppError {
  const status = Number(error.statusCode ?? error.status ?? 0);

  switch (status) {
    case 401:
      return new UnauthorizedError('Authentication required');
    case 403:
      return new ForbiddenError('You do not have permission to access this storage resource');
    case 404:
      return new NotFoundError('Requested storage resource was not found');
    case 409:
      return new ConflictError('A file already exists at the generated storage path');
    case 413:
      return new AppError({
        statusCode: HTTP_STATUS.PAYLOAD_TOO_LARGE,
        code: ERROR_CODES.PAYLOAD_TOO_LARGE,
        message: 'Uploaded photo exceeds the 5 MB size limit',
      });
    case 422:
      return new ValidationError('Storage rejected the photo due to invalid file or parameters');
    case 429:
      return new AppError({
        statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
        code: ERROR_CODES.RATE_LIMIT_EXCEEDED,
        message: 'Storage rate limit exceeded. Please try again later.',
      });
    case 400:
      return new BadRequestError('Storage rejected the file request');
    default:
      break;
  }

  const messageLower = (error.message ?? '').toLowerCase();

  if (messageLower.includes('unauthorized') || messageLower.includes('jwt')) {
    return new UnauthorizedError('Authentication required');
  }
  if (messageLower.includes('row-level security') || messageLower.includes('permission denied')) {
    return new ForbiddenError('You do not have permission to access this storage resource');
  }
  if (messageLower.includes('not found')) {
    return new NotFoundError('Requested storage resource was not found');
  }
  if (messageLower.includes('already exists') || messageLower.includes('duplicate')) {
    return new ConflictError('A file already exists at the generated storage path');
  }
  if (messageLower.includes('payload too large') || messageLower.includes('maximum size')) {
    return new AppError({
      statusCode: HTTP_STATUS.PAYLOAD_TOO_LARGE,
      code: ERROR_CODES.PAYLOAD_TOO_LARGE,
      message: 'Uploaded photo exceeds the 5 MB size limit',
    });
  }
  if (messageLower.includes('too many requests') || messageLower.includes('rate limit')) {
    return new AppError({
      statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
      code: ERROR_CODES.RATE_LIMIT_EXCEEDED,
      message: 'Storage rate limit exceeded. Please try again later.',
    });
  }
  if (messageLower.includes('mime')) {
    return new BadRequestError('Storage rejected the file request');
  }

  return new ServiceUnavailableError(fallbackMessage);
}

function isValidSignedUrl(candidate: unknown): candidate is string {
  if (typeof candidate !== 'string' || candidate.length === 0) {
    return false;
  }

  try {
    const parsed = new URL(candidate);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Uploads raw customer photo bytes to the private `photo-order-images` bucket
 * using the authenticated request-scoped Supabase client (`upsert: false`).
 */
export async function uploadPhotoObject(
  client: SupabaseClient,
  storagePath: string,
  fileBuffer: Buffer,
  contentType: string,
): Promise<{ path: string }> {
  try {
    const { data, error } = await client.storage
      .from(PHOTO_STORAGE_BUCKET)
      .upload(storagePath, fileBuffer, {
        contentType,
        upsert: false,
      });

    if (error) {
      throw mapStorageError(error as StorageErrorLike, 'Photo storage service is temporarily unavailable');
    }

    return {
      path: data?.path || storagePath,
    };
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new ServiceUnavailableError('Photo storage service is temporarily unavailable');
  }
}

/**
 * Generates short-lived signed URLs for customer-owned objects in `photo-order-images`.
 */
export async function createSignedPhotoUrls(
  client: SupabaseClient,
  paths: string[],
  expiresInSeconds: number,
): Promise<Record<string, SignedUrlItemResult>> {
  try {
    const { data, error } = await client.storage
      .from(PHOTO_STORAGE_BUCKET)
      .createSignedUrls(paths, expiresInSeconds);

    if (error) {
      throw mapStorageError(error as StorageErrorLike, 'Photo storage service is temporarily unavailable');
    }

    const result: Record<string, SignedUrlItemResult> = {};
    for (const path of paths) {
      result[path] = { signedUrl: null, error: 'Signed URL unavailable' };
    }

    for (const entry of data ?? []) {
      const entryPath = entry.path;
      if (!entryPath) {
        continue;
      }
      const signedUrl = entry.signedUrl;
      if (!entry.error && isValidSignedUrl(signedUrl)) {
        result[entryPath] = { signedUrl };
      } else {
        result[entryPath] = {
          signedUrl: null,
          error: 'Photo not found or inaccessible',
        };
      }
    }

    return result;
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }
    throw new ServiceUnavailableError('Photo storage service is temporarily unavailable');
  }
}

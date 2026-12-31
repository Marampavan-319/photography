import { randomUUID } from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  createSignedPhotoUrls,
  deletePhotoObjects,
  findAttachedOrderPhotoPaths,
  uploadPhotoObject,
  verifyPhotoObjectsExist,
} from '../repositories';
import { ConflictError, ForbiddenError, ValidationError } from '../utils/AppError';
import {
  validateUploadedImageFile,
  type SupportedImageMimeType,
} from '../utils/imageValidation';

export interface UploadedPhotoMetadata {
  photoPath: string;
  fileName: string;
  fileSize: number;
  mimeType: SupportedImageMimeType;
}

export interface SignedPhotoUrlEntry {
  signedUrl: string | null;
  expiresIn?: number;
  expiresAt?: string;
  error?: string;
}

export interface SignedPhotoUrlsResult {
  expiresIn: number;
  expiresAt: string;
  urls: Record<string, SignedPhotoUrlEntry>;
}

export interface DeleteCustomerPhotosResult {
  deletedPaths: string[];
  deletedCount: number;
}

const SAFE_SEGMENT_REGEX = /^[a-zA-Z0-9._-]+$/;
const GENERATED_PHOTO_FILENAME_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$/i;

function isPathOwnedByUser(storagePath: string, userId: string): boolean {
  const prefix = `${userId}/`;
  if (!storagePath.startsWith(prefix)) {
    return false;
  }

  const lower = storagePath.toLowerCase();
  if (
    storagePath.includes('\\') ||
    storagePath.includes('?') ||
    storagePath.includes('#') ||
    lower.includes('%2e') ||
    lower.includes('%2f') ||
    lower.includes('%5c')
  ) {
    return false;
  }

  const relative = storagePath.slice(prefix.length);
  if (relative.length === 0) {
    return false;
  }

  const segments = relative.split('/');
  return segments.every(
    (segment) =>
      segment.length > 0 &&
      segment !== '.' &&
      segment !== '..' &&
      SAFE_SEGMENT_REGEX.test(segment),
  );
}

function isExpectedGeneratedPhotoPath(storagePath: string, userId: string): boolean {
  const prefix = `${userId}/`;
  const relative = storagePath.slice(prefix.length);
  return GENERATED_PHOTO_FILENAME_REGEX.test(relative);
}

/**
 * Validates an uploaded image file (size, MIME, extension, magic bytes),
 * generates a server-controlled path under `<userId>/<uuid>.<ext>`,
 * and uploads original bytes to private Supabase Storage (`upsert: false`).
 */
export async function uploadCustomerPhoto(
  client: SupabaseClient,
  userId: string,
  file: { originalname: string; mimetype: string; buffer: Buffer },
): Promise<UploadedPhotoMetadata> {
  const validated = validateUploadedImageFile(file);
  const generatedPath = `${userId}/${randomUUID()}.${validated.extension}`;

  const uploaded = await uploadPhotoObject(
    client,
    generatedPath,
    validated.buffer,
    validated.mimeType,
  );

  return {
    photoPath: uploaded.path,
    fileName: validated.fileName,
    fileSize: validated.fileSize,
    mimeType: validated.mimeType,
  };
}

/**
 * Verifies every requested Storage path resides strictly inside the authenticated user's
 * folder and mints short-lived signed read URLs via the request-scoped Storage client.
 */
export async function generateCustomerPhotoSignedUrls(
  client: SupabaseClient,
  userId: string,
  paths: string[],
  expiresInSeconds: number,
): Promise<SignedPhotoUrlsResult> {
  for (const storagePath of paths) {
    if (!isPathOwnedByUser(storagePath, userId)) {
      throw new ForbiddenError('Access denied for one or more requested storage paths');
    }
    if (!isExpectedGeneratedPhotoPath(storagePath, userId)) {
      throw new ValidationError(
        'Requested storage path does not match the generated image filename format',
      );
    }
  }

  const issuedAtMs = Date.now();
  const signedEntries = await createSignedPhotoUrls(client, paths, expiresInSeconds);
  const expiresAt = new Date(issuedAtMs + expiresInSeconds * 1000).toISOString();

  const urls: Record<string, SignedPhotoUrlEntry> = {};
  for (const storagePath of paths) {
    const entry = signedEntries[storagePath];
    if (entry?.signedUrl) {
      urls[storagePath] = {
        signedUrl: entry.signedUrl,
        expiresIn: expiresInSeconds,
        expiresAt,
      };
    } else {
      urls[storagePath] = {
        signedUrl: null,
        error: entry?.error ?? 'Signed URL unavailable',
      };
    }
  }

  return {
    expiresIn: expiresInSeconds,
    expiresAt,
    urls,
  };
}

/**
 * Validates ownership/format of every requested path, verifies none are referenced in
 * `photo_order_items`, verifies each object exists in private Storage, and removes only
 * confirmed unattached objects under caller RLS.
 */
export async function deleteCustomerPhotos(
  client: SupabaseClient,
  userId: string,
  paths: string[],
): Promise<DeleteCustomerPhotosResult> {
  for (const storagePath of paths) {
    if (!isPathOwnedByUser(storagePath, userId)) {
      throw new ForbiddenError('Access denied for one or more requested storage paths');
    }
    if (!isExpectedGeneratedPhotoPath(storagePath, userId)) {
      throw new ValidationError(
        'Requested storage path does not match the generated image filename format',
      );
    }
  }

  const attachedPaths = await findAttachedOrderPhotoPaths(client, paths);
  if (attachedPaths.length > 0) {
    throw new ConflictError(
      'One or more photos are attached to an existing order and cannot be deleted',
    );
  }

  await verifyPhotoObjectsExist(client, paths);
  const deletedPaths = await deletePhotoObjects(client, paths);

  return {
    deletedPaths,
    deletedCount: deletedPaths.length,
  };
}

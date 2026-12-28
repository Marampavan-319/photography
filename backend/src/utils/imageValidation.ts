import path from 'node:path';
import { ERROR_CODES, HTTP_STATUS } from '../constants/http';
import { AppError, ValidationError } from './AppError';
import { sanitizeText } from './sanitize';

export const MAX_PHOTO_UPLOAD_BYTES = 5 * 1024 * 1024;

export type SupportedImageFormat = 'jpeg' | 'png' | 'webp';
export type SupportedImageMimeType = 'image/jpeg' | 'image/png' | 'image/webp';

export interface ValidatedPhotoFile {
  format: SupportedImageFormat;
  mimeType: SupportedImageMimeType;
  extension: 'jpg' | 'png' | 'webp';
  fileName: string;
  fileSize: number;
  buffer: Buffer;
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

const MIME_TO_FORMAT: Record<string, SupportedImageFormat> = {
  'image/jpeg': 'jpeg',
  'image/jpg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const EXT_TO_FORMAT: Record<string, SupportedImageFormat> = {
  '.jpg': 'jpeg',
  '.jpeg': 'jpeg',
  '.png': 'png',
  '.webp': 'webp',
};

const FORMAT_METADATA: Record<
  SupportedImageFormat,
  { mimeType: SupportedImageMimeType; extension: 'jpg' | 'png' | 'webp' }
> = {
  jpeg: { mimeType: 'image/jpeg', extension: 'jpg' },
  png: { mimeType: 'image/png', extension: 'png' },
  webp: { mimeType: 'image/webp', extension: 'webp' },
};

/**
 * Inspects leading file magic bytes to identify JPEG, PNG, or WebP images.
 */
const WEBP_VP8_CHUNKS = new Set(['VP8 ', 'VP8L', 'VP8X']);

export function detectImageFormatFromBuffer(buffer: Buffer): SupportedImageFormat | null {
  if (buffer.length >= 4 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    let idx = 3;
    const scanLimit = Math.min(buffer.length, 16);
    while (idx < scanLimit && buffer[idx] === 0xff) {
      idx += 1;
    }
    const marker = idx < buffer.length ? buffer[idx] : undefined;
    if (
      marker !== undefined &&
      marker >= 0xc0 &&
      marker <= 0xfe &&
      marker !== 0xd8 &&
      marker !== 0xd9 &&
      (marker < 0xd0 || marker > 0xd7)
    ) {
      return 'jpeg';
    }
    return null;
  }

  if (
    buffer.length >= 24 &&
    PNG_SIGNATURE.every((byte, idx) => buffer[idx] === byte) &&
    buffer.readUInt32BE(8) === 13 &&
    buffer[12] === 0x49 && // I
    buffer[13] === 0x48 && // H
    buffer[14] === 0x44 && // D
    buffer[15] === 0x52 // R
  ) {
    return 'png';
  }

  if (
    buffer.length >= 16 &&
    buffer[0] === 0x52 && // R
    buffer[1] === 0x49 && // I
    buffer[2] === 0x46 && // F
    buffer[3] === 0x46 && // F
    buffer[8] === 0x57 && // W
    buffer[9] === 0x45 && // E
    buffer[10] === 0x42 && // B
    buffer[11] === 0x50 && // P
    WEBP_VP8_CHUNKS.has(buffer.toString('ascii', 12, 16))
  ) {
    return 'webp';
  }

  return null;
}

function sanitizeUploadFileName(rawName: string, fallbackExt: string): string {
  const normalizedBase = path.posix.basename(rawName.replace(/\\/g, '/'));
  const cleaned = sanitizeText(normalizedBase)
    .replace(/[^a-zA-Z0-9._() -]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._ ]+/, '')
    .slice(0, 255)
    .trim();

  return cleaned.length > 0 ? cleaned : `photo.${fallbackExt}`;
}

/**
 * Validates an uploaded multipart photo against byte size, declared MIME type,
 * filename extension, and actual magic-byte file signature.
 */
export function validateUploadedImageFile(file: {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
}): ValidatedPhotoFile {
  const buffer = file.buffer;

  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new ValidationError('Uploaded photo file is empty');
  }

  if (buffer.length > MAX_PHOTO_UPLOAD_BYTES) {
    throw new AppError({
      statusCode: HTTP_STATUS.PAYLOAD_TOO_LARGE,
      code: ERROR_CODES.PAYLOAD_TOO_LARGE,
      message: 'Uploaded photo exceeds the 5 MB size limit',
    });
  }

  const detectedFormat = detectImageFormatFromBuffer(buffer);
  if (!detectedFormat) {
    throw new ValidationError(
      'Invalid or unsupported image signature. Allowed formats: JPEG, PNG, WebP',
    );
  }

  const normalizedMime = file.mimetype.trim().toLowerCase();
  const mimeFormat = MIME_TO_FORMAT[normalizedMime];
  if (!mimeFormat) {
    throw new ValidationError(
      'Unsupported image MIME type. Allowed types: image/jpeg, image/png, image/webp',
    );
  }

  const ext = path.posix.extname(file.originalname.replace(/\\/g, '/').trim()).toLowerCase();
  const extFormat = EXT_TO_FORMAT[ext];
  if (!extFormat) {
    throw new ValidationError(
      'Unsupported image file extension. Allowed extensions: .jpg, .jpeg, .png, .webp',
    );
  }

  if (mimeFormat !== detectedFormat || extFormat !== detectedFormat) {
    throw new ValidationError(
      'Image file extension, MIME type, and file signature do not match',
    );
  }

  const metadata = FORMAT_METADATA[detectedFormat];

  return {
    format: detectedFormat,
    mimeType: metadata.mimeType,
    extension: metadata.extension,
    fileName: sanitizeUploadFileName(file.originalname, metadata.extension),
    fileSize: buffer.length,
    buffer,
  };
}

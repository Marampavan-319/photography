import type { NextFunction, Request, Response } from 'express';
import multer from 'multer';
import { ERROR_CODES, HTTP_STATUS } from '../constants/http';
import { AppError, BadRequestError, ValidationError } from '../utils/AppError';
import { MAX_PHOTO_UPLOAD_BYTES } from '../utils/imageValidation';

const ALLOWED_MULTIPART_FIELDS = new Set(['file', 'photo']);
const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const multipartUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PHOTO_UPLOAD_BYTES,
    files: 1,
    fields: 5,
    fieldSize: 4 * 1024,
    parts: 6,
  },
  fileFilter(_req, file, cb) {
    if (!ALLOWED_MULTIPART_FIELDS.has(file.fieldname)) {
      cb(new BadRequestError('Unexpected multipart field name; expected "file" or "photo"'));
      return;
    }

    if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype.toLowerCase())) {
      cb(
        new ValidationError(
          'Unsupported image MIME type. Only JPEG, PNG, and WebP images are allowed',
        ),
      );
      return;
    }

    cb(null, true);
  },
}).any();

/**
 * Releases buffered multipart file bytes so large uploads become eligible for GC
 * immediately after request processing finishes.
 */
export function releaseRequestFileBuffers(req: Request): void {
  if (req.file) {
    req.file.buffer = Buffer.alloc(0);
  }
  if (Array.isArray(req.files)) {
    for (const f of req.files) {
      f.buffer = Buffer.alloc(0);
    }
  }
}

/**
 * Route-scoped multipart/form-data middleware accepting exactly one image file
 * in memory (max 5 MB) without altering the global JSON body limit.
 */
export function uploadSinglePhotoMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  const contentType = req.headers['content-type'] ?? '';
  if (!contentType.toLowerCase().includes('multipart/form-data')) {
    next(new BadRequestError('Multipart form-data request with a single image file is required'));
    return;
  }

  multipartUpload(req, res, (err: unknown) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          next(
            new AppError({
              statusCode: HTTP_STATUS.PAYLOAD_TOO_LARGE,
              code: ERROR_CODES.PAYLOAD_TOO_LARGE,
              message: 'Uploaded photo exceeds the 5 MB size limit',
            }),
          );
          return;
        }
        if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
          next(new BadRequestError('Exactly one multipart image file is allowed'));
          return;
        }
        next(new BadRequestError('Malformed multipart upload request'));
        return;
      }

      if (err instanceof AppError) {
        next(err);
        return;
      }

      next(new BadRequestError('Malformed multipart upload request'));
      return;
    }

    const files = Array.isArray(req.files) ? req.files : [];
    if (files.length !== 1) {
      next(new BadRequestError('Exactly one image file must be uploaded'));
      return;
    }

    const uploadedFile = files[0];
    if (!uploadedFile || !ALLOWED_MULTIPART_FIELDS.has(uploadedFile.fieldname)) {
      next(
        new BadRequestError(
          'Image file must be provided in the "file" or "photo" multipart field',
        ),
      );
      return;
    }

    req.file = uploadedFile;
    res.once('finish', () => releaseRequestFileBuffers(req));
    res.once('close', () => {
      if (res.writableEnded) {
        releaseRequestFileBuffers(req);
      }
    });
    next();
  });
}

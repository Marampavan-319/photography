import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/http';
import type { SignedUrlsBody } from '../schemas/uploads.schema';
import {
  generateCustomerPhotoSignedUrls,
  uploadCustomerPhoto,
} from '../services/uploads.service';
import { BadRequestError, UnauthorizedError } from '../utils/AppError';
import { sendSuccess } from '../utils/response';

export function createUploadsController(signedUrlTtlSeconds: number) {
  return {
    async uploadPhoto(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      if (!req.file) {
        throw new BadRequestError('Exactly one image file must be uploaded');
      }

      const result = await uploadCustomerPhoto(req.supabase, req.user.id, req.file);
      sendSuccess(res, result, HTTP_STATUS.CREATED);
    },

    async createSignedUrls(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const body = res.locals.validated?.body as SignedUrlsBody;
      const result = await generateCustomerPhotoSignedUrls(
        req.supabase,
        req.user.id,
        body.paths,
        signedUrlTtlSeconds,
      );
      sendSuccess(res, result, HTTP_STATUS.OK);
    },
  };
}

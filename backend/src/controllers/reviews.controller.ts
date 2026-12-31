import type { SupabaseClient } from '@supabase/supabase-js';
import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/http';
import type { CreateReviewBody, ListReviewsQuery } from '../schemas/reviews.schema';
import { createCustomerReview, getPublishedReviews } from '../services/reviews.service';
import { UnauthorizedError } from '../utils/AppError';
import { sendSuccess } from '../utils/response';

export function createReviewsController(supabaseClient: SupabaseClient | null) {
  return {
    async list(_req: Request, res: Response): Promise<void> {
      const query = res.locals.validated?.query as ListReviewsQuery;
      const result = await getPublishedReviews(supabaseClient, query);
      sendSuccess(res, result, HTTP_STATUS.OK);
    },

    async create(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const body = res.locals.validated?.body as CreateReviewBody;
      const result = await createCustomerReview(req.supabase, body);
      sendSuccess(res, result, HTTP_STATUS.CREATED, {
        message: 'Review submitted for studio moderation',
      });
    },
  };
}

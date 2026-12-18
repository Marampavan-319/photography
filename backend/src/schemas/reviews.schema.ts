import { z } from 'zod';
import { sanitizeText } from '../utils/sanitize';
import { paginationQuerySchema, sanitizedNonEmptyString } from './common.schema';

const PRODUCT_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export const listReviewsQuerySchema = paginationQuerySchema
  .extend({
    productId: sanitizedNonEmptyString(120)
      .refine(
        (val) => PRODUCT_ID_REGEX.test(val),
        'Product ID may only contain letters, numbers, hyphens, and underscores',
      )
      .optional(),
  })
  .strict();

export const createReviewBodySchema = z
  .object({
    productId: sanitizedNonEmptyString(120).refine(
      (val) => PRODUCT_ID_REGEX.test(val),
      'Product ID may only contain letters, numbers, hyphens, and underscores',
    ),
    rating: z
      .number()
      .int('Rating must be a whole number between 1 and 5')
      .min(1, 'Rating must be at least 1')
      .max(5, 'Rating must not exceed 5'),
    comment: z
      .string()
      .transform((val) => sanitizeText(val))
      .pipe(
        z
          .string()
          .min(3, 'Review comment must be at least 3 characters long')
          .max(2000, 'Review comment must not exceed 2000 characters'),
      ),
  })
  .strict();

export type ListReviewsQuery = z.infer<typeof listReviewsQuerySchema>;
export type CreateReviewBody = z.infer<typeof createReviewBodySchema>;

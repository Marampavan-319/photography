import { z } from 'zod';
import { sanitizeText } from '../utils/sanitize';

export const sanitizedNonEmptyString = (maxLength = 500) =>
  z
    .string()
    .transform((val) => sanitizeText(val))
    .pipe(z.string().min(1, 'Value cannot be empty').max(maxLength));

export const uuidSchema = z.string().trim().uuid('Must be a valid UUID');

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

import { z } from 'zod';
import { sanitizeText } from '../utils/sanitize';
import { paginationQuerySchema } from './common.schema';

export const listSupportQuerySchema = paginationQuerySchema.strict();

export const createSupportBodySchema = z
  .object({
    subject: z
      .string()
      .transform((val) => sanitizeText(val))
      .pipe(
        z
          .string()
          .min(2, 'Subject must be at least 2 characters long')
          .max(150, 'Subject must not exceed 150 characters'),
      ),
    message: z
      .string()
      .transform((val) => sanitizeText(val))
      .pipe(
        z
          .string()
          .min(5, 'Message must be at least 5 characters long')
          .max(3000, 'Message must not exceed 3000 characters'),
      ),
  })
  .strict();

export type ListSupportQuery = z.infer<typeof listSupportQuerySchema>;
export type CreateSupportBody = z.infer<typeof createSupportBodySchema>;

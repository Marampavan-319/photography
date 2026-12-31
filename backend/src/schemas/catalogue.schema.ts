import { z } from 'zod';
import { paginationQuerySchema, sanitizedNonEmptyString } from './common.schema';

export const catalogueQuerySchema = paginationQuerySchema
  .extend({
    category: sanitizedNonEmptyString(100).optional(),
    q: sanitizedNonEmptyString(100).optional(),
  })
  .strict();

export const catalogueParamsSchema = z
  .object({
    id: sanitizedNonEmptyString(120).refine(
      (val) => /^[a-zA-Z0-9_-]+$/.test(val),
      'Product ID may only contain letters, numbers, hyphens, and underscores',
    ),
  })
  .strict();

export type CatalogueQuery = z.infer<typeof catalogueQuerySchema>;
export type CatalogueParams = z.infer<typeof catalogueParamsSchema>;

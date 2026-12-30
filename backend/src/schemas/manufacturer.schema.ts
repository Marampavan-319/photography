import { z } from 'zod';
import { catalogueParamsSchema } from './catalogue.schema';
import { paginationQuerySchema, sanitizedNonEmptyString, uuidSchema } from './common.schema';
import { signedUrlsBodySchema } from './uploads.schema';

const productIdSchema = catalogueParamsSchema.shape.id;

export const manufacturerOrderParamsSchema = z
  .object({
    id: uuidSchema,
  })
  .strict();

export const manufacturerOrdersQuerySchema = paginationQuerySchema
  .extend({
    q: sanitizedNonEmptyString(100).optional(),
    stage: z.coerce.number().int().min(0).max(8).optional(),
  })
  .strict();

export const advanceManufacturerOrderBodySchema = z
  .object({
    expectedStage: z.number().int().min(0).max(7),
  })
  .strict();

export const revertManufacturerOrderBodySchema = z
  .object({
    expectedStage: z.number().int().min(1).max(7),
    reason: z
      .string()
      .transform((val) => val.trim())
      .pipe(
        z
          .string()
          .min(3, 'A reason of at least 3 characters is required when reverting an order stage')
          .max(500, 'Revert reason must not exceed 500 characters'),
      ),
  })
  .strict();

export const manufacturerOrderPhotoSignedUrlsBodySchema = signedUrlsBodySchema;

export const manufacturerProductParamsSchema = z
  .object({
    id: productIdSchema,
  })
  .strict();

export const toggleProductPauseBodySchema = z
  .object({
    paused: z.boolean(),
    variantKey: sanitizedNonEmptyString(150).optional(),
  })
  .strict();

export const adjustProductStockBodySchema = z
  .object({
    delta: z
      .number()
      .int('Stock adjustment must be a whole number')
      .min(-10_000, 'Stock adjustment delta cannot be below -10000')
      .max(10_000, 'Stock adjustment delta cannot exceed 10000')
      .refine((value) => value !== 0, 'Stock adjustment delta cannot be zero'),
    reason: sanitizedNonEmptyString(500)
      .pipe(z.string().min(2, 'Stock adjustment reason must be at least 2 characters long'))
      .optional(),
    variantKey: sanitizedNonEmptyString(150).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.delta < 0 && (!data.reason || data.reason.trim().length < 2)) {
      ctx.addIssue({
        code: 'custom',
        path: ['reason'],
        message: 'A reason is required when reducing stock',
      });
    }
  });

export const manufacturerStockHistoryQuerySchema = paginationQuerySchema
  .extend({
    productId: productIdSchema.optional(),
  })
  .strict();

export const manufacturerSupportQuerySchema = paginationQuerySchema
  .extend({
    status: z.enum(['Received', 'In Review']).optional(),
  })
  .strict();

export const manufacturerSupportParamsSchema = z
  .object({
    id: uuidSchema,
  })
  .strict();

export const updateSupportTicketStatusBodySchema = z
  .object({
    status: z.enum(['In Review']),
  })
  .strict();

export type ManufacturerOrdersQuery = z.infer<typeof manufacturerOrdersQuerySchema>;
export type AdvanceManufacturerOrderBody = z.infer<typeof advanceManufacturerOrderBodySchema>;
export type RevertManufacturerOrderBody = z.infer<typeof revertManufacturerOrderBodySchema>;
export type ManufacturerOrderPhotoSignedUrlsBody = z.infer<
  typeof manufacturerOrderPhotoSignedUrlsBodySchema
>;
export type ToggleProductPauseBody = z.infer<typeof toggleProductPauseBodySchema>;
export type AdjustProductStockBody = z.infer<typeof adjustProductStockBodySchema>;
export type ManufacturerStockHistoryQuery = z.infer<typeof manufacturerStockHistoryQuerySchema>;
export type ManufacturerSupportQuery = z.infer<typeof manufacturerSupportQuerySchema>;
export type UpdateSupportTicketStatusBody = z.infer<typeof updateSupportTicketStatusBodySchema>;

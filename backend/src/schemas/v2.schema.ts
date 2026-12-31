import { z } from 'zod';

const uuidSchema = z.string().uuid('Must be a valid UUID');

export const V2_PAYMENT_STATUSES = ['Pending', 'Confirmed', 'Failed', 'Refunded'] as const;
export const V2_SUPPORT_STATUSES = ['Received', 'In Review', 'Resolved'] as const;

export const v2OrderIdParamsSchema = z.object({
  id: uuidSchema,
});

export const v2StaffIdParamsSchema = z.object({
  id: uuidSchema,
});

export const v2InventorySkuParamsSchema = z.object({
  sku: z.string().trim().min(1).max(200),
});

export const v2OrderListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  stage: z.coerce.number().int().min(0).max(8).optional(),
  paymentStatus: z.enum(V2_PAYMENT_STATUSES).optional(),
  assigned: z.enum(['all', 'assigned', 'unassigned']).optional(),
});

export const v2OrderAssignBodySchema = z
  .object({
    manufacturerId: uuidSchema.nullable(),
  })
  .strict();

export const v2OrderUpdateBodySchema = z
  .object({
    expectedStage: z.number().int().min(0).max(8).nullable().optional(),
    targetStage: z.number().int().min(0).max(8).nullable().optional(),
    reason: z.string().trim().max(500).nullable().optional(),
    paymentStatus: z.enum(V2_PAYMENT_STATUSES).nullable().optional(),
  })
  .strict()
  .refine(
    (data) => {
      const hasPayment = data.paymentStatus !== undefined && data.paymentStatus !== null;
      const hasStage =
        data.expectedStage !== undefined &&
        data.expectedStage !== null &&
        data.targetStage !== undefined &&
        data.targetStage !== null;
      return hasPayment || hasStage;
    },
    { message: 'Provide either paymentStatus or both expectedStage and targetStage' },
  );

export const v2ManufacturerStageBodySchema = z
  .object({
    expectedStage: z.number().int().min(0).max(8),
    targetStage: z.number().int().min(0).max(8),
    reason: z.string().trim().max(500).nullable().optional(),
  })
  .strict()
  .refine((data) => Math.abs(data.expectedStage - data.targetStage) === 1, {
    message: 'Order stage can only move by one step at a time',
  })
  .refine(
    (data) =>
      data.targetStage > data.expectedStage ||
      (data.expectedStage < 8 && (data.reason ?? '').trim().length >= 3),
    { message: 'A reason of at least 3 characters is required when reverting a stage' },
  );

export const v2PhotoSignedUrlsBodySchema = z
  .object({
    paths: z.array(z.string().trim().min(1).max(1024)).min(1).max(50),
    expiresIn: z.number().int().min(60).max(3600).default(600),
  })
  .strict();

export const v2StockUpdateBodySchema = z
  .object({
    delta: z.number().int().min(-10000).max(10000).nullable().optional(),
    reason: z.string().trim().max(500).default(''),
    active: z.boolean().nullable().optional(),
  })
  .strict()
  .refine(
    (data) =>
      (data.active !== undefined && data.active !== null) ||
      (data.delta !== undefined && data.delta !== null && data.delta !== 0),
    { message: 'Provide either active flag or a non-zero delta' },
  );

export const v2StockHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
  sku: z.string().trim().min(1).max(200).optional(),
});

export const v2SupportListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  status: z.enum(V2_SUPPORT_STATUSES).optional(),
});

export const v2SupportUpdateBodySchema = z
  .object({
    status: z.enum(V2_SUPPORT_STATUSES),
  })
  .strict();

export const v2StaffStatusBodySchema = z
  .object({
    active: z.boolean(),
  })
  .strict();

export const v2CreateManufacturerBodySchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(150),
    email: z.string().trim().toLowerCase().email('Enter a valid email address').max(254),
    phone: z.string().trim().max(35).optional().default(''),
    password: z
      .string()
      .min(10, 'Password must be at least 10 characters')
      .max(64, 'Password must be at most 64 characters'),
    active: z.boolean().optional().default(true),
  })
  .strict();

export const v2CustomersListQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(20),
    offset: z.coerce.number().int().min(0).max(100_000).default(0),
  })
  .strict();

export type V2OrderListQuery = z.infer<typeof v2OrderListQuerySchema>;
export type V2OrderAssignBody = z.infer<typeof v2OrderAssignBodySchema>;
export type V2OrderUpdateBody = z.infer<typeof v2OrderUpdateBodySchema>;
export type V2ManufacturerStageBody = z.infer<typeof v2ManufacturerStageBodySchema>;
export type V2PhotoSignedUrlsBody = z.infer<typeof v2PhotoSignedUrlsBodySchema>;
export type V2StockUpdateBody = z.infer<typeof v2StockUpdateBodySchema>;
export type V2StockHistoryQuery = z.infer<typeof v2StockHistoryQuerySchema>;
export type V2SupportListQuery = z.infer<typeof v2SupportListQuerySchema>;
export type V2SupportUpdateBody = z.infer<typeof v2SupportUpdateBodySchema>;
export type V2StaffStatusBody = z.infer<typeof v2StaffStatusBodySchema>;
export type V2CreateManufacturerBody = z.infer<typeof v2CreateManufacturerBodySchema>;
export type V2CustomersListQuery = z.infer<typeof v2CustomersListQuerySchema>;

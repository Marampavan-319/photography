import { z } from 'zod';
import { catalogueParamsSchema } from './catalogue.schema';
import { paginationQuerySchema, sanitizedNonEmptyString, uuidSchema } from './common.schema';
import {
  adjustProductStockBodySchema,
  manufacturerStockHistoryQuerySchema,
  toggleProductPauseBodySchema,
} from './manufacturer.schema';

const productIdSchema = catalogueParamsSchema.shape.id;

const phoneSchema = z
  .string()
  .transform((val) => val.trim())
  .pipe(
    z
      .string()
      .min(7, 'Phone number must be at least 7 characters long')
      .max(35, 'Phone number must not exceed 35 characters')
      .regex(/^[+\d\s().-]+$/, 'Phone number contains invalid characters'),
  );

const emailSchema = z
  .string()
  .transform((val) => val.trim().toLowerCase())
  .pipe(z.string().email('A valid email address is required').max(254));

const safeHttpOrStorageImageUrlSchema = z
  .string()
  .transform((val) => val.trim())
  .pipe(
    z
      .string()
      .min(1, 'Image URL cannot be empty')
      .max(500, 'Image URL must not exceed 500 characters')
      .refine((url) => {
        if (url.startsWith('/images/')) {
          return true;
        }
        try {
          const parsed = new URL(url);
          return parsed.protocol === 'https:';
        } catch {
          return false;
        }
      }, 'Image URL must be an https:// URL or relative catalogue /images/ path'),
  );

export const adminUuidParamsSchema = z
  .object({
    id: uuidSchema,
  })
  .strict();

export const updateAdminProfileBodySchema = z
  .object({
    name: sanitizedNonEmptyString(150)
      .pipe(z.string().min(2, 'Name must be at least 2 characters long'))
      .optional(),
    phone: phoneSchema.optional(),
    address: z
      .string()
      .transform((val) => val.trim())
      .pipe(z.string().max(300, 'Address must not exceed 300 characters'))
      .optional(),
    avatarUrl: safeHttpOrStorageImageUrlSchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.name === undefined &&
      data.phone === undefined &&
      data.address === undefined &&
      data.avatarUrl === undefined
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'At least one profile field must be provided',
      });
    }
  });

export const adminCustomersQuerySchema = paginationQuerySchema
  .extend({
    q: sanitizedNonEmptyString(100).optional(),
    status: z.enum(['Active', 'Inactive']).optional(),
  })
  .strict();

export const updateAccountStatusBodySchema = z
  .object({
    active: z.boolean(),
  })
  .strict();

export const adminAmbassadorsQuerySchema = paginationQuerySchema
  .extend({
    q: sanitizedNonEmptyString(100).optional(),
    status: z.enum(['Active', 'Inactive', 'Pending', 'Rejected']).optional(),
  })
  .strict();

export const createAmbassadorBodySchema = z
  .object({
    name: sanitizedNonEmptyString(150).pipe(
      z.string().min(2, 'Name must be at least 2 characters long'),
    ),
    email: emailSchema,
    phone: phoneSchema.optional(),
    college: sanitizedNonEmptyString(150).pipe(
      z.string().min(2, 'College name must be at least 2 characters long'),
    ),
  })
  .strict();

export const reviewApplicationBodySchema = z
  .object({
    decision: z.enum(['Approved', 'Rejected']),
    notes: z
      .string()
      .transform((val) => val.trim())
      .pipe(z.string().max(1500, 'Review notes must not exceed 1500 characters'))
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.decision === 'Rejected' && (!data.notes || data.notes.length < 3)) {
      ctx.addIssue({
        code: 'custom',
        path: ['notes'],
        message: 'A review note of at least 3 characters is required when rejecting an application',
      });
    }
  });

export const assignAmbassadorCollegeBodySchema = z
  .object({
    college: sanitizedNonEmptyString(150).pipe(
      z.string().min(2, 'College name must be at least 2 characters long'),
    ),
  })
  .strict();

export const adminManufacturersQuerySchema = paginationQuerySchema
  .extend({
    q: sanitizedNonEmptyString(100).optional(),
    status: z.enum(['Active', 'Inactive']).optional(),
  })
  .strict();

export const createManufacturerBodySchema = z
  .object({
    name: sanitizedNonEmptyString(150).pipe(
      z.string().min(2, 'Manufacturer name must be at least 2 characters long'),
    ),
    email: emailSchema,
    phone: phoneSchema.optional(),
  })
  .strict();

export const adminOrdersQuerySchema = paginationQuerySchema
  .extend({
    q: sanitizedNonEmptyString(100).optional(),
    stage: z.coerce.number().int().min(0).max(8).optional(),
    paymentStatus: z.enum(['Pending', 'Confirmed', 'Failed', 'Refunded']).optional(),
    manufacturerId: uuidSchema.optional(),
  })
  .strict();

export const assignOrderManufacturerBodySchema = z
  .object({
    manufacturerId: uuidSchema,
  })
  .strict();

export const adminOrderStageTransitionBodySchema = z
  .object({
    expectedStage: z.number().int().min(0).max(8),
    reason: sanitizedNonEmptyString(500)
      .pipe(z.string().min(3, 'Reason must be at least 3 characters long'))
      .optional(),
  })
  .strict();

export const recordOrderPaymentBodySchema = z
  .object({
    action: z.enum(['confirm', 'refund']),
    gatewayReference: sanitizedNonEmptyString(150).optional(),
  })
  .strict();

export const adminPayoutsQuerySchema = paginationQuerySchema
  .extend({
    status: z.enum(['Requested', 'Paid', 'Rejected']).optional(),
    ambassadorId: uuidSchema.optional(),
  })
  .strict();

export const settlePayoutBodySchema = z
  .object({
    transactionReference: sanitizedNonEmptyString(150).pipe(
      z
        .string()
        .min(3, 'Bank or UPI transaction reference must be at least 3 characters long'),
    ),
  })
  .strict();

export const adminProductParamsSchema = z
  .object({
    id: productIdSchema,
  })
  .strict();

export const adminComboParamsSchema = z
  .object({
    slug: sanitizedNonEmptyString(120).refine(
      (val) => /^[a-z0-9-]+$/.test(val),
      'Combo slug may only contain lowercase letters, numbers, and hyphens',
    ),
  })
  .strict();

export const adminCatalogueProductUpdateBodySchema = z
  .object({
    name: sanitizedNonEmptyString(150).pipe(z.string().min(2)),
    price: z.number().int().min(0).max(1_000_000),
    availability: sanitizedNonEmptyString(80),
    description: sanitizedNonEmptyString(2000),
    priceOnRequest: z.boolean().optional(),
    priceLabel: sanitizedNonEmptyString(100).optional(),
  })
  .strict();

export const adminCatalogueComboUpdateBodySchema = z
  .object({
    name: sanitizedNonEmptyString(150).pipe(z.string().min(2)),
    tagline: sanitizedNonEmptyString(500),
    options: z
      .array(
        z
          .object({
            id: sanitizedNonEmptyString(100),
            tierLabel: sanitizedNonEmptyString(100),
            comboTitle: sanitizedNonEmptyString(150),
            price: z.number().int().min(0).max(1_000_000),
            priceOnRequest: z.boolean().optional(),
          })
          .strict(),
      )
      .min(1, 'At least one combo option is required')
      .max(20),
  })
  .strict();

export const adminToggleProductPauseBodySchema = toggleProductPauseBodySchema;
export const adminAdjustProductStockBodySchema = adjustProductStockBodySchema;
export const adminStockHistoryQuerySchema = manufacturerStockHistoryQuerySchema;

export const createAdminPostBodySchema = z
  .object({
    postType: z.enum(['gallery', 'text']),
    title: sanitizedNonEmptyString(150).optional(),
    caption: z
      .string()
      .transform((val) => val.trim())
      .pipe(z.string().max(3000, 'Post caption must not exceed 3000 characters'))
      .optional(),
    college: sanitizedNonEmptyString(150).pipe(
      z.string().min(2, 'Target college name is required'),
    ),
    images: z
      .array(
        z
          .object({
            id: sanitizedNonEmptyString(100),
            title: sanitizedNonEmptyString(150),
            url: safeHttpOrStorageImageUrlSchema,
            source: sanitizedNonEmptyString(80).optional(),
          })
          .strict(),
      )
      .max(12, 'A post cannot attach more than 12 images')
      .default([]),
  })
  .strict()
  .superRefine((data, ctx) => {
    const hasCaption = Boolean(data.caption && data.caption.length > 0);
    if (data.postType === 'gallery' && data.images.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['images'],
        message: 'Gallery posts must include at least one image',
      });
    }
    if (data.postType === 'text' && !hasCaption) {
      ctx.addIssue({
        code: 'custom',
        path: ['caption'],
        message: 'Text posts must include caption content',
      });
    }
  });

export const adminPostsQuerySchema = paginationQuerySchema
  .extend({
    college: sanitizedNonEmptyString(150).optional(),
  })
  .strict();

export const adminHistoriesQuerySchema = paginationQuerySchema
  .extend({
    category: z
      .enum([
        'Customers',
        'Ambassadors',
        'Manufacturers',
        'Orders',
        'Payments',
        'Admin',
        'Posts',
      ])
      .optional(),
  })
  .strict();

export const adminReviewsQuerySchema = paginationQuerySchema
  .extend({
    productId: productIdSchema.optional(),
  })
  .strict();

export const moderateReviewBodySchema = z
  .object({
    decision: z.enum(['publish', 'reject']),
    reason: sanitizedNonEmptyString(500)
      .pipe(z.string().min(3, 'Rejection reason must be at least 3 characters long'))
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.decision === 'reject' && (!data.reason || data.reason.trim().length < 3)) {
      ctx.addIssue({
        code: 'custom',
        path: ['reason'],
        message: 'A reason of at least 3 characters is required when rejecting a review',
      });
    }
  });

export const adminNotificationsQuerySchema = paginationQuerySchema
  .extend({
    category: adminHistoriesQuerySchema.shape.category,
  })
  .strict();

export const createAdminNotificationBodySchema = z
  .object({
    title: sanitizedNonEmptyString(150).pipe(
      z.string().min(2, 'Notification title must be at least 2 characters long'),
    ),
    message: sanitizedNonEmptyString(1000).pipe(
      z.string().min(5, 'Notification message must be at least 5 characters long'),
    ),
    category: adminHistoriesQuerySchema.shape.category.default('Admin'),
    referenceId: uuidSchema.optional(),
  })
  .strict();

export type UpdateAdminProfileBody = z.infer<typeof updateAdminProfileBodySchema>;
export type AdminCustomersQuery = z.infer<typeof adminCustomersQuerySchema>;
export type UpdateAccountStatusBody = z.infer<typeof updateAccountStatusBodySchema>;
export type AdminAmbassadorsQuery = z.infer<typeof adminAmbassadorsQuerySchema>;
export type CreateAmbassadorBody = z.infer<typeof createAmbassadorBodySchema>;
export type ReviewApplicationBody = z.infer<typeof reviewApplicationBodySchema>;
export type AssignAmbassadorCollegeBody = z.infer<typeof assignAmbassadorCollegeBodySchema>;
export type AdminManufacturersQuery = z.infer<typeof adminManufacturersQuerySchema>;
export type CreateManufacturerBody = z.infer<typeof createManufacturerBodySchema>;
export type AdminOrdersQuery = z.infer<typeof adminOrdersQuerySchema>;
export type AssignOrderManufacturerBody = z.infer<typeof assignOrderManufacturerBodySchema>;
export type AdminOrderStageTransitionBody = z.infer<typeof adminOrderStageTransitionBodySchema>;
export type RecordOrderPaymentBody = z.infer<typeof recordOrderPaymentBodySchema>;
export type AdminPayoutsQuery = z.infer<typeof adminPayoutsQuerySchema>;
export type SettlePayoutBody = z.infer<typeof settlePayoutBodySchema>;
export type AdminCatalogueProductUpdateBody = z.infer<typeof adminCatalogueProductUpdateBodySchema>;
export type AdminCatalogueComboUpdateBody = z.infer<typeof adminCatalogueComboUpdateBodySchema>;
export type CreateAdminPostBody = z.infer<typeof createAdminPostBodySchema>;
export type AdminPostsQuery = z.infer<typeof adminPostsQuerySchema>;
export type AdminHistoriesQuery = z.infer<typeof adminHistoriesQuerySchema>;
export type AdminReviewsQuery = z.infer<typeof adminReviewsQuerySchema>;
export type ModerateReviewBody = z.infer<typeof moderateReviewBodySchema>;
export type AdminNotificationsQuery = z.infer<typeof adminNotificationsQuerySchema>;
export type CreateAdminNotificationBody = z.infer<typeof createAdminNotificationBodySchema>;

import { z } from 'zod';
import {
  paginationQuerySchema,
  sanitizedNonEmptyString,
  uuidSchema,
} from './common.schema';

const PRODUCT_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const SAFE_STORAGE_PATH_REGEX = /^[a-f0-9-]{36}\/[a-zA-Z0-9._-]+$/;

export const ordersQuerySchema = paginationQuerySchema.strict();

export const orderParamsSchema = z
  .object({
    id: uuidSchema,
  })
  .strict();

export const checkoutOrderItemSchema = z
  .object({
    productId: sanitizedNonEmptyString(120).refine(
      (val) => PRODUCT_ID_REGEX.test(val),
      'Product ID may only contain letters, numbers, hyphens, and underscores',
    ),
    qty: z.number().int().min(1).max(99),
    photoPath: sanitizedNonEmptyString(200).refine(
      (val) => !val.includes('..') && SAFE_STORAGE_PATH_REGEX.test(val),
      'A valid uploaded photo Storage path is required for checkout',
    ),
    options: z
      .record(z.string().max(100), z.union([z.string(), z.number(), z.boolean()]))
      .default({})
      .refine(
        (obj) => JSON.stringify(obj).length <= 2000,
        'Item options must not exceed 2000 characters',
      ),
  })
  .strict();

export const checkoutOrderBodySchema = z
  .object({
    requestId: uuidSchema,
    customerName: sanitizedNonEmptyString(150).pipe(
      z.string().min(2, 'Customer name must be at least 2 characters long'),
    ),
    customerPhone: sanitizedNonEmptyString(35).pipe(
      z
        .string()
        .min(7, 'Phone number must be at least 7 characters long')
        .regex(/^[+\d\s().-]+$/, 'Phone number contains invalid characters'),
    ),
    deliveryAddress: sanitizedNonEmptyString(750).pipe(
      z.string().min(8, 'Delivery address must be at least 8 characters long'),
    ),
    deliveryNotes: z
      .string()
      .transform((val) => val.trim())
      .pipe(z.string().max(1500, 'Delivery notes must not exceed 1500 characters'))
      .default(''),
    referralCode: sanitizedNonEmptyString(64)
      .transform((val) => val.toUpperCase())
      .refine(
        (val) => /^[A-Z0-9_-]{3,64}$/.test(val),
        'Referral code format is invalid',
      )
      .optional(),
    items: z
      .array(checkoutOrderItemSchema)
      .min(1, 'At least one item is required for checkout')
      .max(20, 'Checkout supports at most 20 items per order'),
  })
  .strict();

export type OrdersQuery = z.infer<typeof ordersQuerySchema>;
export type OrderParams = z.infer<typeof orderParamsSchema>;
export type CheckoutOrderItem = z.infer<typeof checkoutOrderItemSchema>;
export type CheckoutOrderBody = z.infer<typeof checkoutOrderBodySchema>;

const SAFE_V2_PHOTO_PATH_REGEX = /^[a-f0-9-]{36}\/[a-zA-Z0-9._-]+$/;
const DRIVE_LINK_REGEX = /^https:\/\/drive\.google\.com\//;

export const checkoutV2OrderLineSchema = z
  .object({
    sku: sanitizedNonEmptyString(200),
    qty: z.number().int().min(1).max(99),
    photos: z
      .array(
        sanitizedNonEmptyString(200).refine(
          (val) => !val.includes('..') && SAFE_V2_PHOTO_PATH_REGEX.test(val),
          'Each photo must be a valid uploaded Storage path',
        ),
      )
      .max(200)
      .default([]),
    googleDriveLink: z
      .string()
      .trim()
      .regex(DRIVE_LINK_REGEX, 'Google Drive link must start with https://drive.google.com/')
      .optional(),
    monogram: z.string().trim().max(150).optional(),
  })
  .strict()
  .refine(
    (line) => line.photos.length > 0 || Boolean(line.googleDriveLink),
    { message: 'A photo upload or Google Drive link is required for each line item' },
  );

export const checkoutV2OrderBodySchema = z
  .object({
    requestId: uuidSchema,
    customerName: sanitizedNonEmptyString(150).pipe(
      z.string().min(2, 'Customer name must be at least 2 characters long'),
    ),
    customerPhone: sanitizedNonEmptyString(35).pipe(
      z
        .string()
        .min(7, 'Phone number must be at least 7 characters long')
        .regex(/^[+\d\s().-]+$/, 'Phone number contains invalid characters'),
    ),
    deliveryAddress: sanitizedNonEmptyString(750).pipe(
      z.string().min(8, 'Delivery address must be at least 8 characters long'),
    ),
    deliveryNotes: z
      .string()
      .transform((val) => val.trim())
      .pipe(z.string().max(1500, 'Delivery notes must not exceed 1500 characters'))
      .default(''),
    lines: z
      .array(checkoutV2OrderLineSchema)
      .min(1, 'At least one item is required for checkout')
      .max(20, 'Checkout supports at most 20 items per order'),
  })
  .strict();

export type CheckoutV2OrderLine = z.infer<typeof checkoutV2OrderLineSchema>;
export type CheckoutV2OrderBody = z.infer<typeof checkoutV2OrderBodySchema>;

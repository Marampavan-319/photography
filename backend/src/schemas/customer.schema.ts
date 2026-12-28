import { z } from 'zod';
import { sanitizeText } from '../utils/sanitize';
import { sanitizedNonEmptyString } from './common.schema';

export const MAX_SAVED_ADDRESSES = 20;
export const MAX_WISHLIST_ITEMS = 100;
export const MAX_CUSTOMER_STATE_PAYLOAD_BYTES = 64 * 1024;

export const updateCustomerProfileBodySchema = z
  .object({
    name: z
      .string()
      .transform((val) => sanitizeText(val))
      .pipe(
        z
          .string()
          .min(2, 'Full name must be at least 2 characters long')
          .max(150, 'Full name must not exceed 150 characters'),
      )
      .optional(),
    phone: z
      .string()
      .transform((val) => sanitizeText(val))
      .pipe(
        z
          .string()
          .min(7, 'Phone number must be at least 7 characters long')
          .max(35, 'Phone number must not exceed 35 characters')
          .regex(/^[+\d\s().-]+$/, 'Phone number contains invalid characters'),
      )
      .optional(),
    city: z
      .string()
      .transform((val) => sanitizeText(val))
      .pipe(z.string().max(100, 'City must not exceed 100 characters'))
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.name === undefined && data.phone === undefined && data.city === undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'At least one of name, phone, or city must be provided',
      });
    }
  });

export const savedAddressSchema = z
  .object({
    id: sanitizedNonEmptyString(100),
    label: sanitizedNonEmptyString(60),
    recipientName: sanitizedNonEmptyString(120),
    street: sanitizedNonEmptyString(300),
    city: sanitizedNonEmptyString(100),
    state: sanitizedNonEmptyString(100),
    pincode: sanitizedNonEmptyString(20),
    phone: sanitizedNonEmptyString(30),
    isDefault: z.boolean(),
  })
  .strict();

export const updateCustomerStateBodySchema = z
  .object({
    addresses: z
      .array(savedAddressSchema)
      .max(MAX_SAVED_ADDRESSES, `Cannot store more than ${MAX_SAVED_ADDRESSES} saved addresses`)
      .optional(),
    wishlist: z
      .array(sanitizedNonEmptyString(120))
      .max(MAX_WISHLIST_ITEMS, `Wishlist cannot exceed ${MAX_WISHLIST_ITEMS} items`)
      .transform((items) => [...new Set(items)])
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.addresses === undefined && data.wishlist === undefined) {
      ctx.addIssue({
        code: 'custom',
        message: 'At least one of addresses or wishlist must be provided',
      });
      return;
    }

    if (data.addresses) {
      const defaultCount = data.addresses.filter((addr) => addr.isDefault).length;
      if (defaultCount > 1) {
        ctx.addIssue({
          code: 'custom',
          path: ['addresses'],
          message: 'Only one saved address may be marked as default',
        });
      }
    }

    const byteLength = Buffer.byteLength(JSON.stringify(data), 'utf8');
    if (byteLength > MAX_CUSTOMER_STATE_PAYLOAD_BYTES) {
      ctx.addIssue({
        code: 'custom',
        message: `Customer state payload exceeds maximum size of ${MAX_CUSTOMER_STATE_PAYLOAD_BYTES} bytes`,
      });
    }
  });

export type UpdateCustomerProfileBody = z.infer<typeof updateCustomerProfileBodySchema>;
export type SavedAddressInput = z.infer<typeof savedAddressSchema>;
export type UpdateCustomerStateBody = z.infer<typeof updateCustomerStateBodySchema>;

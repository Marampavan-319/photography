import { z } from 'zod';
import { sanitizeText } from '../utils/sanitize';
import { sanitizedNonEmptyString } from './common.schema';

export const MAX_CART_ITEMS = 20;
export const MAX_TOTAL_CART_QUANTITY = 200;
export const MAX_CART_PAYLOAD_BYTES = 64 * 1024;

const googleDriveLinkSchema = sanitizedNonEmptyString(2000).refine((value) => {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return false;
    }
    if (parsed.username || parsed.password) {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    return host === 'drive.google.com' || host === 'www.drive.google.com';
  } catch {
    return false;
  }
}, 'Google Drive link must be a valid URL on drive.google.com');

const optionalSanitizedText = (maxLength: number) =>
  z
    .string()
    .transform((val) => sanitizeText(val))
    .pipe(z.string().max(maxLength));

const uploadedPhotoMetaSchema = z
  .object({
    fileName: sanitizedNonEmptyString(255),
    fileSize: z.number().int().min(1).max(10 * 1024 * 1024),
    mimeType: sanitizedNonEmptyString(100),
    storagePath: sanitizedNonEmptyString(500).optional(),
    dataUrl: sanitizedNonEmptyString(32_768).optional(),
  })
  .strict();

const uploadedPhotoGroupSchema = z
  .object({
    groupId: sanitizedNonEmptyString(100),
    groupLabel: sanitizedNonEmptyString(150),
    requiredCount: z.number().int().min(1).max(100),
    minRequiredCount: z.number().int().min(1).max(100).optional(),
    photos: z.array(uploadedPhotoMetaSchema).max(50),
    submissionType: z.enum(['upload', 'drive']).optional(),
    googleDriveLink: googleDriveLinkSchema.optional(),
  })
  .strict()
  .superRefine((group, ctx) => {
    if (group.submissionType === 'drive' && !group.googleDriveLink) {
      ctx.addIssue({
        code: 'custom',
        path: ['googleDriveLink'],
        message: 'Google Drive link is required when submissionType is drive',
      });
    }
    if (group.submissionType === 'upload' && group.googleDriveLink) {
      ctx.addIssue({
        code: 'custom',
        path: ['googleDriveLink'],
        message: 'Google Drive link cannot be supplied when submissionType is upload',
      });
    }
  });

export const cartItemSchema = z
  .object({
    cartItemId: sanitizedNonEmptyString(120),
    productId: sanitizedNonEmptyString(120),
    name: sanitizedNonEmptyString(200),
    category: sanitizedNonEmptyString(100),
    price: z.number().finite().min(0).max(10_000_000),
    qty: z.number().int().min(1).max(100),
    img: sanitizedNonEmptyString(500),
    meta: optionalSanitizedText(500).default(''),
    options: z
      .record(sanitizedNonEmptyString(80), sanitizedNonEmptyString(200))
      .refine((record) => Object.keys(record).length <= 20, 'Too many product options')
      .default({}),
    monogram: optionalSanitizedText(100).optional(),
    uploadedPhoto: uploadedPhotoMetaSchema.optional(),
    uploadedPhotos: z.array(uploadedPhotoGroupSchema).max(20).optional(),
    googleDriveLink: googleDriveLinkSchema.optional(),
    isCombo: z.boolean().optional(),
    comboSlug: sanitizedNonEmptyString(120).optional(),
    comboOptionId: sanitizedNonEmptyString(120).optional(),
    priceNote: optionalSanitizedText(300).optional(),
  })
  .strict();

export const updateSavedCartBodySchema = z
  .object({
    items: z
      .array(cartItemSchema)
      .max(MAX_CART_ITEMS, `Cart cannot contain more than ${MAX_CART_ITEMS} distinct items`),
  })
  .strict()
  .superRefine((data, ctx) => {
    const totalQty = data.items.reduce((sum, item) => sum + item.qty, 0);
    if (totalQty > MAX_TOTAL_CART_QUANTITY) {
      ctx.addIssue({
        code: 'custom',
        path: ['items'],
        message: `Total cart quantity cannot exceed ${MAX_TOTAL_CART_QUANTITY}`,
      });
    }

    const byteLength = Buffer.byteLength(JSON.stringify(data), 'utf8');
    if (byteLength > MAX_CART_PAYLOAD_BYTES) {
      ctx.addIssue({
        code: 'custom',
        path: ['items'],
        message: `Cart payload exceeds maximum size of ${MAX_CART_PAYLOAD_BYTES} bytes`,
      });
    }
  });

export type CartItemInput = z.infer<typeof cartItemSchema>;
export type UpdateSavedCartBody = z.infer<typeof updateSavedCartBodySchema>;

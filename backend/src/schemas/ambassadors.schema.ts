import { z } from 'zod';
import { paginationQuerySchema, sanitizedNonEmptyString } from './common.schema';
import { updateCustomerProfileBodySchema } from './customer.schema';

const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function normalizeDateBoundary(raw: string, boundary: 'start' | 'end'): string | null {
  if (DATE_ONLY_REGEX.test(raw)) {
    const iso = boundary === 'start' ? `${raw}T00:00:00.000Z` : `${raw}T23:59:59.999Z`;
    const parsed = Date.parse(iso);
    if (Number.isNaN(parsed)) return null;
    // Reject calendar rollovers like 2026-02-31
    if (new Date(parsed).toISOString().slice(0, 10) !== raw) return null;
    return iso;
  }

  const parsed = Date.parse(raw);
  if (Number.isNaN(parsed)) {
    return null;
  }
  return new Date(parsed).toISOString();
}

const dateFilterSchema = (boundary: 'start' | 'end', label: string) =>
  sanitizedNonEmptyString(64)
    .transform((val) => normalizeDateBoundary(val, boundary))
    .refine((val): val is string => val !== null, `${label} must be a valid ISO-8601 date or timestamp`);

import { sanitizeText } from '../utils/sanitize';

const optionalTrimmedNullable = (maxLen: number) =>
  z
    .union([
      z.null(),
      z
        .string()
        .transform((val) => sanitizeText(val))
        .pipe(z.string().max(maxLen)),
    ])
    .optional();

const socialLinksSchema = z
  .union([
    z.null(),
    z
      .record(
        z.string().trim().min(1).max(40),
        z
          .string()
          .transform((val) => sanitizeText(val))
          .pipe(z.string().max(500)),
      )
      .refine((obj) => Object.keys(obj).length <= 10, 'At most 10 social links are supported'),
  ])
  .optional();

/**
 * Strict validation schema for Ambassador self-profile updates.
 * Supports `photo_profiles` (`name`, `phone`, `city`) and existing `photo_ambassadors`
 * columns (`socialLinks`, `bio`, `college`, `pincode`), rejecting empty updates as well
 * as unknown or protected fields (`email`, `userId`, `referralCode`, `active`, etc.).
 */
export const updateAmbassadorProfileBodySchema = updateCustomerProfileBodySchema
  .extend({
    socialLinks: socialLinksSchema,
    bio: optionalTrimmedNullable(1000),
    college: optionalTrimmedNullable(200),
    pincode: z
      .union([
        z.null(),
        z
          .string()
          .transform((val) => sanitizeText(val))
          .pipe(
            z
              .string()
              .refine(
                (val) => val === '' || /^[A-Za-z0-9\s-]{3,12}$/.test(val),
                'Pincode format is invalid',
              ),
          ),
      ])
      .optional(),
  })
  .strict()
  .refine(
    (data) =>
      data.name !== undefined ||
      data.phone !== undefined ||
      data.city !== undefined ||
      data.socialLinks !== undefined ||
      data.bio !== undefined ||
      data.college !== undefined ||
      data.pincode !== undefined,
    { message: 'At least one profile field must be provided for update' },
  );

/**
 * Validated pagination and optional date-range query schema for
 * `GET /api/v1/ambassadors/me/referrals` (`page` >= 1, `limit` 1..100, optional `from` / `to`).
 */
export const listAmbassadorReferralsQuerySchema = paginationQuerySchema
  .extend({
    from: dateFilterSchema('start', 'from').optional(),
    to: dateFilterSchema('end', 'to').optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.from && data.to && Date.parse(data.from) > Date.parse(data.to)) {
      ctx.addIssue({
        code: 'custom',
        path: ['from'],
        message: 'from date must be less than or equal to to date',
      });
    }
  });

export type UpdateAmbassadorProfileBody = z.infer<typeof updateAmbassadorProfileBodySchema>;
export type ListAmbassadorReferralsQuery = z.infer<typeof listAmbassadorReferralsQuerySchema>;

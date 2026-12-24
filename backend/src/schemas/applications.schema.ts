import { z } from 'zod';
import { sanitizeText } from '../utils/sanitize';
import { paginationQuerySchema } from './common.schema';

export const createAmbassadorApplicationBodySchema = z
  .object({
    full_name: z
      .string()
      .transform((val) => sanitizeText(val))
      .pipe(
        z
          .string()
          .min(2, 'Full name must be at least 2 characters long')
          .max(150, 'Full name must not exceed 150 characters'),
      ),
    phone: z
      .string()
      .transform((val) => sanitizeText(val))
      .pipe(
        z
          .string()
          .min(7, 'Phone number must be at least 7 characters long')
          .max(35, 'Phone number must not exceed 35 characters')
          .regex(/^[+\d\s().-]+$/, 'Phone number contains invalid characters'),
      ),
    social: z
      .string()
      .transform((val) => sanitizeText(val))
      .pipe(
        z
          .string()
          .min(1, 'Social profile link or handle is required')
          .max(500, 'Social details must not exceed 500 characters'),
      ),
    reason: z
      .string()
      .transform((val) => sanitizeText(val))
      .pipe(
        z
          .string()
          .min(3, 'Reason must be at least 3 characters long')
          .max(2000, 'Reason must not exceed 2000 characters'),
      ),
    experience: z
      .string()
      .transform((val) => sanitizeText(val))
      .pipe(z.string().max(1500, 'Experience must not exceed 1500 characters'))
      .optional()
      .default(''),
    college: z
      .string()
      .transform((val) => sanitizeText(val))
      .pipe(z.string().max(200, 'College must not exceed 200 characters'))
      .optional(),
    pincode: z
      .string()
      .transform((val) => sanitizeText(val))
      .pipe(
        z
          .string()
          .refine(
            (val) => val === '' || /^[A-Za-z0-9\s-]{3,12}$/.test(val),
            'Pincode format is invalid',
          ),
      )
      .optional(),
  })
  .strict();

export const listNotificationsQuerySchema = paginationQuerySchema.strict();

export type CreateAmbassadorApplicationBody = z.infer<typeof createAmbassadorApplicationBodySchema>;
export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;

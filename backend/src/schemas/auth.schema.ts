import { z } from 'zod';
import { sanitizeText } from '../utils/sanitize';

const emailSchema = z
  .string()
  .transform((val) => sanitizeText(val).toLowerCase())
  .pipe(
    z
      .string()
      .min(1, 'Email is required')
      .max(320, 'Email must not exceed 320 characters')
      .email('Invalid email address'),
  );

export const registerBodySchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long')
    .max(128, 'Password must not exceed 128 characters')
    .refine((val) => !val.includes('\u0000'), 'Password contains invalid characters'),
});

export const loginBodySchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(1, 'Password is required')
    .max(128, 'Password must not exceed 128 characters')
    .refine((val) => !val.includes('\u0000'), 'Password contains invalid characters'),
});

export type RegisterBody = z.infer<typeof registerBodySchema>;
export type LoginBody = z.infer<typeof loginBodySchema>;

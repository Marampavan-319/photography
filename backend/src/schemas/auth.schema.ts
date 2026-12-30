import { z } from 'zod';
import { sanitizeText } from '../utils/sanitize';
import { sanitizedNonEmptyString } from './common.schema';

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

const optionalNameSchema = z
  .string()
  .transform((val) => sanitizeText(val))
  .pipe(
    z
      .string()
      .min(2, 'Name must be at least 2 characters long')
      .max(150, 'Name must not exceed 150 characters'),
  )
  .optional();

const optionalPhoneSchema = z
  .string()
  .transform((val) => sanitizeText(val))
  .pipe(
    z
      .string()
      .min(7, 'Phone number must be at least 7 characters long')
      .max(35, 'Phone number must not exceed 35 characters')
      .regex(/^[+\d\s().-]+$/, 'Phone number contains invalid characters'),
  )
  .optional();

export const registerBodySchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long')
    .max(128, 'Password must not exceed 128 characters')
    .refine((val) => !val.includes('\u0000'), 'Password contains invalid characters'),
  name: optionalNameSchema,
  phone: optionalPhoneSchema,
});

export const loginBodySchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(1, 'Password is required')
    .max(128, 'Password must not exceed 128 characters')
    .refine((val) => !val.includes('\u0000'), 'Password contains invalid characters'),
});

export const logoutBodySchema = z
  .object({
    scope: z.enum(['global', 'local', 'others']).default('global'),
  })
  .strict()
  .optional()
  .transform((val) => val ?? { scope: 'global' as const });

export const forgotPasswordBodySchema = z
  .object({
    email: emailSchema,
    redirectTo: sanitizedNonEmptyString(500).optional(),
  })
  .strict();

export const updatePasswordBodySchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, 'Current password is required')
      .max(128, 'Current password must not exceed 128 characters')
      .refine((val) => !val.includes('\u0000'), 'Current password contains invalid characters')
      .optional(),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters long')
      .max(128, 'New password must not exceed 128 characters')
      .refine((val) => !val.includes('\u0000'), 'New password contains invalid characters'),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.currentPassword !== undefined && data.currentPassword === data.newPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['newPassword'],
        message: 'New password must be different from your current password',
      });
    }
  });

export type RegisterBody = z.infer<typeof registerBodySchema>;
export type LoginBody = z.infer<typeof loginBodySchema>;
export type LogoutBody = z.infer<typeof logoutBodySchema>;
export type ForgotPasswordBody = z.infer<typeof forgotPasswordBodySchema>;
export type UpdatePasswordBody = z.infer<typeof updatePasswordBodySchema>;

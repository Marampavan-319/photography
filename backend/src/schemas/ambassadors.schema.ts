import { z } from 'zod';
import { paginationQuerySchema } from './common.schema';
import {
  updateCustomerProfileBodySchema,
  type UpdateCustomerProfileBody,
} from './customer.schema';

/**
 * Strict validation schema for Ambassador self-profile updates.
 * Reuses `photo_profiles` column rules (`name`, `phone`, `city`), rejecting empty updates
 * as well as unknown or protected fields (`email`, `userId`, `referralCode`, `active`, etc.).
 */
export const updateAmbassadorProfileBodySchema = updateCustomerProfileBodySchema;

/**
 * Validated pagination query schema for `GET /api/v1/ambassadors/me/referrals`
 * (`page` >= 1, `limit` 1..100, default `page = 1`, `limit = 20`).
 */
export const listAmbassadorReferralsQuerySchema = paginationQuerySchema.strict();

export type UpdateAmbassadorProfileBody = UpdateCustomerProfileBody;
export type ListAmbassadorReferralsQuery = z.infer<typeof listAmbassadorReferralsQuerySchema>;

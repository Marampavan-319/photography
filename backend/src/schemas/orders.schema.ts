import { z } from 'zod';
import { paginationQuerySchema, uuidSchema } from './common.schema';

export const ordersQuerySchema = paginationQuerySchema.strict();

export const orderParamsSchema = z
  .object({
    id: uuidSchema,
  })
  .strict();

export type OrdersQuery = z.infer<typeof ordersQuerySchema>;
export type OrderParams = z.infer<typeof orderParamsSchema>;

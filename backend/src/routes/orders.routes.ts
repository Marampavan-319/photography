import type { SupabaseClient } from '@supabase/supabase-js';
import { Router, type Request, type RequestHandler, type Response } from 'express';
import type { EnvConfig } from '../config/env';
import { HTTP_STATUS } from '../constants/http';
import { createOrdersController } from '../controllers/orders.controller';
import { createAuthenticateMiddleware } from '../middleware/authenticate';
import { createRoleGuard } from '../middleware/authorize';
import { validateRequest } from '../middleware/validate';
import {
  executeCustomerV2Checkout,
  getCustomerV2OrderById,
  getCustomerV2OrderHistory,
  listCustomerV2Orders,
} from '../repositories/orders-v2.repository';
import {
  checkoutOrderBodySchema,
  checkoutV2OrderBodySchema,
  orderParamsSchema,
  ordersQuerySchema,
  type CheckoutV2OrderBody,
  type OrderParams,
  type OrdersQuery,
} from '../schemas/orders.schema';
import { createAccessContextResolver } from '../services/access.service';
import type { PortalRole } from '../types/auth';
import { NotFoundError, UnauthorizedError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/response';

export interface OrdersRouterDependencies {
  config: EnvConfig;
  supabaseClient: SupabaseClient | null;
  requireRole?: (...allowedRoles: PortalRole[]) => RequestHandler;
}

export function createOrdersRouter({
  config,
  supabaseClient,
  requireRole = createRoleGuard({ resolveAccessContext: createAccessContextResolver() }),
}: OrdersRouterDependencies): Router {
  const router = Router();
  const controller = createOrdersController();
  const authenticate = createAuthenticateMiddleware({ config, supabaseClient });

  router.use(authenticate);
  router.use(requireRole('customer'));

  // Existing v2 orders & checkout (no DB changes; referralCode intentionally unsupported on 6-arg photo_checkout_v2).
  router.post(
    '/v2/checkout',
    validateRequest({ body: checkoutV2OrderBodySchema }),
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.user || !req.supabase) throw new UnauthorizedError('Authentication required');
      const body = res.locals.validated?.body as CheckoutV2OrderBody;
      const order = await executeCustomerV2Checkout(req.supabase, req.user.id, body);
      sendSuccess(res, { order }, HTTP_STATUS.CREATED, {
        message: 'Order placed successfully',
      });
    }),
  );
  router.get(
    '/v2',
    validateRequest({ query: ordersQuerySchema }),
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.user || !req.supabase) throw new UnauthorizedError('Authentication required');
      const query = res.locals.validated?.query as OrdersQuery;
      const result = await listCustomerV2Orders(req.supabase, req.user.id, query);
      sendSuccess(res, result, HTTP_STATUS.OK);
    }),
  );
  router.get(
    '/v2/:id',
    validateRequest({ params: orderParamsSchema }),
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.user || !req.supabase) throw new UnauthorizedError('Authentication required');
      const params = res.locals.validated?.params as OrderParams;
      const order = await getCustomerV2OrderById(req.supabase, req.user.id, params.id);
      if (!order) throw new NotFoundError('Order not found');
      sendSuccess(res, { order }, HTTP_STATUS.OK);
    }),
  );
  router.get(
    '/v2/:id/history',
    validateRequest({ params: orderParamsSchema }),
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.user || !req.supabase) throw new UnauthorizedError('Authentication required');
      const params = res.locals.validated?.params as OrderParams;
      const history = await getCustomerV2OrderHistory(req.supabase, req.user.id, params.id);
      if (!history) throw new NotFoundError('Order not found');
      sendSuccess(res, { orderId: params.id, history }, HTTP_STATUS.OK);
    }),
  );

  router.post(
    '/checkout',
    validateRequest({ body: checkoutOrderBodySchema }),
    asyncHandler(controller.checkout),
  );
  router.get(
    '/',
    validateRequest({ query: ordersQuerySchema }),
    asyncHandler(controller.list),
  );
  router.get(
    '/:id',
    validateRequest({ params: orderParamsSchema }),
    asyncHandler(controller.getById),
  );
  router.get(
    '/:id/history',
    validateRequest({ params: orderParamsSchema }),
    asyncHandler(controller.getHistory),
  );

  return router;
}

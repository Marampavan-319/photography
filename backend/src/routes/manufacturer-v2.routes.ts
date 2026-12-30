import type { SupabaseClient } from '@supabase/supabase-js';
import { Router, type Request, type RequestHandler, type Response } from 'express';
import type { EnvConfig } from '../config/env';
import { HTTP_STATUS } from '../constants/http';
import { createAuthenticateMiddleware } from '../middleware/authenticate';
import { createRoleGuard } from '../middleware/authorize';
import { validateRequest } from '../middleware/validate';
import {
  v2ManufacturerStageBodySchema,
  v2OrderIdParamsSchema,
  v2OrderListQuerySchema,
  v2PhotoSignedUrlsBodySchema,
  v2SupportListQuerySchema,
  v2SupportUpdateBodySchema,
  type V2ManufacturerStageBody,
  type V2OrderListQuery,
  type V2PhotoSignedUrlsBody,
  type V2SupportListQuery,
  type V2SupportUpdateBody,
} from '../schemas/v2.schema';
import { createAccessContextResolver } from '../services/access.service';
import {
  getManufacturerV2Dashboard,
  getV2OrderById,
  getV2OwnProfile,
  listV2Inventory,
  listV2Orders,
  listV2SupportTickets,
  manufacturerUpdateOrderStage,
  signOrderPhotosForManufacturer,
  updateV2SupportTicketStatus,
} from '../services/v2.service';
import type { PortalRole } from '../types/auth';
import { NotFoundError, UnauthorizedError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/response';

export interface ManufacturerV2RouterDependencies {
  config: EnvConfig;
  supabaseClient: SupabaseClient | null;
  requireRole?: (...allowedRoles: PortalRole[]) => RequestHandler;
}

export function createManufacturerV2Router({
  config,
  supabaseClient,
  requireRole = createRoleGuard({ resolveAccessContext: createAccessContextResolver() }),
}: ManufacturerV2RouterDependencies): Router {
  const router = Router();
  const authenticate = createAuthenticateMiddleware({ config, supabaseClient });

  router.use(authenticate);
  router.use(requireRole('manufacturer'));

  router.get(
    '/profile',
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.user || !req.supabase) throw new UnauthorizedError('Authentication required');
      const profile = await getV2OwnProfile(req.supabase, req.user.id);
      sendSuccess(res, { profile }, HTTP_STATUS.OK);
    }),
  );

  router.get(
    '/dashboard',
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.user || !req.supabase) throw new UnauthorizedError('Authentication required');
      const data = await getManufacturerV2Dashboard(req.supabase, req.user.id);
      sendSuccess(res, data, HTTP_STATUS.OK);
    }),
  );

  router.get(
    '/orders',
    validateRequest({ query: v2OrderListQuerySchema }),
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.user || !req.supabase) throw new UnauthorizedError('Authentication required');
      const query = res.locals.validated?.query as V2OrderListQuery;
      const data = await listV2Orders(req.supabase, query, {
        manufacturerId: req.user.id,
        includeCustomerContact: false,
      });
      sendSuccess(res, data, HTTP_STATUS.OK);
    }),
  );

  router.get(
    '/orders/:id',
    validateRequest({ params: v2OrderIdParamsSchema }),
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.user || !req.supabase) throw new UnauthorizedError('Authentication required');
      const { id } = res.locals.validated?.params as { id: string };
      const order = await getV2OrderById(req.supabase, id, {
        manufacturerId: req.user.id,
        includeCustomerContact: false,
      });
      if (!order) throw new NotFoundError('Order not found');
      sendSuccess(res, { order }, HTTP_STATUS.OK);
    }),
  );

  router.patch(
    '/orders/:id/stage',
    validateRequest({ params: v2OrderIdParamsSchema, body: v2ManufacturerStageBodySchema }),
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.user || !req.supabase) throw new UnauthorizedError('Authentication required');
      const { id } = res.locals.validated?.params as { id: string };
      const body = res.locals.validated?.body as V2ManufacturerStageBody;
      const data = await manufacturerUpdateOrderStage(req.supabase, req.user.id, id, body);
      sendSuccess(res, data, HTTP_STATUS.OK, { message: 'Order stage updated' });
    }),
  );

  router.post(
    '/orders/:id/photos/signed-urls',
    validateRequest({ params: v2OrderIdParamsSchema, body: v2PhotoSignedUrlsBodySchema }),
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.user || !req.supabase) throw new UnauthorizedError('Authentication required');
      const { id } = res.locals.validated?.params as { id: string };
      const body = res.locals.validated?.body as V2PhotoSignedUrlsBody;
      const data = await signOrderPhotosForManufacturer(req.supabase, req.user.id, id, body);
      sendSuccess(res, data, HTTP_STATUS.OK);
    }),
  );

  router.get(
    '/inventory',
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.supabase) throw new UnauthorizedError('Authentication required');
      const items = await listV2Inventory(req.supabase);
      sendSuccess(res, { items }, HTTP_STATUS.OK);
    }),
  );

  router.get(
    '/support',
    validateRequest({ query: v2SupportListQuerySchema }),
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.supabase) throw new UnauthorizedError('Authentication required');
      const query = res.locals.validated?.query as V2SupportListQuery;
      const data = await listV2SupportTickets(req.supabase, query);
      sendSuccess(res, data, HTTP_STATUS.OK);
    }),
  );

  router.patch(
    '/support/:id',
    validateRequest({ params: v2OrderIdParamsSchema, body: v2SupportUpdateBodySchema }),
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.supabase) throw new UnauthorizedError('Authentication required');
      const { id } = res.locals.validated?.params as { id: string };
      const body = res.locals.validated?.body as V2SupportUpdateBody;
      await updateV2SupportTicketStatus(req.supabase, id, body.status);
      sendSuccess(res, { id, status: body.status }, HTTP_STATUS.OK, {
        message: 'Support ticket updated',
      });
    }),
  );

  return router;
}

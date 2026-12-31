import type { SupabaseClient } from '@supabase/supabase-js';
import { Router, type Request, type RequestHandler, type Response } from 'express';
import type { EnvConfig } from '../config/env';
import { HTTP_STATUS } from '../constants/http';
import { createAuthenticateMiddleware } from '../middleware/authenticate';
import { createRoleGuard } from '../middleware/authorize';
import { validateRequest } from '../middleware/validate';
import {
  updateCustomerProfileBodySchema,
  type UpdateCustomerProfileBody,
} from '../schemas/customer.schema';
import { updateCustomerProfile } from '../repositories/customer.repository';
import {
  v2CreateManufacturerBodySchema,
  v2CustomersListQuerySchema,
  v2InventorySkuParamsSchema,
  v2OrderAssignBodySchema,
  v2OrderIdParamsSchema,
  v2OrderListQuerySchema,
  v2OrderUpdateBodySchema,
  v2PhotoSignedUrlsBodySchema,
  v2StaffIdParamsSchema,
  v2StaffStatusBodySchema,
  v2StockHistoryQuerySchema,
  v2StockUpdateBodySchema,
  v2SupportListQuerySchema,
  v2SupportUpdateBodySchema,
  type V2CreateManufacturerBody,
  type V2CustomersListQuery,
  type V2OrderAssignBody,
  type V2OrderListQuery,
  type V2OrderUpdateBody,
  type V2PhotoSignedUrlsBody,
  type V2StaffStatusBody,
  type V2StockHistoryQuery,
  type V2StockUpdateBody,
  type V2SupportListQuery,
  type V2SupportUpdateBody,
} from '../schemas/v2.schema';
import { createAccessContextResolver } from '../services/access.service';
import {
  provisionManufacturerAccount,
  type AdminProvisioningClientFactory,
} from '../services/manufacturer-provisioning.service';
import {
  adminAssignOrder,
  adminUpdateOrder,
  getAdminV2Dashboard,
  getV2OrderById,
  getV2OwnProfile,
  listV2AdminCustomers,
  listV2AdminManufacturers,
  listV2Inventory,
  listV2Orders,
  listV2StockHistory,
  listV2SupportTickets,
  setV2ManufacturerActive,
  signOrderPhotosForAdmin,
  updateV2Stock,
  updateV2SupportTicketStatus,
} from '../services/v2.service';
import type { PortalRole } from '../types/auth';
import { NotFoundError, UnauthorizedError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { sendSuccess } from '../utils/response';

export interface AdminV2RouterDependencies {
  config: EnvConfig;
  supabaseClient: SupabaseClient | null;
  requireRole?: (...allowedRoles: PortalRole[]) => RequestHandler;
  adminProvisioningClientFactory?: AdminProvisioningClientFactory;
}

export function createAdminV2Router({
  config,
  supabaseClient,
  requireRole = createRoleGuard({ resolveAccessContext: createAccessContextResolver() }),
  adminProvisioningClientFactory,
}: AdminV2RouterDependencies): Router {
  const router = Router();
  const authenticate = createAuthenticateMiddleware({ config, supabaseClient });

  router.use(authenticate);
  router.use(requireRole('admin'));

  router.get(
    '/profile',
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.user || !req.supabase) throw new UnauthorizedError('Authentication required');
      const profile = await getV2OwnProfile(req.supabase, req.user.id);
      sendSuccess(res, { profile }, HTTP_STATUS.OK);
    }),
  );

  router.patch(
    '/profile',
    validateRequest({ body: updateCustomerProfileBodySchema }),
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.user || !req.supabase) throw new UnauthorizedError('Authentication required');
      const body = res.locals.validated?.body as UpdateCustomerProfileBody;
      await updateCustomerProfile(req.supabase, req.user.id, body);
      const profile = await getV2OwnProfile(req.supabase, req.user.id);
      sendSuccess(res, { profile }, HTTP_STATUS.OK, { message: 'Profile updated' });
    }),
  );

  router.get(
    '/dashboard',
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.supabase) throw new UnauthorizedError('Authentication required');
      const data = await getAdminV2Dashboard(req.supabase);
      sendSuccess(res, data, HTTP_STATUS.OK);
    }),
  );

  router.get(
    '/orders',
    validateRequest({ query: v2OrderListQuerySchema }),
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.supabase) throw new UnauthorizedError('Authentication required');
      const query = res.locals.validated?.query as V2OrderListQuery;
      const data = await listV2Orders(req.supabase, query, { includeCustomerContact: true });
      sendSuccess(res, data, HTTP_STATUS.OK);
    }),
  );

  router.get(
    '/orders/:id',
    validateRequest({ params: v2OrderIdParamsSchema }),
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.supabase) throw new UnauthorizedError('Authentication required');
      const { id } = res.locals.validated?.params as { id: string };
      const order = await getV2OrderById(req.supabase, id, { includeCustomerContact: true });
      if (!order) throw new NotFoundError('Order not found');
      sendSuccess(res, { order }, HTTP_STATUS.OK);
    }),
  );

  router.patch(
    '/orders/:id/assign',
    validateRequest({ params: v2OrderIdParamsSchema, body: v2OrderAssignBodySchema }),
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.supabase) throw new UnauthorizedError('Authentication required');
      const { id } = res.locals.validated?.params as { id: string };
      const body = res.locals.validated?.body as V2OrderAssignBody;
      const data = await adminAssignOrder(req.supabase, id, body.manufacturerId);
      sendSuccess(res, data, HTTP_STATUS.OK, { message: 'Order assignment updated' });
    }),
  );

  router.patch(
    '/orders/:id',
    validateRequest({ params: v2OrderIdParamsSchema, body: v2OrderUpdateBodySchema }),
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.supabase) throw new UnauthorizedError('Authentication required');
      const { id } = res.locals.validated?.params as { id: string };
      const body = res.locals.validated?.body as V2OrderUpdateBody;
      const data = await adminUpdateOrder(req.supabase, id, body);
      sendSuccess(res, data, HTTP_STATUS.OK, { message: 'Order updated' });
    }),
  );

  router.post(
    '/orders/:id/photos/signed-urls',
    validateRequest({ params: v2OrderIdParamsSchema, body: v2PhotoSignedUrlsBodySchema }),
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.supabase) throw new UnauthorizedError('Authentication required');
      const { id } = res.locals.validated?.params as { id: string };
      const body = res.locals.validated?.body as V2PhotoSignedUrlsBody;
      const data = await signOrderPhotosForAdmin(req.supabase, id, body);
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

  router.patch(
    '/inventory/:sku',
    validateRequest({ params: v2InventorySkuParamsSchema, body: v2StockUpdateBodySchema }),
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.supabase) throw new UnauthorizedError('Authentication required');
      const { sku } = res.locals.validated?.params as { sku: string };
      const body = res.locals.validated?.body as V2StockUpdateBody;
      const result = await updateV2Stock(req.supabase, {
        sku,
        delta: body.delta ?? null,
        reason: body.reason,
        active: body.active ?? null,
      });
      sendSuccess(res, result, HTTP_STATUS.OK, { message: 'Inventory updated' });
    }),
  );

  router.get(
    '/stock-history',
    validateRequest({ query: v2StockHistoryQuerySchema }),
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.supabase) throw new UnauthorizedError('Authentication required');
      const query = res.locals.validated?.query as V2StockHistoryQuery;
      const data = await listV2StockHistory(req.supabase, query);
      sendSuccess(res, data, HTTP_STATUS.OK);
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

  router.get(
    '/customers',
    validateRequest({ query: v2CustomersListQuerySchema }),
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.supabase) throw new UnauthorizedError('Authentication required');
      const query = res.locals.validated?.query as V2CustomersListQuery;
      const data = await listV2AdminCustomers(req.supabase, query);
      sendSuccess(res, data, HTTP_STATUS.OK);
    }),
  );

  router.get(
    '/manufacturers',
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.supabase) throw new UnauthorizedError('Authentication required');
      const data = await listV2AdminManufacturers(req.supabase);
      sendSuccess(res, data, HTTP_STATUS.OK);
    }),
  );

  router.post(
    '/manufacturers',
    validateRequest({ body: v2CreateManufacturerBodySchema }),
    asyncHandler(async (_req: Request, res: Response) => {
      const body = res.locals.validated?.body as V2CreateManufacturerBody;
      const data = await provisionManufacturerAccount(
        config,
        body,
        adminProvisioningClientFactory,
      );
      sendSuccess(res, data, HTTP_STATUS.CREATED, {
        message: 'Manufacturer account created',
      });
    }),
  );

  router.patch(
    '/manufacturers/:id/status',
    validateRequest({ params: v2StaffIdParamsSchema, body: v2StaffStatusBodySchema }),
    asyncHandler(async (req: Request, res: Response) => {
      if (!req.supabase) throw new UnauthorizedError('Authentication required');
      const { id } = res.locals.validated?.params as { id: string };
      const body = res.locals.validated?.body as V2StaffStatusBody;
      await setV2ManufacturerActive(req.supabase, id, body.active);
      sendSuccess(res, { id, active: body.active }, HTTP_STATUS.OK, {
        message: 'Manufacturer status updated',
      });
    }),
  );

  return router;
}

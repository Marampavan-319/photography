import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/http';
import type { OrderParams, OrdersQuery } from '../schemas/orders.schema';
import {
  fetchCustomerOrderDetail,
  fetchCustomerOrderHistory,
  fetchCustomerOrders,
} from '../services/orders.service';
import { UnauthorizedError } from '../utils/AppError';
import { sendSuccess } from '../utils/response';

export function createOrdersController() {
  return {
    async list(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const query = res.locals.validated?.query as OrdersQuery;
      const result = await fetchCustomerOrders(req.supabase, req.user.id, query);
      sendSuccess(res, result, HTTP_STATUS.OK);
    },

    async getById(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const params = res.locals.validated?.params as OrderParams;
      const result = await fetchCustomerOrderDetail(req.supabase, req.user.id, params.id);
      sendSuccess(res, result, HTTP_STATUS.OK);
    },

    async getHistory(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const params = res.locals.validated?.params as OrderParams;
      const result = await fetchCustomerOrderHistory(req.supabase, req.user.id, params.id);
      sendSuccess(res, result, HTTP_STATUS.OK);
    },
  };
}

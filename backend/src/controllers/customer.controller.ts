import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/http';
import type {
  UpdateCustomerProfileBody,
  UpdateCustomerStateBody,
} from '../schemas/customer.schema';
import {
  fetchCustomerProfile,
  fetchCustomerState,
  modifyCustomerProfile,
  saveCustomerState,
} from '../services/customer.service';
import { UnauthorizedError } from '../utils/AppError';
import { sendSuccess } from '../utils/response';

export function createCustomerController() {
  return {
    async getMe(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const result = await fetchCustomerProfile(req.supabase, req.user.id);
      sendSuccess(res, result, HTTP_STATUS.OK);
    },

    async updateMe(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const body = res.locals.validated?.body as UpdateCustomerProfileBody;
      const result = await modifyCustomerProfile(req.supabase, req.user.id, body);
      sendSuccess(res, result, HTTP_STATUS.OK, {
        message: 'Profile details updated successfully',
      });
    },

    async getMyState(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const result = await fetchCustomerState(req.supabase, req.user.id);
      sendSuccess(res, result, HTTP_STATUS.OK);
    },

    async updateMyState(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const body = res.locals.validated?.body as UpdateCustomerStateBody;
      const result = await saveCustomerState(req.supabase, req.user.id, body);
      sendSuccess(res, result, HTTP_STATUS.OK);
    },
  };
}

import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/http';
import type {
  CreateAmbassadorApplicationBody,
  ListNotificationsQuery,
} from '../schemas/applications.schema';
import {
  fetchCustomerNotifications,
  fetchMyAmbassadorApplications,
  submitAmbassadorApplication,
} from '../services/applications.service';
import { UnauthorizedError } from '../utils/AppError';
import { sendSuccess } from '../utils/response';

export function createApplicationsController() {
  return {
    async getMine(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const result = await fetchMyAmbassadorApplications(req.supabase, req.user.id);
      sendSuccess(res, result, HTTP_STATUS.OK);
    },

    async create(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const body = res.locals.validated?.body as CreateAmbassadorApplicationBody;
      const result = await submitAmbassadorApplication(req.supabase, req.user.id, body);
      sendSuccess(res, result, HTTP_STATUS.CREATED, {
        message: 'Ambassador application submitted for review',
      });
    },

    async listNotifications(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const query = res.locals.validated?.query as ListNotificationsQuery | undefined;
      const result = await fetchCustomerNotifications(req.supabase, req.user.id, query);
      sendSuccess(res, result, HTTP_STATUS.OK);
    },
  };
}

import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/http';
import type { CreateSupportBody, ListSupportQuery } from '../schemas/support.schema';
import {
  fetchCustomerSupportTickets,
  submitCustomerSupportTicket,
} from '../services/support.service';
import { UnauthorizedError } from '../utils/AppError';
import { sendSuccess } from '../utils/response';

export function createSupportController() {
  return {
    async list(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const query = res.locals.validated?.query as ListSupportQuery;
      const result = await fetchCustomerSupportTickets(req.supabase, req.user.id, query);
      sendSuccess(res, result, HTTP_STATUS.OK);
    },

    async create(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const body = res.locals.validated?.body as CreateSupportBody;
      const result = await submitCustomerSupportTicket(req.supabase, req.user.id, body);
      sendSuccess(res, result, HTTP_STATUS.CREATED, {
        message: 'Support ticket received. Studio Care will review your inquiry shortly.',
      });
    },
  };
}

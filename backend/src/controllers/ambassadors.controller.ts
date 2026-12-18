import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/http';
import type {
  ListAmbassadorReferralsQuery,
  UpdateAmbassadorProfileBody,
} from '../schemas/ambassadors.schema';
import {
  fetchAmbassadorProfile,
  fetchAmbassadorReferrals,
  modifyAmbassadorProfile,
} from '../services/ambassadors.service';
import { UnauthorizedError } from '../utils/AppError';
import { sendSuccess } from '../utils/response';

export function createAmbassadorsController() {
  return {
    async getMe(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const result = await fetchAmbassadorProfile(req.supabase, req.user.id);
      sendSuccess(res, result, HTTP_STATUS.OK);
    },

    async updateMe(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const body = res.locals.validated?.body as UpdateAmbassadorProfileBody;
      const result = await modifyAmbassadorProfile(req.supabase, req.user.id, body);
      sendSuccess(res, result, HTTP_STATUS.OK, {
        message: 'Ambassador profile updated successfully',
      });
    },

    async listReferrals(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const query = res.locals.validated?.query as ListAmbassadorReferralsQuery;
      const result = await fetchAmbassadorReferrals(req.supabase, req.user.id, query);
      sendSuccess(res, result, HTTP_STATUS.OK);
    },
  };
}

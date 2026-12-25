import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/http';
import type { UpdateSavedCartBody } from '../schemas/cart.schema';
import { fetchSavedCart, saveCart } from '../services/cart.service';
import { UnauthorizedError } from '../utils/AppError';
import { sendSuccess } from '../utils/response';

export function createCartController() {
  return {
    async getCart(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const result = await fetchSavedCart(req.supabase, req.user.id);
      sendSuccess(res, result, HTTP_STATUS.OK);
    },

    async updateCart(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const body = res.locals.validated?.body as UpdateSavedCartBody;
      const result = await saveCart(req.supabase, req.user.id, body);
      sendSuccess(res, result, HTTP_STATUS.OK);
    },
  };
}

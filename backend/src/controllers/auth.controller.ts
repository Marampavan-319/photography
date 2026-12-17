import type { SupabaseClient } from '@supabase/supabase-js';
import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/http';
import type { LoginBody, RegisterBody } from '../schemas/auth.schema';
import {
  getAuthenticatedProfile,
  loginUser,
  registerUser,
} from '../services/auth.service';
import { UnauthorizedError } from '../utils/AppError';
import { sendSuccess } from '../utils/response';

export function createAuthController(supabaseClient: SupabaseClient | null) {
  return {
    async register(_req: Request, res: Response): Promise<void> {
      const body = res.locals.validated?.body as RegisterBody;
      const result = await registerUser(supabaseClient, body);
      const message = result.requiresEmailConfirmation
        ? 'Registration successful. Please check your email to confirm your account.'
        : 'Registration successful';

      sendSuccess(res, result, HTTP_STATUS.CREATED, { message });
    },

    async login(_req: Request, res: Response): Promise<void> {
      const body = res.locals.validated?.body as LoginBody;
      const result = await loginUser(supabaseClient, body);
      sendSuccess(res, result, HTTP_STATUS.OK);
    },

    me(req: Request, res: Response): void {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }
      const result = getAuthenticatedProfile(req.user);
      sendSuccess(res, result, HTTP_STATUS.OK);
    },
  };
}

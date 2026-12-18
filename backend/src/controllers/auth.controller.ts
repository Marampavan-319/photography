import type { SupabaseClient } from '@supabase/supabase-js';
import type { Request, Response } from 'express';
import type { EnvConfig } from '../config/env';
import {
  createRequestScopedSupabaseClientFactory,
  type EphemeralSupabaseClientFactory,
} from '../config/supabase';
import { HTTP_STATUS } from '../constants/http';
import type {
  ForgotPasswordBody,
  LoginBody,
  LogoutBody,
  RegisterBody,
  UpdatePasswordBody,
} from '../schemas/auth.schema';
import {
  fetchAuthenticatedProfile,
  loginUser,
  logoutUser,
  registerUser,
  requestPasswordReset,
  updateUserPassword,
} from '../services/auth.service';
import { UnauthorizedError } from '../utils/AppError';
import { sendSuccess } from '../utils/response';

export interface AuthControllerDependencies {
  config: EnvConfig;
  supabaseClient: SupabaseClient | null;
  authClientFactory?: EphemeralSupabaseClientFactory;
}

export function createAuthController({
  config,
  supabaseClient,
  authClientFactory,
}: AuthControllerDependencies) {
  const createRequestClient = createRequestScopedSupabaseClientFactory(config);
  const authClientOrFactory = authClientFactory ?? supabaseClient;

  return {
    async register(_req: Request, res: Response): Promise<void> {
      const body = res.locals.validated?.body as RegisterBody;
      const result = await registerUser(authClientOrFactory, body);
      const message = result.requiresEmailConfirmation
        ? 'Registration successful. Please check your email to confirm your account.'
        : 'Registration successful';

      sendSuccess(res, result, HTTP_STATUS.CREATED, { message });
    },

    async login(_req: Request, res: Response): Promise<void> {
      const body = res.locals.validated?.body as LoginBody;
      const result = await loginUser(authClientOrFactory, body, createRequestClient);
      sendSuccess(res, result, HTTP_STATUS.OK);
    },

    async me(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const result = await fetchAuthenticatedProfile(req.user, req.supabase);
      sendSuccess(res, result, HTTP_STATUS.OK);
    },

    async logout(req: Request, res: Response): Promise<void> {
      const body = res.locals.validated?.body as LogoutBody | undefined;
      const result = await logoutUser({
        config,
        accessToken: req.accessToken,
        scope: body?.scope,
      });
      sendSuccess(res, result, HTTP_STATUS.OK, { message: 'Logged out successfully' });
    },

    async forgotPassword(_req: Request, res: Response): Promise<void> {
      const body = res.locals.validated?.body as ForgotPasswordBody;
      const result = await requestPasswordReset(authClientOrFactory, config, body);
      sendSuccess(res, result, HTTP_STATUS.OK, {
        message: 'If an account exists for that email, a password recovery link has been sent.',
      });
    },

    async updatePassword(req: Request, res: Response): Promise<void> {
      if (!req.user || !req.supabase) {
        throw new UnauthorizedError('Authentication required');
      }
      const body = res.locals.validated?.body as UpdatePasswordBody;
      const result = await updateUserPassword({
        config,
        supabaseClient: authClientOrFactory,
        scopedClient: req.supabase,
        user: req.user,
        accessToken: req.accessToken,
        input: body,
      });
      sendSuccess(res, result, HTTP_STATUS.OK, { message: 'Password updated successfully' });
    },
  };
}

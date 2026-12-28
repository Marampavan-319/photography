import type { SupabaseClient } from '@supabase/supabase-js';
import type { Request, Response } from 'express';
import type { EnvConfig } from '../config/env';
import { HTTP_STATUS } from '../constants/http';
import { getHealthStatus, getRootStatus } from '../services/health.service';
import { sendSuccess } from '../utils/response';

export function createHealthController(
  config: EnvConfig,
  supabaseClient?: SupabaseClient | null,
) {
  return {
    async getRoot(_req: Request, res: Response): Promise<void> {
      const payload = await getRootStatus(config, supabaseClient);
      sendSuccess(res, payload, HTTP_STATUS.OK, {
        code: 'FOUND',
        message: 'Mindful Photography API is running',
      });
    },
    async getHealth(_req: Request, res: Response): Promise<void> {
      const payload = await getHealthStatus(config, supabaseClient);
      sendSuccess(res, payload, HTTP_STATUS.OK);
    },
  };
}

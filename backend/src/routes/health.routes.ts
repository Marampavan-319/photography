import type { SupabaseClient } from '@supabase/supabase-js';
import { Router } from 'express';
import type { EnvConfig } from '../config/env';
import { createHealthController } from '../controllers/health.controller';
import { asyncHandler } from '../utils/asyncHandler';

export function createHealthRouter(
  config: EnvConfig,
  supabaseClient?: SupabaseClient | null,
): Router {
  const router = Router();
  const controller = createHealthController(config, supabaseClient);

  router.get('/', asyncHandler(controller.getHealth));

  return router;
}

import type { SupabaseClient } from '@supabase/supabase-js';
import { Router } from 'express';
import { createCatalogueController } from '../controllers/catalogue.controller';
import { validateRequest } from '../middleware/validate';
import { catalogueParamsSchema, catalogueQuerySchema } from '../schemas/catalogue.schema';
import { asyncHandler } from '../utils/asyncHandler';

export function createCatalogueRouter(supabaseClient: SupabaseClient | null): Router {
  const router = Router();
  const controller = createCatalogueController(supabaseClient);

  router.get(
    '/',
    validateRequest({ query: catalogueQuerySchema }),
    asyncHandler(controller.list),
  );
  router.get('/inventory', asyncHandler(controller.inventory));
  router.get(
    '/:id',
    validateRequest({ params: catalogueParamsSchema }),
    asyncHandler(controller.getById),
  );

  return router;
}

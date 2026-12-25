import type { SupabaseClient } from '@supabase/supabase-js';
import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/http';
import type { CatalogueParams, CatalogueQuery } from '../schemas/catalogue.schema';
import {
  getCatalogueProductById,
  getCatalogueProducts,
  getPublicV2Inventory,
} from '../services/catalogue.service';
import { sendSuccess } from '../utils/response';

export function createCatalogueController(supabaseClient: SupabaseClient | null) {
  return {
    async list(_req: Request, res: Response): Promise<void> {
      const query = res.locals.validated?.query as CatalogueQuery;
      const result = await getCatalogueProducts(supabaseClient, query);
      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
      sendSuccess(res, result, HTTP_STATUS.OK);
    },

    async inventory(_req: Request, res: Response): Promise<void> {
      const items = await getPublicV2Inventory(supabaseClient);
      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
      sendSuccess(res, { items }, HTTP_STATUS.OK);
    },

    async getById(_req: Request, res: Response): Promise<void> {
      const params = res.locals.validated?.params as CatalogueParams;
      const product = await getCatalogueProductById(supabaseClient, params.id);
      res.setHeader('Cache-Control', 'public, max-age=30, stale-while-revalidate=60');
      sendSuccess(res, { product }, HTTP_STATUS.OK);
    },
  };
}

import type { SupabaseClient } from '@supabase/supabase-js';
import request from 'supertest';
import { describe, expect, it, vi } from 'vitest';
import { createApp } from '../../src/app';
import { parseEnv } from '../../src/config/env';

function createConfiguredEnv() {
  return parseEnv({
    NODE_ENV: 'test',
    CORS_ORIGINS: 'http://localhost:3000',
    SUPABASE_URL: 'https://example-project.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_catalogue_test',
  });
}

describe('Public Catalogue API (/api/v1/catalogue)', () => {
  it('returns 200 with published products and supports category/search query filtering', async () => {
    const config = createConfiguredEnv();
    const rows = [
      {
        id: 'mp-pf-01',
        details: { name: 'Heritage Brass Frame', category: 'Photo Frames' },
        price: 1499,
        stock: 32,
        paused: false,
      },
    ];
    const range = vi.fn().mockResolvedValue({ data: rows, error: null, count: 1 });
    const order = vi.fn().mockReturnValue({ range });
    const or = vi.fn().mockReturnValue({ order, range });
    const eqCategory = vi.fn().mockReturnValue({ or, order, range });
    const eqPublished = vi.fn().mockReturnValue({ eq: eqCategory, or, order, range });
    const select = vi.fn().mockReturnValue({ eq: eqPublished });
    const from = vi.fn().mockReturnValue({ select });
    const supabaseClient = { from } as unknown as SupabaseClient;

    const app = createApp({ config, supabaseClient });
    const response = await request(app).get(
      '/api/v1/catalogue?category=Photo%20Frames&q=Brass&page=1&limit=10',
    );

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      data: {
        items: rows,
        total: 1,
        page: 1,
        limit: 10,
        totalPages: 1,
      },
    });
    expect(eqPublished).toHaveBeenCalledWith('published', true);
    expect(eqCategory).toHaveBeenCalledWith('details->>category', 'Photo Frames');
  });

  it('rejects unsupported query parameters such as published=false with 422 VALIDATION_ERROR', async () => {
    const config = createConfiguredEnv();
    const from = vi.fn();
    const supabaseClient = { from } as unknown as SupabaseClient;
    const app = createApp({ config, supabaseClient });

    const response = await request(app).get('/api/v1/catalogue?published=false');

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(from).not.toHaveBeenCalled();
  });

  it('returns 200 for a published product by ID and 404 when unpublished or absent', async () => {
    const config = createConfiguredEnv();
    const product = {
      id: 'mp-wa-01',
      details: { name: 'Royal Ivory Silk Wedding Album', category: 'Wedding Albums' },
      price: 4899,
      stock: 14,
      paused: false,
    };
    const maybeSingle = vi
      .fn()
      .mockResolvedValueOnce({ data: product, error: null })
      .mockResolvedValueOnce({ data: null, error: null });
    const eqPublished = vi.fn().mockReturnValue({ maybeSingle });
    const eqId = vi.fn().mockReturnValue({ eq: eqPublished });
    const select = vi.fn().mockReturnValue({ eq: eqId });
    const from = vi.fn().mockReturnValue({ select });
    const supabaseClient = { from } as unknown as SupabaseClient;

    const app = createApp({ config, supabaseClient });

    const okRes = await request(app).get('/api/v1/catalogue/mp-wa-01');
    expect(okRes.status).toBe(200);
    expect(okRes.body.data.product).toEqual(product);

    const notFoundRes = await request(app).get('/api/v1/catalogue/mp-draft-99');
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body.error.code).toBe('NOT_FOUND');
    expect(eqPublished).toHaveBeenNthCalledWith(2, 'published', true);
  });

  it('returns 422 VALIDATION_ERROR for invalid product ID characters', async () => {
    const config = createConfiguredEnv();
    const from = vi.fn();
    const supabaseClient = { from } as unknown as SupabaseClient;
    const app = createApp({ config, supabaseClient });

    const response = await request(app).get('/api/v1/catalogue/bad$id!');
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    expect(from).not.toHaveBeenCalled();
  });

  it('masks internal Supabase error details and returns 503 when unconfigured', async () => {
    const unconfiguredApp = createApp({
      config: parseEnv({ NODE_ENV: 'test', CORS_ORIGINS: 'http://localhost:3000' }),
    });
    const unconfRes = await request(unconfiguredApp).get('/api/v1/catalogue');
    expect(unconfRes.status).toBe(503);
    expect(unconfRes.body.error.code).toBe('SERVICE_UNAVAILABLE');

    const config = createConfiguredEnv();
    const range = vi.fn().mockResolvedValue({
      data: null,
      error: { code: 'XX000', message: 'sensitive internal postgres stack details' },
      count: null,
    });
    const order = vi.fn().mockReturnValue({ range });
    const eqPublished = vi.fn().mockReturnValue({ order, range });
    const select = vi.fn().mockReturnValue({ eq: eqPublished });
    const from = vi.fn().mockReturnValue({ select });
    const app = createApp({
      config,
      supabaseClient: { from } as unknown as SupabaseClient,
    });

    const errRes = await request(app).get('/api/v1/catalogue');
    expect(errRes.status).toBe(503);
    expect(errRes.headers['cache-control']).toBeUndefined();
    expect(JSON.stringify(errRes.body)).not.toContain('sensitive internal postgres stack details');
  });

  it('sets safe public Cache-Control headers on GET /api/v1/catalogue', async () => {
    const config = createConfiguredEnv();
    const range = vi.fn().mockResolvedValue({ data: [], error: null, count: 0 });
    const order = vi.fn().mockReturnValue({ range });
    const eqPublished = vi.fn().mockReturnValue({ order, range });
    const select = vi.fn().mockReturnValue({ eq: eqPublished });
    const from = vi.fn().mockReturnValue({ select });
    const app = createApp({
      config,
      supabaseClient: { from } as unknown as SupabaseClient,
    });

    const res = await request(app).get('/api/v1/catalogue');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=30, stale-while-revalidate=60');
  });

  it('returns 200 with active public v2 inventory rows from GET /api/v1/catalogue/inventory', async () => {
    const config = createConfiguredEnv();
    const rawRows = [
      {
        sku: 'combo-department-chronicles-dept-c1',
        product_id: 'dept-c1',
        stock: 9,
        active: true,
      },
      {
        sku: 'product-mp-frames-01-Size=12%20%C3%97%2018',
        product_id: 'mp-frames-01',
        stock: 10,
        active: true,
      },
    ];
    const orderSku = vi.fn().mockResolvedValue({ data: rawRows, error: null });
    const orderProduct = vi.fn().mockReturnValue({ order: orderSku });
    const eqActive = vi.fn().mockReturnValue({ order: orderProduct });
    const select = vi.fn().mockReturnValue({ eq: eqActive });
    const from = vi.fn().mockReturnValue({ select });
    const app = createApp({
      config,
      supabaseClient: { from } as unknown as SupabaseClient,
    });

    const res = await request(app).get('/api/v1/catalogue/inventory');
    expect(res.status).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=30, stale-while-revalidate=60');
    expect(res.body).toMatchObject({
      success: true,
      data: {
        items: [
          {
            sku: 'combo-department-chronicles-dept-c1',
            productId: 'dept-c1',
            stock: 9,
            active: true,
          },
          {
            sku: 'product-mp-frames-01-Size=12%20%C3%97%2018',
            productId: 'mp-frames-01',
            stock: 10,
            active: true,
          },
        ],
      },
    });
    expect(from).toHaveBeenCalledWith('photo_v2_inventory');
    expect(select).toHaveBeenCalledWith('sku, product_id, stock, active');
    expect(eqActive).toHaveBeenCalledWith('active', true);
  });

  it('masks internal errors and returns 503 for GET /api/v1/catalogue/inventory when unconfigured or failing', async () => {
    const unconfiguredApp = createApp({
      config: parseEnv({ NODE_ENV: 'test', CORS_ORIGINS: 'http://localhost:3000' }),
    });
    const unconfRes = await request(unconfiguredApp).get('/api/v1/catalogue/inventory');
    expect(unconfRes.status).toBe(503);
    expect(unconfRes.body.error.code).toBe('SERVICE_UNAVAILABLE');

    const config = createConfiguredEnv();
    const orderSku = vi.fn().mockResolvedValue({
      data: null,
      error: { code: 'XX000', message: 'sensitive internal inventory error' },
    });
    const orderProduct = vi.fn().mockReturnValue({ order: orderSku });
    const eqActive = vi.fn().mockReturnValue({ order: orderProduct });
    const select = vi.fn().mockReturnValue({ eq: eqActive });
    const from = vi.fn().mockReturnValue({ select });
    const app = createApp({
      config,
      supabaseClient: { from } as unknown as SupabaseClient,
    });

    const errRes = await request(app).get('/api/v1/catalogue/inventory');
    expect(errRes.status).toBe(503);
    expect(errRes.headers['cache-control']).toBeUndefined();
    expect(JSON.stringify(errRes.body)).not.toContain('sensitive internal inventory error');
  });
});

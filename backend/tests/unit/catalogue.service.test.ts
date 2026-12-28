import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import {
  getCatalogueProductById,
  getCatalogueProducts,
} from '../../src/services/catalogue.service';
import {
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
} from '../../src/utils/AppError';

function createListClientMock(result: {
  data: unknown[] | null;
  error: { code?: string; message?: string } | null;
  count?: number | null;
}) {
  const range = vi.fn().mockResolvedValue({
    data: result.data,
    error: result.error,
    count: result.count ?? (result.data ? result.data.length : null),
  });
  const order = vi.fn().mockReturnValue({ range });
  const or = vi.fn().mockReturnValue({ order, range, eq: vi.fn(), or: vi.fn() });
  const eqCategory = vi.fn().mockReturnValue({ or, order, range });
  const eqPublished = vi.fn().mockReturnValue({
    eq: eqCategory,
    or,
    order,
    range,
  });
  const select = vi.fn().mockReturnValue({ eq: eqPublished });
  const from = vi.fn().mockReturnValue({ select });

  return {
    client: { from } as unknown as SupabaseClient,
    from,
    select,
    eqPublished,
    eqCategory,
    or,
    order,
    range,
  };
}

describe('Catalogue service', () => {
  it('throws ServiceUnavailableError when Supabase client is null', async () => {
    await expect(
      getCatalogueProducts(null, { page: 1, limit: 20 }),
    ).rejects.toBeInstanceOf(ServiceUnavailableError);

    await expect(getCatalogueProductById(null, 'mp-wa-01')).rejects.toBeInstanceOf(
      ServiceUnavailableError,
    );
  });

  it('lists only published products with JSONB category and sanitized search filters', async () => {
    const sampleRow = {
      id: 'mp-pf-01',
      details: { name: 'Heritage Brass Frame', category: 'Photo Frames' },
      price: 1499,
      stock: 32,
      paused: false,
    };
    const mock = createListClientMock({ data: [sampleRow], error: null, count: 1 });

    const result = await getCatalogueProducts(mock.client, {
      page: 1,
      limit: 10,
      category: 'Photo Frames',
      q: 'Brass, (100%)',
    });

    expect(mock.from).toHaveBeenCalledWith('photo_catalogue');
    expect(mock.select).toHaveBeenCalledWith('id, details, price, stock, paused', {
      count: 'exact',
    });
    expect(mock.eqPublished).toHaveBeenCalledWith('published', true);
    expect(mock.eqCategory).toHaveBeenCalledWith('details->>category', 'Photo Frames');
    expect(mock.or).toHaveBeenCalledWith(
      'details->>name.ilike.%Brass   100\\%%,details->>description.ilike.%Brass   100\\%%,details->>category.ilike.%Brass   100\\%%',
    );
    expect(mock.range).toHaveBeenCalledWith(0, 9);
    expect(result).toEqual({
      items: [sampleRow],
      total: 1,
      page: 1,
      limit: 10,
      totalPages: 1,
    });
  });

  it('throws NotFoundError when product is missing or unpublished', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
    const eqPublished = vi.fn().mockReturnValue({ maybeSingle });
    const eqId = vi.fn().mockReturnValue({ eq: eqPublished });
    const select = vi.fn().mockReturnValue({ eq: eqId });
    const from = vi.fn().mockReturnValue({ select });
    const client = { from } as unknown as SupabaseClient;

    await expect(getCatalogueProductById(client, 'unpublished-id')).rejects.toBeInstanceOf(
      NotFoundError,
    );
    expect(eqId).toHaveBeenCalledWith('id', 'unpublished-id');
    expect(eqPublished).toHaveBeenCalledWith('published', true);
  });

  it('masks internal database errors safely', async () => {
    const mock = createListClientMock({
      data: null,
      error: {
        code: '42501',
        message: 'permission denied for table photo_catalogue internal schema detail',
      },
    });

    let caught: unknown;
    try {
      await getCatalogueProducts(mock.client, { page: 1, limit: 20 });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ForbiddenError);
    expect((caught as Error).message).not.toContain('photo_catalogue');
  });
});

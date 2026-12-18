import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { fetchSavedCart, saveCart } from '../../src/services/cart.service';
import { ForbiddenError, ServiceUnavailableError } from '../../src/utils/AppError';

const SAMPLE_ITEM = {
  cartItemId: 'cart-item-1',
  productId: 'mp-wa-01',
  name: 'Royal Ivory Silk Wedding Album',
  category: 'Wedding Albums',
  price: 4899,
  qty: 2,
  img: '/images/cat_wedding_albums.jpg',
  meta: '10 × 10 in (40 Spreads)',
  options: { 'Album Dimensions': '10 × 10 in (40 Spreads)' },
};

describe('Cart service', () => {
  it('returns empty items and itemCount 0 when no saved cart exists', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({ data: null, error: null });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    const from = vi.fn().mockReturnValue({ select });
    const client = { from } as unknown as SupabaseClient;

    const result = await fetchSavedCart(client, 'user-123');

    expect(from).toHaveBeenCalledWith('photo_saved_cart');
    expect(eq).toHaveBeenCalledWith('user_id', 'user-123');
    expect(result).toEqual({ items: [], itemCount: 0 });
  });

  it('reads existing cart from photo_saved_cart.lines column', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        user_id: 'user-123',
        lines: [SAMPLE_ITEM],
        updated_at: '2026-12-16T06:00:00.000Z',
      },
      error: null,
    });
    const eq = vi.fn().mockReturnValue({ maybeSingle });
    const select = vi.fn().mockReturnValue({ eq });
    const from = vi.fn().mockReturnValue({ select });
    const client = { from } as unknown as SupabaseClient;

    const result = await fetchSavedCart(client, 'user-123');

    expect(from).toHaveBeenCalledWith('photo_saved_cart');
    expect(eq).toHaveBeenCalledWith('user_id', 'user-123');
    expect(result).toEqual({
      items: [SAMPLE_ITEM],
      itemCount: 2,
      updatedAt: '2026-12-16T06:00:00.000Z',
    });
  });

  it('persists cart items in photo_saved_cart.lines using the authenticated user_id', async () => {
    const single = vi.fn().mockResolvedValue({
      data: { user_id: 'user-123', lines: [SAMPLE_ITEM], updated_at: '2026-12-16T06:00:00.000Z' },
      error: null,
    });
    const select = vi.fn().mockReturnValue({ single });
    const upsert = vi.fn().mockReturnValue({ select });
    const from = vi.fn().mockReturnValue({ upsert });
    const client = { from } as unknown as SupabaseClient;

    const result = await saveCart(client, 'user-123', { items: [SAMPLE_ITEM] });

    expect(from).toHaveBeenCalledWith('photo_saved_cart');
    expect(upsert).toHaveBeenCalledWith(
      { user_id: 'user-123', lines: [SAMPLE_ITEM] },
      { onConflict: 'user_id' },
    );
    expect(result).toEqual({
      items: [SAMPLE_ITEM],
      itemCount: 2,
      updatedAt: '2026-12-16T06:00:00.000Z',
    });
  });

  it('masks RLS and transport errors without leaking internal database details', async () => {
    const single = vi.fn().mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'new row violates row-level security policy for table photo_saved_cart' },
    });
    const select = vi.fn().mockReturnValue({ single });
    const upsert = vi.fn().mockReturnValue({ select });
    const from = vi.fn().mockReturnValue({ upsert });
    const client = { from } as unknown as SupabaseClient;

    let caught: unknown;
    try {
      await saveCart(client, 'user-123', { items: [SAMPLE_ITEM] });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ForbiddenError);
    expect((caught as Error).message).not.toContain('photo_saved_cart');

    const rejectingClient = {
      from: vi.fn().mockReturnValue({
        select: vi.fn().mockReturnValue({
          eq: vi.fn().mockReturnValue({
            maybeSingle: vi.fn().mockRejectedValue(new Error('network error')),
          }),
        }),
      }),
    } as unknown as SupabaseClient;

    await expect(fetchSavedCart(rejectingClient, 'user-123')).rejects.toBeInstanceOf(
      ServiceUnavailableError,
    );
  });
});

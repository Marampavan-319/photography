import { describe, expect, it, vi } from 'vitest';
import {
  ChatbotActionConfirmationService,
  CONFIRMATION_TTL_MS,
  SupabaseActionConfirmationStore,
  hashCanonicalActionPayload,
  type ActionConfirmationStore,
} from '../../src/services/chatbot/action-confirmation.service';
import { ForbiddenError, ServiceUnavailableError, ValidationError } from '../../src/utils/AppError';

const CUST_1 = '11111111-1111-4111-8111-111111111111';
const CUST_2 = '22222222-2222-4222-8222-222222222222';
const SESSION_1 = '33333333-3333-4333-8333-333333333333';

function makeMockStore(): ActionConfirmationStore {
  const rows = new Map<string, { customerId: string; sessionId: string; payloadHash: string; idempotencyKey: string; status: string }>();
  return {
    create: vi.fn(async (input) => {
      const id = '44444444-4444-4444-8444-444444444444';
      rows.set(id, {
        customerId: input.customerId,
        sessionId: input.sessionId,
        payloadHash: input.payloadHash,
        idempotencyKey: input.idempotencyKey,
        status: 'pending',
      });
      return {
        id,
        actionType: input.actionType,
        status: 'pending' as const,
        payloadHash: input.payloadHash,
        idempotencyKey: input.idempotencyKey,
        createdAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + CONFIRMATION_TTL_MS).toISOString(),
      };
    }),
    cancel: vi.fn(async (input) => {
      const row = rows.get(input.confirmationId);
      if (!row || row.customerId !== input.customerId || row.sessionId !== input.sessionId || row.status !== 'pending') {
        return false;
      }
      row.status = 'cancelled';
      return true;
    }),
    consume: vi.fn(async (input) => {
      const row = rows.get(input.confirmationId);
      if (!row) return { authorized: false, reason: 'not_found' as const };
      if (row.customerId !== input.customerId || row.sessionId !== input.sessionId) {
        return { authorized: false, reason: 'ownership_mismatch' as const };
      }
      if (row.payloadHash !== input.payloadHash || row.idempotencyKey !== input.idempotencyKey) {
        return { authorized: false, reason: 'payload_tampered' as const };
      }
      if (row.status !== 'pending') return { authorized: false, reason: 'already_processed' as const };
      row.status = 'consumed';
      return { authorized: true, id: input.confirmationId };
    }),
    finalize: vi.fn(async () => true),
  };
}

describe('ChatbotActionConfirmationService', () => {
  it('hashes canonical payloads identically regardless of key order', () => {
    const h1 = hashCanonicalActionPayload('cart_add', { productId: 'p1', qty: 2 });
    const h2 = hashCanonicalActionPayload('cart_add', { qty: 2, productId: 'p1' });
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
  });

  it('rejects forbidden actions (checkout, payment, refund, admin) and non-customer callers', async () => {
    const service = new ChatbotActionConfirmationService(makeMockStore());
    const auth = { isAuthenticated: true, portalRole: 'customer', customerId: CUST_1, sessionId: SESSION_1 };

    for (const bad of ['checkout', 'payment', 'refund', 'delete_account', 'admin_update']) {
      await expect(
        service.prepareConfirmation({ actionType: bad, payload: {}, idempotencyKey: 'idem-bad-01' }, auth),
      ).rejects.toThrow(ValidationError);
    }

    await expect(
      service.prepareConfirmation(
        { actionType: 'cart_add', payload: { productId: 'p1' }, idempotencyKey: 'idem-guest-01' },
        { isAuthenticated: false, portalRole: null, customerId: null, sessionId: SESSION_1 },
      ),
    ).rejects.toThrow(ForbiddenError);
  });

  it('enforces single-use consume, blocks replay, cross-customer access, and payload tampering', async () => {
    const service = new ChatbotActionConfirmationService(makeMockStore());
    const prepared = await service.prepareConfirmation(
      { actionType: 'wishlist_add', payload: { productId: 'p1' }, idempotencyKey: 'idem-wl-0001' },
      { isAuthenticated: true, portalRole: 'customer', customerId: CUST_1, sessionId: SESSION_1 },
    );
    expect(prepared.executionEnabled).toBe(false);

    // Cross-customer denied
    const crossCust = await service.authorizeExecution({
      confirmationId: prepared.id,
      customerId: CUST_2,
      sessionId: SESSION_1,
      actionType: 'wishlist_add',
      payload: { productId: 'p1' },
      idempotencyKey: 'idem-wl-0001',
    });
    expect(crossCust).toEqual({ authorized: false, reason: 'ownership_mismatch' });

    // Tampered payload denied
    const tampered = await service.authorizeExecution({
      confirmationId: prepared.id,
      customerId: CUST_1,
      sessionId: SESSION_1,
      actionType: 'wishlist_add',
      payload: { productId: 'p2' },
      idempotencyKey: 'idem-wl-0001',
    });
    expect(tampered).toEqual({ authorized: false, reason: 'payload_tampered' });

    // First valid consume succeeds; replay denied
    const first = await service.authorizeExecution({
      confirmationId: prepared.id,
      customerId: CUST_1,
      sessionId: SESSION_1,
      actionType: 'wishlist_add',
      payload: { productId: 'p1' },
      idempotencyKey: 'idem-wl-0001',
    });
    expect(first.authorized).toBe(true);

    const replay = await service.authorizeExecution({
      confirmationId: prepared.id,
      customerId: CUST_1,
      sessionId: SESSION_1,
      actionType: 'wishlist_add',
      payload: { productId: 'p1' },
      idempotencyKey: 'idem-wl-0001',
    });
    expect(replay).toEqual({ authorized: false, reason: 'already_processed' });
  });

  it('fails closed when contractVerified is false', async () => {
    const store = new SupabaseActionConfirmationStore({ client: null, contractVerified: false });
    await expect(
      store.create({
        customerId: CUST_1,
        sessionId: SESSION_1,
        actionType: 'cart_add',
        payload: { productId: 'p1' },
        payloadHash: 'a'.repeat(64),
        idempotencyKey: 'idem-key-1234',
      }),
    ).rejects.toThrow(ServiceUnavailableError);
  });
});

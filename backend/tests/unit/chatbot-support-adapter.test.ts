import type { SupabaseClient } from '@supabase/supabase-js';
import { describe, expect, it, vi } from 'vitest';
import { SupabaseChatbotSupportAdapter } from '../../src/services/chatbot/supabase-adapters';
import { sanitizeSupportTicket } from '../../src/services/chatbot/support.adapter';
import { ServiceUnavailableError } from '../../src/utils/AppError';

interface MockCallLog {
  table?: string;
  selected?: string;
  eqFilters: Array<[string, unknown]>;
}

function createMockSupportClient(result: { data: unknown; error: unknown }) {
  const calls: MockCallLog = { eqFilters: [] };
  const chain = {
    select(cols: string) {
      calls.selected = cols;
      return chain;
    },
    eq(col: string, val: unknown) {
      calls.eqFilters.push([col, val]);
      return chain;
    },
    order() {
      return chain;
    },
    limit: vi.fn(async () => result),
    maybeSingle: vi.fn(async () => result),
  };
  const client = {
    from(table: string) {
      calls.table = table;
      return chain;
    },
  } as unknown as SupabaseClient;

  return { client, calls };
}

describe('SupabaseChatbotSupportAdapter (Pavan photo_v2_support)', () => {
  it('filters by user_id, selects only non-private columns, and maps to sanitizeSupportTicket contract', async () => {
    const { client, calls } = createMockSupportClient({
      data: [
        {
          id: 'tkt-1',
          user_id: 'cust-1',
          subject: 'Album print question',
          status: 'open',
          order_id: 'ord-1',
          created_at: '2026-12-30T08:00:00Z',
          email: 'private@example.com',
          name: 'Private Name',
          message: 'Private body',
        },
      ],
      error: null,
    });

    const adapter = new SupabaseChatbotSupportAdapter({ client, contractVerified: true });
    const rows = await adapter.listCustomerTickets('cust-1', 5);

    expect(calls.table).toBe('photo_v2_support');
    expect(calls.selected).toBe('id, user_id, subject, status, order_id, created_at');
    expect(calls.selected).not.toContain('email');
    expect(calls.selected).not.toContain('name');
    expect(calls.selected).not.toContain('message');
    expect(calls.eqFilters).toEqual([['user_id', 'cust-1']]);

    expect(rows).toEqual([
      {
        id: 'tkt-1',
        customerId: 'cust-1',
        subject: 'Album print question',
        status: 'open',
        orderId: 'ord-1',
        createdAt: '2026-12-30T08:00:00Z',
      },
    ]);

    const sanitized = sanitizeSupportTicket(rows[0], 'cust-1');
    expect(sanitized).toEqual({
      id: 'tkt-1',
      subject: 'Album print question',
      status: 'open',
      orderId: 'ord-1',
      createdAt: '2026-12-30T08:00:00Z',
    });
  });

  it('uses user_id and id filters in getCustomerTicketById and drops private fields', async () => {
    const { client, calls } = createMockSupportClient({
      data: {
        id: 'tkt-2',
        user_id: 'cust-1',
        subject: 'Shipping update',
        status: 'resolved',
        order_id: null,
        created_at: '2026-12-29T10:00:00Z',
      },
      error: null,
    });

    const adapter = new SupabaseChatbotSupportAdapter({ client, contractVerified: true });
    const row = await adapter.getCustomerTicketById('cust-1', 'tkt-2');

    expect(calls.eqFilters).toEqual([
      ['user_id', 'cust-1'],
      ['id', 'tkt-2'],
    ]);
    expect(row).toEqual({
      id: 'tkt-2',
      customerId: 'cust-1',
      subject: 'Shipping update',
      status: 'resolved',
      orderId: null,
      createdAt: '2026-12-29T10:00:00Z',
    });
  });

  it('rejects cross-customer ticket records via sanitizeSupportTicket', async () => {
    const { client } = createMockSupportClient({
      data: [
        {
          id: 'tkt-other',
          user_id: 'cust-other',
          subject: 'Other customer ticket',
          status: 'open',
          order_id: null,
          created_at: '2026-12-30T08:00:00Z',
        },
      ],
      error: null,
    });

    const adapter = new SupabaseChatbotSupportAdapter({ client, contractVerified: true });
    const rows = await adapter.listCustomerTickets('cust-1', 5);
    expect(sanitizeSupportTicket(rows[0], 'cust-1')).toBeNull();
  });

  it('fails closed for unverified/guest contexts when contractVerified is false', async () => {
    const { client } = createMockSupportClient({ data: [], error: null });
    const adapter = new SupabaseChatbotSupportAdapter({ client, contractVerified: false });

    await expect(adapter.listCustomerTickets('cust-1', 5)).rejects.toThrow(ServiceUnavailableError);
    await expect(adapter.getCustomerTicketById('cust-1', 'tkt-1')).rejects.toThrow(
      ServiceUnavailableError,
    );
  });

  it('returns an empty array when customer has no support history', async () => {
    const { client } = createMockSupportClient({ data: [], error: null });
    const adapter = new SupabaseChatbotSupportAdapter({ client, contractVerified: true });

    await expect(adapter.listCustomerTickets('cust-1', 5)).resolves.toEqual([]);
  });

  it('masks database errors with ServiceUnavailableError', async () => {
    const { client } = createMockSupportClient({
      data: null,
      error: { code: '42703', message: 'internal column error' },
    });
    const adapter = new SupabaseChatbotSupportAdapter({ client, contractVerified: true });

    await expect(adapter.listCustomerTickets('cust-1', 5)).rejects.toThrow(
      'Support tickets could not be loaded.',
    );
    await expect(adapter.getCustomerTicketById('cust-1', 'tkt-1')).rejects.toThrow(
      'Support ticket could not be loaded.',
    );
  });
});

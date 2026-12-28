import type { SupabaseClient } from '@supabase/supabase-js';
import type { ListSupportQuery } from '../schemas/support.schema';
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
  ServiceUnavailableError,
} from '../utils/AppError';
import { mapSupabaseDatabaseError } from '../utils/supabaseError';
import type { PaginatedResult } from './index';

const SUPPORT_V2_COLUMNS = 'id, user_id, subject, message, status, created_at';

export interface SupportTicketRecord {
  id: string;
  subject: string;
  message: string;
  status: string;
  createdAt: string;
}

interface RawSupportRow {
  id?: unknown;
  user_id?: unknown;
  subject?: unknown;
  message?: unknown;
  status?: unknown;
  created_at?: unknown;
}

function isOwnedSupportRow(row: RawSupportRow, userId: string): boolean {
  return typeof row.user_id === 'string' && row.user_id === userId;
}

function normalizeSupportRow(row: RawSupportRow): SupportTicketRecord {
  return {
    id: typeof row.id === 'string' ? row.id : '',
    subject: typeof row.subject === 'string' ? row.subject : '',
    message: typeof row.message === 'string' ? row.message : '',
    status: typeof row.status === 'string' && row.status.trim().length > 0 ? row.status : 'Received',
    createdAt: typeof row.created_at === 'string' ? row.created_at : '',
  };
}

function mapSupportDatabaseError(error: { code?: string; message?: string }) {
  const msg = (error.message ?? '').toLowerCase();
  if (msg.includes('active customer account required')) {
    return new ForbiddenError('Active customer account required');
  }
  if (msg.includes('order not found')) {
    return new NotFoundError('Referenced order not found');
  }
  if (error.code === '23514') {
    return new BadRequestError('Invalid support ticket data');
  }
  return mapSupabaseDatabaseError(error);
}

/**
 * Lists support tickets owned by the authenticated customer from `photo_v2_support`
 * (`user_id` filter + RLS), sorted newest-first with pagination.
 * Keeps tickets aligned with Admin and Manufacturer v2 support APIs.
 */
export async function listCustomerSupportTickets(
  client: SupabaseClient,
  userId: string,
  params: ListSupportQuery,
): Promise<PaginatedResult<SupportTicketRecord>> {
  try {
    const from = (params.page - 1) * params.limit;
    const to = from + params.limit - 1;

    const { data, error, count } = await client
      .from('photo_v2_support')
      .select(SUPPORT_V2_COLUMNS, { count: 'exact' })
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      throw mapSupportDatabaseError(error);
    }

    const rawRows = (data ?? []) as RawSupportRow[];
    const ownedRows = rawRows.filter((row) => isOwnedSupportRow(row, userId));
    const items = ownedRows.map(normalizeSupportRow);

    const hasFilteredUnowned = ownedRows.length !== rawRows.length;
    const total = hasFilteredUnowned ? items.length : (count ?? items.length);
    const totalPages = total === 0 ? 0 : Math.ceil(total / params.limit);

    return {
      items,
      total,
      page: params.page,
      limit: params.limit,
      totalPages,
    };
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Support service is temporarily unavailable');
  }
}

/**
 * Creates a support ticket via the `public.photo_support_create_v2` RPC under the
 * authenticated customer's request-scoped RLS client and reads back the created row
 * from `photo_v2_support` strictly scoped to `userId`.
 */
export async function createCustomerSupportTicket(
  client: SupabaseClient,
  userId: string,
  input: { subject: string; message: string },
): Promise<SupportTicketRecord> {
  try {
    const { data: createdId, error: rpcError } = await client.rpc('photo_support_create_v2', {
      p_subject: input.subject,
      p_message: input.message,
      p_order: null,
    });

    if (rpcError) {
      throw mapSupportDatabaseError(rpcError);
    }

    if (typeof createdId !== 'string' || createdId.trim().length === 0) {
      throw new ServiceUnavailableError('Support service returned an unexpected response');
    }

    const { data, error } = await client
      .from('photo_v2_support')
      .select(SUPPORT_V2_COLUMNS)
      .eq('id', createdId)
      .eq('user_id', userId)
      .single();

    if (error) {
      throw mapSupportDatabaseError(error);
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new ServiceUnavailableError('Support service returned an unexpected response');
    }

    return normalizeSupportRow(data as RawSupportRow);
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Support service is temporarily unavailable');
  }
}

import type { SupabaseClient } from '@supabase/supabase-js';
import type { ListSupportQuery } from '../schemas/support.schema';
import { BadRequestError, ServiceUnavailableError } from '../utils/AppError';
import { mapSupabaseDatabaseError } from '../utils/supabaseError';
import type { PaginatedResult } from './index';

const SUPPORT_COLUMNS = 'id, user_id, subject, message, status, created_at';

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
  if (error.code === '23514') {
    return new BadRequestError('Invalid support ticket data');
  }
  return mapSupabaseDatabaseError(error);
}

/**
 * Lists support tickets owned by the authenticated customer (`user_id` filter + RLS),
 * sorted newest-first with pagination.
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
      .from('photo_support')
      .select(SUPPORT_COLUMNS, { count: 'exact' })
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
 * Creates a support ticket in `photo_support` under RLS using only the authenticated
 * customer's verified `userId` and allowed columns (`user_id`, `subject`, `message`).
 */
export async function createCustomerSupportTicket(
  client: SupabaseClient,
  userId: string,
  input: { subject: string; message: string },
): Promise<SupportTicketRecord> {
  try {
    const { data, error } = await client
      .from('photo_support')
      .insert({
        user_id: userId,
        subject: input.subject,
        message: input.message,
      })
      .select(SUPPORT_COLUMNS)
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

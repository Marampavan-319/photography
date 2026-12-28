import type { SupabaseClient } from '@supabase/supabase-js';
import { BadRequestError, ConflictError, ServiceUnavailableError } from '../utils/AppError';
import { mapSupabaseDatabaseError } from '../utils/supabaseError';

const APPLICATION_COLUMNS =
  'id, customer_id, full_name, phone, social, reason, experience, status, created_at, reviewed_at, review_notes, college, pincode';

export type AmbassadorApplicationStatus = 'Pending' | 'Approved' | 'Rejected';

export interface AmbassadorApplicationRecord {
  id: string;
  fullName: string;
  phone: string;
  social: string;
  reason: string;
  experience: string;
  status: AmbassadorApplicationStatus;
  createdAt: string;
  reviewedAt: string | null;
  reviewNotes: string | null;
  college: string | null;
  pincode: string | null;
}

export interface CreateApplicationInput {
  fullName: string;
  phone: string;
  social: string;
  reason: string;
  experience: string;
  college?: string;
  pincode?: string;
}

interface RawApplicationRow {
  id?: unknown;
  customer_id?: unknown;
  full_name?: unknown;
  phone?: unknown;
  social?: unknown;
  reason?: unknown;
  experience?: unknown;
  status?: unknown;
  created_at?: unknown;
  reviewed_at?: unknown;
  review_notes?: unknown;
  college?: unknown;
  pincode?: unknown;
}

function isOwnedApplicationRow(row: RawApplicationRow, customerId: string): boolean {
  return typeof row.customer_id === 'string' && row.customer_id === customerId;
}

function normalizeStatus(raw: unknown): AmbassadorApplicationStatus {
  if (raw === 'Approved' || raw === 'Rejected' || raw === 'Pending') {
    return raw;
  }
  return 'Pending';
}

function normalizeApplicationRow(row: RawApplicationRow): AmbassadorApplicationRecord {
  return {
    id: typeof row.id === 'string' ? row.id : '',
    fullName: typeof row.full_name === 'string' ? row.full_name : '',
    phone: typeof row.phone === 'string' ? row.phone : '',
    social: typeof row.social === 'string' ? row.social : '',
    reason: typeof row.reason === 'string' ? row.reason : '',
    experience: typeof row.experience === 'string' ? row.experience : '',
    status: normalizeStatus(row.status),
    createdAt: typeof row.created_at === 'string' ? row.created_at : '',
    reviewedAt: typeof row.reviewed_at === 'string' ? row.reviewed_at : null,
    reviewNotes: typeof row.review_notes === 'string' ? row.review_notes : null,
    college: typeof row.college === 'string' ? row.college : null,
    pincode: typeof row.pincode === 'string' ? row.pincode : null,
  };
}

function mapApplicationDatabaseError(error: { code?: string; message?: string }) {
  if (error.code === '23505') {
    return new ConflictError(
      'You already have a pending or approved ambassador application',
    );
  }
  if (error.code === '23514') {
    return new BadRequestError('Invalid ambassador application details');
  }
  return mapSupabaseDatabaseError(error);
}

/**
 * Fetches all ambassador applications owned by the authenticated customer (`customer_id` + RLS),
 * sorted newest-first.
 */
export async function listMyAmbassadorApplications(
  client: SupabaseClient,
  customerId: string,
): Promise<AmbassadorApplicationRecord[]> {
  try {
    const { data, error } = await client
      .from('photo_applications')
      .select(APPLICATION_COLUMNS)
      .eq('customer_id', customerId)
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      throw mapApplicationDatabaseError(error);
    }

    return ((data ?? []) as RawApplicationRow[])
      .filter((row) => isOwnedApplicationRow(row, customerId))
      .map(normalizeApplicationRow);
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Ambassador application service is temporarily unavailable');
  }
}

/**
 * Inserts a new ambassador application into `photo_applications` using only verified
 * `customerId` and database-supported columns (`full_name`, `phone`, `social`, `reason`, `experience`).
 */
export async function createAmbassadorApplication(
  client: SupabaseClient,
  customerId: string,
  input: CreateApplicationInput,
): Promise<AmbassadorApplicationRecord> {
  try {
    const { data, error } = await client
      .from('photo_applications')
      .insert({
        customer_id: customerId,
        full_name: input.fullName,
        phone: input.phone,
        social: input.social,
        reason: input.reason,
        experience: input.experience,
        ...(input.college !== undefined ? { college: input.college || null } : {}),
        ...(input.pincode !== undefined ? { pincode: input.pincode || null } : {}),
      })
      .select(APPLICATION_COLUMNS)
      .single();

    if (error) {
      throw mapApplicationDatabaseError(error);
    }

    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new ServiceUnavailableError('Ambassador application service returned an unexpected response');
    }

    const row = data as RawApplicationRow;
    if (!isOwnedApplicationRow(row, customerId)) {
      throw new ServiceUnavailableError('Ambassador application ownership verification failed');
    }

    return normalizeApplicationRow(row);
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Ambassador application service is temporarily unavailable');
  }
}

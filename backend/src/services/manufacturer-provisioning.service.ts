import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { EnvConfig } from '../config/env';
import type { V2CreateManufacturerBody } from '../schemas/v2.schema';
import {
  BadRequestError,
  ConflictError,
  ServiceUnavailableError,
} from '../utils/AppError';

export type AdminProvisioningClientFactory = () => SupabaseClient | null;

export interface ProvisionedManufacturerAccount {
  id: string;
  name: string;
  email: string;
  phone: string;
  active: boolean;
  createdAt: string;
}

/**
 * Creates a narrowly scoped server-only Supabase admin client exclusively for
 * backend account provisioning (`POST /api/v1/admin/manufacturers`).
 * Never used for customer, ambassador, manufacturer, or directory read routes.
 */
export function createAdminProvisioningSupabaseClient(
  config: EnvConfig,
): SupabaseClient | null {
  if (
    !config.supabase.isProvisioningConfigured ||
    !config.supabase.url ||
    !config.supabase.serviceRoleKey
  ) {
    return null;
  }

  return createClient(config.supabase.url, config.supabase.serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

function isDuplicateAuthError(error: { code?: string; message?: string; status?: number }): boolean {
  const code = (error.code ?? '').toLowerCase();
  const msg = (error.message ?? '').toLowerCase();
  return (
    code === 'email_exists' ||
    code === 'user_already_exists' ||
    error.status === 422 && (msg.includes('already') || msg.includes('exists')) ||
    msg.includes('already been registered') ||
    msg.includes('already exists')
  );
}

/**
 * Creates a Manufacturer Auth account and corresponding `public.photo_v2_staff` row.
 * If the `photo_v2_staff` insert fails, compensates by deleting the newly created
 * Auth user from this exact request so no orphaned Auth account remains.
 *
 * Security:
 * - Never returns passwords, tokens, password hashes, or service-role keys.
 * - Never logs passwords or credentials.
 */
export async function provisionManufacturerAccount(
  config: EnvConfig,
  input: V2CreateManufacturerBody,
  clientFactory?: AdminProvisioningClientFactory,
): Promise<{ account: ProvisionedManufacturerAccount }> {
  const adminClient = clientFactory
    ? clientFactory()
    : createAdminProvisioningSupabaseClient(config);

  if (!adminClient) {
    throw new ServiceUnavailableError(
      'Manufacturer account provisioning is not configured on this server',
    );
  }

  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  const phone = input.phone.trim();
  const active = input.active;

  let createdUserId: string | null = null;
  let createdAt = '';

  try {
    const { data, error } = await adminClient.auth.admin.createUser({
      email,
      password: input.password,
      email_confirm: true,
      user_metadata: { name, phone },
    });

    if (error) {
      if (isDuplicateAuthError(error)) {
        throw new ConflictError('An account with this email already exists');
      }
      if (error.status && error.status >= 400 && error.status < 500) {
        throw new BadRequestError('Unable to create manufacturer account with the provided details');
      }
      throw new ServiceUnavailableError('Authentication provisioning service is unavailable');
    }

    if (!data.user?.id) {
      throw new ServiceUnavailableError('Authentication provisioning returned an incomplete response');
    }

    createdUserId = data.user.id;
    createdAt = data.user.created_at ?? '';
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Authentication provisioning service is unavailable');
  }

  try {
    const { error: staffError } = await adminClient.from('photo_v2_staff').insert({
      user_id: createdUserId,
      role: 'manufacturer',
      active,
    });

    if (staffError) {
      // Compensate: only delete the newly created Auth user from this exact request.
      const { error: deleteError } = await adminClient.auth.admin.deleteUser(createdUserId);
      if (staffError.code === '23505') {
        throw new ConflictError('A staff record already exists for this account');
      }
      if (deleteError) {
        throw new ServiceUnavailableError(
          'Manufacturer staff creation failed and rollback requires administrator review',
        );
      }
      throw new ServiceUnavailableError('Could not complete manufacturer staff registration');
    }
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    await adminClient.auth.admin.deleteUser(createdUserId).catch(() => undefined);
    throw new ServiceUnavailableError('Could not complete manufacturer staff registration');
  }

  return {
    account: {
      id: createdUserId,
      name,
      email,
      phone,
      active,
      createdAt,
    },
  };
}

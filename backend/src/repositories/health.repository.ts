import type { SupabaseClient } from '@supabase/supabase-js';
import type { DatabaseConnectionStatus } from '../types/api';

/**
 * Performs a read-only database connectivity check against `photo_v2_inventory` (`select('sku').limit(1)`).
 * Treats any non-error response (including zero visible rows) as `connected`, and returns
 * `disconnected` safely on error without exposing credentials or internal database details.
 */
export async function checkDatabaseConnectivity(
  client: SupabaseClient | null,
): Promise<DatabaseConnectionStatus> {
  if (!client) {
    return 'not_configured';
  }

  try {
    const { error } = await client
      .from('photo_v2_inventory')
      .select('sku')
      .limit(1);

    return error ? 'disconnected' : 'connected';
  } catch {
    return 'disconnected';
  }
}

import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { isApprovedPavanSupabaseUrl } from './chatbot.config';

const CHATBOT_DB_TIMEOUT_MS = 10_000;

function isPlaceholderValue(value: string | undefined): boolean {
  if (!value) return true;
  const normalized = value.trim().toLowerCase();
  return (
    normalized.length === 0 ||
    normalized.startsWith('your_') ||
    normalized.startsWith('your-') ||
    normalized.startsWith('replace_') ||
    normalized.includes('placeholder')
  );
}

/**
 * Creates a dedicated server-only Supabase client (`service_role`) strictly for
 * chatbot persistence (`photo_chat_sessions`, `photo_chat_messages`, `photo_chat_feedback`).
 *
 * Security invariants:
 * - Strictly restricted to the approved Pavan project URL (tlojhceaanyuqezczjmu).
 * - Never falls back to the publishable key for private chatbot tables.
 * - Returns `null` cleanly when SUPABASE_SERVICE_ROLE_KEY is absent or a placeholder.
 * - Must NEVER be passed to customer business-data adapters (orders/cart/wishlist/support).
 */
export function createChatbotPersistenceClient(
  rawEnv: NodeJS.ProcessEnv = process.env,
): SupabaseClient | null {
  const supabaseUrl = rawEnv.SUPABASE_URL?.trim();
  const serviceRoleKey = rawEnv.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!isApprovedPavanSupabaseUrl(supabaseUrl) || isPlaceholderValue(serviceRoleKey)) {
    return null;
  }

  return createClient(supabaseUrl!, serviceRoleKey!, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      fetch: (input, init) => {
        const timeoutSignal = AbortSignal.timeout(CHATBOT_DB_TIMEOUT_MS);
        const signal = init?.signal
          ? AbortSignal.any([init.signal, timeoutSignal])
          : timeoutSignal;
        return globalThis.fetch(input, { ...init, signal });
      },
    },
  });
}

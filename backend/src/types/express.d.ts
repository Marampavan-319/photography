import type { SupabaseClient, User } from '@supabase/supabase-js';
import 'express';

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      /**
       * Verified Supabase Auth user attached by authentication middleware.
       */
      user?: User;
      /**
       * Request-scoped Supabase client configured with the verified user's JWT
       * so PostgreSQL RLS policies are enforced per request.
       */
      supabase?: SupabaseClient;
    }
  }
}

export {};

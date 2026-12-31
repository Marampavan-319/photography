import type { SupabaseClient, User } from '@supabase/supabase-js';
import 'express';
import type { VerifiedAccessContext } from './auth';

declare global {
  namespace Express {
    interface Request {
      requestId?: string;
      /**
       * Verified Supabase Auth user attached by authentication middleware.
       */
      user?: User;
      /**
       * Verified Bearer access token from the request header; never logged.
       */
      accessToken?: string;
      /**
       * Request-scoped Supabase client configured with the verified user's JWT
       * so PostgreSQL RLS policies are enforced per request.
       */
      supabase?: SupabaseClient;
      /**
       * Verified role and activation context attached by authorization middleware.
       */
      accessContext?: VerifiedAccessContext;
    }
  }
}

export {};

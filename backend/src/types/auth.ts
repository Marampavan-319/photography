import type { SupabaseClient, User } from '@supabase/supabase-js';
import type { Request } from 'express';

export const PORTAL_ROLES = ['customer', 'ambassador', 'manufacturer', 'admin'] as const;

export type PortalRole = (typeof PORTAL_ROLES)[number];

export function isPortalRole(value: unknown): value is PortalRole {
  return typeof value === 'string' && (PORTAL_ROLES as readonly string[]).includes(value);
}

export interface VerifiedAccessContext {
  userId: string;
  role: PortalRole;
  active: boolean;
  profileId: string;
}

export type AccessContextResolver = (params: {
  req: Request;
  user: User;
  supabase: SupabaseClient;
}) => Promise<VerifiedAccessContext | null> | VerifiedAccessContext | null;

export interface SafeAuthUser {
  id: string;
  email: string | null;
  emailConfirmedAt: string | null;
  createdAt: string;
  lastSignInAt: string | null;
}

export interface AuthSessionData {
  accessToken: string;
  refreshToken?: string;
  tokenType: 'bearer';
  expiresIn: number;
  expiresAt: number | null;
}

export interface RegisterResult {
  user: SafeAuthUser;
  session: AuthSessionData | null;
  requiresEmailConfirmation: boolean;
}

export interface LoginResult {
  user: SafeAuthUser;
  session: AuthSessionData;
  access: VerifiedAccessContext | null;
}

export interface MeResult {
  user: SafeAuthUser;
  access: VerifiedAccessContext | null;
}

export interface LogoutResult {
  loggedOut: true;
}

export interface ForgotPasswordResult {
  sent: true;
}

export interface UpdatePasswordResult {
  updated: true;
}

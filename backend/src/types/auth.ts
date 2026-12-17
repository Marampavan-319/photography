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
}

export interface MeResult {
  user: SafeAuthUser;
}

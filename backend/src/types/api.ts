import type { ErrorCode } from '../constants/http';

export interface ApiSuccessResponse<T> {
  success: true;
  code?: string;
  message?: string;
  data: T;
  meta?: {
    requestId?: string;
    timestamp: string;
  };
}

export interface ApiErrorDetail {
  field?: string;
  message: string;
  code?: string;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: ErrorCode | string;
    message: string;
    details?: ApiErrorDetail[];
    requestId?: string;
  };
}

export type DatabaseConnectionStatus = 'connected' | 'not_configured' | 'disconnected';

export interface HealthStatusData {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
  checks: {
    process: 'up';
    database: DatabaseConnectionStatus;
  };
}

export interface RootStatusData {
  status: 'ok' | 'degraded';
  process: 'up';
  database: DatabaseConnectionStatus;
  service: string;
  version: string;
  environment: string;
  uptimeSeconds: number;
  timestamp: string;
}

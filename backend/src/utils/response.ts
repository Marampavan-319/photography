import type { Response } from 'express';
import { HTTP_STATUS } from '../constants/http';
import type { ApiSuccessResponse } from '../types/api';

export interface SuccessResponseMetadata {
  code?: string;
  message?: string;
}

/**
 * Sends a standardized JSON success response with request correlation metadata.
 */
export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode: number = HTTP_STATUS.OK,
  responseMetadata?: SuccessResponseMetadata,
): Response<ApiSuccessResponse<T>> {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    ...(responseMetadata?.code ? { code: responseMetadata.code } : {}),
    ...(responseMetadata?.message ? { message: responseMetadata.message } : {}),
    data,
    meta: {
      requestId: res.req.requestId,
      timestamp: new Date().toISOString(),
    },
  };

  return res.status(statusCode).json(payload);
}

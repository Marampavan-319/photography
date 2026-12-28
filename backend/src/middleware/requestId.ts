import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { MAX_REQUEST_ID_LENGTH, REQUEST_ID_HEADER } from '../constants/http';
import { sanitizeRequestId } from '../utils/sanitize';

/**
 * Assigns a validated X-Request-Id to each incoming request and echoes it on the response.
 */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incomingId = sanitizeRequestId(req.headers[REQUEST_ID_HEADER], MAX_REQUEST_ID_LENGTH);
  const requestId = incomingId ?? randomUUID();

  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}

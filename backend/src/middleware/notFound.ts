import type { NextFunction, Request, Response } from 'express';
import { NotFoundError } from '../utils/AppError';

/**
 * Catch-all middleware for unmatched routes.
 */
export function notFoundMiddleware(_req: Request, _res: Response, next: NextFunction): void {
  next(new NotFoundError('Endpoint not found'));
}

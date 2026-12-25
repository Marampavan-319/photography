import type { NextFunction, Request, Response } from 'express';
import { z, type ZodType } from 'zod';
import type { ApiErrorDetail } from '../types/api';
import { ValidationError } from '../utils/AppError';

export interface RequestValidationSchemas<
  TBody extends ZodType = ZodType,
  TQuery extends ZodType = ZodType,
  TParams extends ZodType = ZodType,
> {
  body?: TBody;
  query?: TQuery;
  params?: TParams;
}

export interface ValidatedRequestData<TBody = unknown, TQuery = unknown, TParams = unknown> {
  body?: TBody;
  query?: TQuery;
  params?: TParams;
}

function formatZodIssues(prefix: string, error: z.ZodError): ApiErrorDetail[] {
  return error.issues.map((issue) => ({
    field: issue.path.length > 0 ? `${prefix}.${issue.path.join('.')}` : prefix,
    message: issue.message,
    code: issue.code,
  }));
}

/**
 * Validates request body, query, and/or route params using Zod schemas.
 * Stores sanitized outputs on `res.locals.validated` (and updates `req.body` when body is validated).
 */
export function validateRequest<
  TBody extends ZodType = ZodType,
  TQuery extends ZodType = ZodType,
  TParams extends ZodType = ZodType,
>(schemas: RequestValidationSchemas<TBody, TQuery, TParams>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const details: ApiErrorDetail[] = [];
    const validated: ValidatedRequestData<z.infer<TBody>, z.infer<TQuery>, z.infer<TParams>> = {};

    if (schemas.params) {
      const result = schemas.params.safeParse(req.params);
      if (!result.success) {
        details.push(...formatZodIssues('params', result.error));
      } else {
        validated.params = result.data;
      }
    }

    if (schemas.query) {
      const result = schemas.query.safeParse(req.query);
      if (!result.success) {
        details.push(...formatZodIssues('query', result.error));
      } else {
        validated.query = result.data;
      }
    }

    if (schemas.body) {
      const result = schemas.body.safeParse(req.body);
      if (!result.success) {
        details.push(...formatZodIssues('body', result.error));
      } else {
        validated.body = result.data;
        req.body = result.data;
      }
    }

    if (details.length > 0) {
      next(new ValidationError('Request validation failed', details));
      return;
    }

    res.locals.validated = validated;
    next();
  };
}

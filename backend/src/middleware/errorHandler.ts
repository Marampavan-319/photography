import type { ErrorRequestHandler, NextFunction, Request, Response } from 'express';
import type { Logger } from 'pino';
import { ZodError } from 'zod';
import { ERROR_CODES, HTTP_STATUS } from '../constants/http';
import type { ApiErrorResponse } from '../types/api';
import { AppError } from '../utils/AppError';

interface HttpSyntaxError extends SyntaxError {
  status?: number;
  statusCode?: number;
  type?: string;
}

function isBodyTooLargeError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) {
    return false;
  }
  const candidate = err as { type?: unknown; status?: unknown; statusCode?: unknown };
  return (
    candidate.type === 'entity.too.large' ||
    candidate.status === HTTP_STATUS.PAYLOAD_TOO_LARGE ||
    candidate.statusCode === HTTP_STATUS.PAYLOAD_TOO_LARGE
  );
}

function isMalformedJsonError(err: unknown): err is HttpSyntaxError {
  if (!(err instanceof SyntaxError)) {
    return false;
  }
  const candidate = err as HttpSyntaxError;
  return (
    candidate.type === 'entity.parse.failed' ||
    candidate.status === HTTP_STATUS.BAD_REQUEST ||
    candidate.statusCode === HTTP_STATUS.BAD_REQUEST
  );
}

/**
 * Centralized Express error handler. Never leaks stack traces or sensitive values in responses.
 */
export function createErrorHandler(logger: Logger): ErrorRequestHandler {
  return (err: unknown, req: Request, res: Response, _next: NextFunction): void => {
    const requestId = req.requestId;

    if (res.headersSent) {
      logger.error({ requestId, err: err instanceof Error ? { name: err.name, message: err.message } : 'Unknown error' }, 'Error occurred after headers were already sent');
      return;
    }

    if (err instanceof AppError) {
      const logPayload = {
        requestId,
        code: err.code,
        statusCode: err.statusCode,
        method: req.method,
        path: req.path,
      };

      if (err.statusCode >= HTTP_STATUS.INTERNAL_SERVER_ERROR || !err.isOperational) {
        logger.error(logPayload, err.message);
      } else {
        logger.warn(logPayload, err.message);
      }

      const response: ApiErrorResponse = {
        success: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details && err.details.length > 0 ? { details: err.details } : {}),
          requestId,
        },
      };
      res.status(err.statusCode).json(response);
      return;
    }

    if (err instanceof ZodError) {
      const details = err.issues.map((issue) => ({
        field: issue.path.length > 0 ? issue.path.join('.') : undefined,
        message: issue.message,
        code: issue.code,
      }));

      logger.warn({ requestId, method: req.method, path: req.path, issueCount: details.length }, 'Request validation failed');

      const response: ApiErrorResponse = {
        success: false,
        error: {
          code: ERROR_CODES.VALIDATION_ERROR,
          message: 'Request validation failed',
          details,
          requestId,
        },
      };
      res.status(HTTP_STATUS.UNPROCESSABLE_ENTITY).json(response);
      return;
    }

    if (isBodyTooLargeError(err)) {
      logger.warn({ requestId, method: req.method, path: req.path }, 'Request payload exceeded limit');

      const response: ApiErrorResponse = {
        success: false,
        error: {
          code: ERROR_CODES.PAYLOAD_TOO_LARGE,
          message: 'Request payload exceeds allowed size limit',
          requestId,
        },
      };
      res.status(HTTP_STATUS.PAYLOAD_TOO_LARGE).json(response);
      return;
    }

    if (isMalformedJsonError(err)) {
      logger.warn({ requestId, method: req.method, path: req.path }, 'Malformed JSON request body');

      const response: ApiErrorResponse = {
        success: false,
        error: {
          code: ERROR_CODES.BAD_REQUEST,
          message: 'Malformed JSON request body',
          requestId,
        },
      };
      res.status(HTTP_STATUS.BAD_REQUEST).json(response);
      return;
    }

    // Unexpected internal error: log safely, return generic response
    const safeErrorSummary =
      err instanceof Error
        ? { name: err.name, message: err.message, stack: err.stack }
        : { message: 'Non-Error thrown' };

    logger.error(
      {
        requestId,
        method: req.method,
        path: req.path,
        error: safeErrorSummary,
      },
      'Unhandled internal server error',
    );

    const response: ApiErrorResponse = {
      success: false,
      error: {
        code: ERROR_CODES.INTERNAL_ERROR,
        message: 'An unexpected internal error occurred',
        requestId,
      },
    };
    res.status(HTTP_STATUS.INTERNAL_SERVER_ERROR).json(response);
  };
}

import { describe, expect, it } from 'vitest';
import { ERROR_CODES, HTTP_STATUS } from '../../src/constants/http';
import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../src/utils/AppError';

describe('AppError hierarchy', () => {
  it('constructs operational errors with expected status and code', () => {
    const badReq = new BadRequestError('Invalid input');
    expect(badReq).toBeInstanceOf(AppError);
    expect(badReq.statusCode).toBe(HTTP_STATUS.BAD_REQUEST);
    expect(badReq.code).toBe(ERROR_CODES.BAD_REQUEST);
    expect(badReq.isOperational).toBe(true);

    const validation = new ValidationError('Validation failed', [
      { field: 'body.email', message: 'Invalid email' },
    ]);
    expect(validation.statusCode).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
    expect(validation.details).toHaveLength(1);

    expect(new UnauthorizedError().statusCode).toBe(HTTP_STATUS.UNAUTHORIZED);
    expect(new ForbiddenError().statusCode).toBe(HTTP_STATUS.FORBIDDEN);
    expect(new NotFoundError().statusCode).toBe(HTTP_STATUS.NOT_FOUND);
    expect(new ConflictError().statusCode).toBe(HTTP_STATUS.CONFLICT);
  });
});

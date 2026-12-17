import {
  AppError,
  BadRequestError,
  ConflictError,
  ForbiddenError,
  ServiceUnavailableError,
  UnauthorizedError,
} from './AppError';

interface SupabasePostgrestErrorLike {
  code?: string;
  message?: string;
}

/**
 * Maps PostgreSQL / PostgREST errors to safe operational AppError instances without
 * exposing internal table names, constraint names, SQL details, or credentials.
 */
export function mapSupabaseDatabaseError(error: SupabasePostgrestErrorLike): AppError {
  switch (error.code) {
    case '42501':
      return new ForbiddenError('You do not have permission to perform this operation');
    case '23505':
      return new ConflictError('A conflicting record already exists');
    case '23502':
    case '23503':
    case '22P02':
    case 'PGRST102':
      return new BadRequestError('Invalid request data');
    case 'PGRST301':
    case 'PGRST302':
      return new UnauthorizedError('Authentication required');
    default:
      return new ServiceUnavailableError('Database operation could not be completed');
  }
}

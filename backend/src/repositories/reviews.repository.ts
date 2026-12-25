import type { SupabaseClient } from '@supabase/supabase-js';
import type { ListReviewsQuery } from '../schemas/reviews.schema';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  ServiceUnavailableError,
} from '../utils/AppError';
import { mapSupabaseDatabaseError } from '../utils/supabaseError';
import type { PaginatedResult } from './index';

// Matches column-level grant: `grant select(id,product_id,author,rating,comment,created_at) on public.photo_reviews`
const PUBLIC_REVIEW_COLUMNS = 'id, product_id, author, rating, comment, created_at';

export interface PublicReviewRecord {
  id: string;
  productId: string;
  author: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface PublishedReviewsPage extends PaginatedResult<PublicReviewRecord> {
  averageRating: number | null;
  reviewCount: number;
}

export interface SubmitReviewResult {
  submitted: true;
  published: false;
  productId: string;
  rating: number;
}

interface RawReviewRow {
  id?: unknown;
  product_id?: unknown;
  author?: unknown;
  rating?: unknown;
  comment?: unknown;
  created_at?: unknown;
  published?: unknown;
}

function normalizeReviewRow(row: RawReviewRow): PublicReviewRecord | null {
  if (row.published === false) {
    return null;
  }

  return {
    id: typeof row.id === 'string' ? row.id : '',
    productId: typeof row.product_id === 'string' ? row.product_id : '',
    author: typeof row.author === 'string' && row.author.trim().length > 0 ? row.author : 'Customer',
    rating: Number(row.rating),
    comment: typeof row.comment === 'string' ? row.comment : '',
    createdAt: typeof row.created_at === 'string' ? row.created_at : '',
  };
}

function computeAverageRating(ratings: readonly number[]): number | null {
  const valid = ratings.filter((value) => Number.isFinite(value) && value >= 1 && value <= 5);
  if (valid.length === 0) {
    return null;
  }
  const sum = valid.reduce((acc, value) => acc + value, 0);
  return Number((sum / valid.length).toFixed(2));
}

function mapSubmitReviewRpcError(error: { code?: string; message?: string }) {
  const lowerMessage = (error.message ?? '').toLowerCase();

  if (error.code === '23505') {
    return new ConflictError('You have already submitted a review for this product');
  }

  if (lowerMessage.includes('delivered order is required')) {
    return new ForbiddenError(
      'Only customers with a delivered order for this product can submit a review',
    );
  }

  if (error.code === '23514' || error.code === '23503') {
    return new BadRequestError('Invalid review submission details');
  }

  return mapSupabaseDatabaseError(error);
}

/**
 * Lists published customer reviews from `photo_reviews` using column-level public grants
 * (`reviews_read` RLS restricts visibility strictly to `published = true`).
 */
export async function listPublishedReviews(
  client: SupabaseClient,
  params: ListReviewsQuery,
): Promise<PublishedReviewsPage> {
  try {
    let query = client
      .from('photo_reviews')
      .select(PUBLIC_REVIEW_COLUMNS, { count: 'exact' });

    if (params.productId) {
      query = query.eq('product_id', params.productId);
    }

    const from = (params.page - 1) * params.limit;
    const to = from + params.limit - 1;

    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range(from, to);

    if (error) {
      throw mapSupabaseDatabaseError(error);
    }

    const items = ((data ?? []) as RawReviewRow[])
      .map(normalizeReviewRow)
      .filter((entry): entry is PublicReviewRecord => entry !== null);

    const hasExcludedUnpublished = ((data ?? []) as RawReviewRow[]).some(
      (row) => row.published === false,
    );
    const total = hasExcludedUnpublished ? items.length : (count ?? items.length);
    const totalPages = total === 0 ? 0 : Math.ceil(total / params.limit);

    let ratingsForAggregate: number[] = items.map((item) => item.rating);

    if (total > items.length || (params.page > 1 && total > 0)) {
      let ratingsQuery = client.from('photo_reviews').select('rating');
      if (params.productId) {
        ratingsQuery = ratingsQuery.eq('product_id', params.productId);
      }
      const { data: ratingRows, error: ratingError } = await ratingsQuery.limit(5000);
      if (ratingError) {
        throw mapSupabaseDatabaseError(ratingError);
      }
      ratingsForAggregate = ((ratingRows ?? []) as RawReviewRow[])
        .filter((row) => row.published !== false)
        .map((row) => Number(row.rating));
    }

    return {
      items,
      total,
      page: params.page,
      limit: params.limit,
      totalPages,
      averageRating: computeAverageRating(ratingsForAggregate),
      reviewCount: total,
    };
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Reviews service is temporarily unavailable');
  }
}

/**
 * Submits a customer product review exclusively via the `public.photo_submit_review` RPC
 * using the authenticated customer's request-scoped client.
 */
export async function submitCustomerReview(
  client: SupabaseClient,
  input: { productId: string; rating: number; comment: string },
): Promise<SubmitReviewResult> {
  try {
    const { error } = await client.rpc('photo_submit_review', {
      p_product: input.productId,
      p_rating: input.rating,
      p_comment: input.comment,
    });

    if (error) {
      throw mapSubmitReviewRpcError(error);
    }

    return {
      submitted: true,
      published: false,
      productId: input.productId,
      rating: input.rating,
    };
  } catch (err) {
    if (err instanceof Error && 'statusCode' in err) {
      throw err;
    }
    throw new ServiceUnavailableError('Reviews service is temporarily unavailable');
  }
}

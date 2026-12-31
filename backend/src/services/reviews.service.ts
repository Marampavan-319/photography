import type { SupabaseClient } from '@supabase/supabase-js';
import {
  listPublishedReviews,
  submitCustomerReview,
  type PublishedReviewsPage,
  type SubmitReviewResult,
} from '../repositories';
import type { CreateReviewBody, ListReviewsQuery } from '../schemas/reviews.schema';
import { ServiceUnavailableError } from '../utils/AppError';

/**
 * Lists published product reviews publicly without exposing private customer identifiers.
 */
export async function getPublishedReviews(
  supabaseClient: SupabaseClient | null,
  query: ListReviewsQuery,
): Promise<PublishedReviewsPage> {
  if (!supabaseClient) {
    throw new ServiceUnavailableError('Reviews service is not configured');
  }

  return listPublishedReviews(supabaseClient, query);
}

/**
 * Submits a verified customer's review through `photo_submit_review` RPC under RLS.
 */
export async function createCustomerReview(
  client: SupabaseClient,
  input: CreateReviewBody,
): Promise<SubmitReviewResult> {
  return submitCustomerReview(client, {
    productId: input.productId,
    rating: input.rating,
    comment: input.comment,
  });
}

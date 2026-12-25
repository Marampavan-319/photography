import type { SupabaseClient } from '@supabase/supabase-js';
import {
  executeCustomerCheckout,
  getCustomerOrderById,
  getCustomerOrderHistory,
  listCustomerOrders,
  type PaginatedResult,
} from '../repositories';
import type { CheckoutOrderBody, OrdersQuery } from '../schemas/orders.schema';
import type {
  OrderDetail,
  OrderHistoryResult,
  OrderSummary,
} from '../types/orders';
import { NotFoundError } from '../utils/AppError';

/**
 * Places an idempotent customer order through the database `photo_checkout` RPC.
 */
export async function placeCustomerOrder(
  client: SupabaseClient,
  userId: string,
  input: CheckoutOrderBody,
): Promise<{ order: OrderDetail }> {
  const order = await executeCustomerCheckout(client, userId, input);
  return { order };
}

/**
 * Lists orders belonging to the authenticated customer with pagination and newest-first ordering.
 */
export async function fetchCustomerOrders(
  client: SupabaseClient,
  userId: string,
  query: OrdersQuery,
): Promise<PaginatedResult<OrderSummary>> {
  return listCustomerOrders(client, userId, query);
}

/**
 * Retrieves a single order (with items, snapshots, quantities, prices, and options)
 * belonging to the authenticated customer.
 */
export async function fetchCustomerOrderDetail(
  client: SupabaseClient,
  userId: string,
  orderId: string,
): Promise<{ order: OrderDetail }> {
  const order = await getCustomerOrderById(client, userId, orderId);
  if (!order) {
    throw new NotFoundError('Order not found');
  }

  return { order };
}

/**
 * Retrieves chronological production/order history for an authenticated customer's order.
 */
export async function fetchCustomerOrderHistory(
  client: SupabaseClient,
  userId: string,
  orderId: string,
): Promise<OrderHistoryResult> {
  const history = await getCustomerOrderHistory(client, userId, orderId);
  if (!history) {
    throw new NotFoundError('Order not found');
  }

  return {
    orderId,
    history,
  };
}

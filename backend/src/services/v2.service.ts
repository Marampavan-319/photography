import type { SupabaseClient } from '@supabase/supabase-js';
import {
  assignV2OrderManufacturer,
  createV2OrderPhotoSignedUrls,
  getV2OrderById,
  getV2OwnProfile,
  listV2AdminCustomers,
  listV2AdminManufacturers,
  listV2Inventory,
  listV2Orders,
  listV2StockHistory,
  listV2SupportTickets,
  setV2ManufacturerActive,
  updateV2Order,
  updateV2Stock,
  updateV2SupportTicketStatus,
  type V2OrderDto,
} from '../repositories/v2.repository';
import type {
  V2CustomersListQuery,
  V2ManufacturerStageBody,
  V2OrderListQuery,
  V2OrderUpdateBody,
  V2PhotoSignedUrlsBody,
  V2StockHistoryQuery,
  V2StockUpdateBody,
  V2SupportListQuery,
  V2SupportUpdateBody,
} from '../schemas/v2.schema';
import { ForbiddenError, NotFoundError } from '../utils/AppError';

export async function getAdminV2Dashboard(client: SupabaseClient) {
  const [ordersPage, inventory, supportPage] = await Promise.all([
    listV2Orders(client, { page: 1, limit: 100 }, { includeCustomerContact: true }),
    listV2Inventory(client),
    listV2SupportTickets(client, { page: 1, limit: 100 }),
  ]);

  const byStage: Record<number, number> = {};
  let totalRevenue = 0;
  let unassignedOrders = 0;

  for (const order of ordersPage.items) {
    byStage[order.stageIndex] = (byStage[order.stageIndex] ?? 0) + 1;
    totalRevenue += order.total;
    if (!order.manufacturerId) {
      unassignedOrders += 1;
    }
  }

  return {
    orders: {
      total: ordersPage.total,
      unassigned: unassignedOrders,
      byStage,
      totalRevenue,
    },
    inventory: {
      totalSkus: inventory.length,
      activeSkus: inventory.filter((item) => item.active).length,
      lowStockSkus: inventory.filter((item) => item.active && item.stock <= 5).length,
    },
    support: {
      total: supportPage.total,
      open: supportPage.items.filter((t) => t.status !== 'Resolved').length,
    },
  };
}

export async function getManufacturerV2Dashboard(
  client: SupabaseClient,
  manufacturerId: string,
) {
  const [ordersPage, supportPage] = await Promise.all([
    listV2Orders(
      client,
      { page: 1, limit: 100 },
      { manufacturerId, includeCustomerContact: false },
    ),
    listV2SupportTickets(client, { page: 1, limit: 100 }),
  ]);

  const byStage: Record<number, number> = {};
  for (const order of ordersPage.items) {
    byStage[order.stageIndex] = (byStage[order.stageIndex] ?? 0) + 1;
  }

  return {
    assignedOrders: {
      total: ordersPage.total,
      byStage,
    },
    support: {
      total: supportPage.total,
      open: supportPage.items.filter((t) => t.status !== 'Resolved').length,
    },
  };
}

export async function adminAssignOrder(
  client: SupabaseClient,
  orderId: string,
  manufacturerId: string | null,
): Promise<{ order: V2OrderDto }> {
  await assignV2OrderManufacturer(client, orderId, manufacturerId);
  const updated = await getV2OrderById(client, orderId, { includeCustomerContact: true });
  if (!updated) {
    throw new NotFoundError('Order not found');
  }
  return { order: updated };
}

export async function adminUpdateOrder(
  client: SupabaseClient,
  orderId: string,
  body: V2OrderUpdateBody,
): Promise<{ order: V2OrderDto }> {
  await updateV2Order(client, {
    orderId,
    expectedStage: body.paymentStatus ? null : (body.expectedStage ?? null),
    targetStage: body.paymentStatus ? null : (body.targetStage ?? null),
    reason: body.reason ?? null,
    paymentStatus: body.paymentStatus ?? null,
  });
  const updated = await getV2OrderById(client, orderId, { includeCustomerContact: true });
  if (!updated) {
    throw new NotFoundError('Order not found');
  }
  return { order: updated };
}

export async function manufacturerUpdateOrderStage(
  client: SupabaseClient,
  manufacturerId: string,
  orderId: string,
  body: V2ManufacturerStageBody,
): Promise<{ order: V2OrderDto }> {
  // Explicitly pass null for paymentStatus; manufacturers cannot change payment status.
  await updateV2Order(client, {
    orderId,
    expectedStage: body.expectedStage,
    targetStage: body.targetStage,
    reason: body.reason ?? null,
    paymentStatus: null,
  });
  const updated = await getV2OrderById(client, orderId, {
    manufacturerId,
    includeCustomerContact: false,
  });
  if (!updated) {
    throw new NotFoundError('Order not found');
  }
  return { order: updated };
}

export async function signOrderPhotosForManufacturer(
  client: SupabaseClient,
  manufacturerId: string,
  orderId: string,
  body: V2PhotoSignedUrlsBody,
) {
  const order = await getV2OrderById(client, orderId, {
    manufacturerId,
    includeCustomerContact: false,
  });
  if (!order) {
    throw new NotFoundError('Order not found');
  }

  const allowedPaths = new Set<string>();
  for (const item of order.items) {
    for (const p of item.photos) {
      allowedPaths.add(p);
    }
  }

  for (const requested of body.paths) {
    if (!allowedPaths.has(requested)) {
      throw new ForbiddenError('Requested photo does not belong to this assigned order');
    }
  }

  const items = await createV2OrderPhotoSignedUrls(client, body.paths, body.expiresIn);
  return { orderId, items };
}

export async function signOrderPhotosForAdmin(
  client: SupabaseClient,
  orderId: string,
  body: V2PhotoSignedUrlsBody,
) {
  const order = await getV2OrderById(client, orderId, {
    includeCustomerContact: true,
  });
  if (!order) {
    throw new NotFoundError('Order not found');
  }

  const allowedPaths = new Set<string>();
  for (const item of order.items) {
    for (const p of item.photos) {
      allowedPaths.add(p);
    }
  }

  for (const requested of body.paths) {
    if (!allowedPaths.has(requested)) {
      throw new ForbiddenError('Requested photo does not belong to this order');
    }
  }

  const items = await createV2OrderPhotoSignedUrls(client, body.paths, body.expiresIn);
  return { orderId, items };
}

export {
  getV2OrderById,
  getV2OwnProfile,
  listV2AdminCustomers,
  listV2AdminManufacturers,
  listV2Inventory,
  listV2Orders,
  listV2StockHistory,
  listV2SupportTickets,
  setV2ManufacturerActive,
  updateV2Stock,
  updateV2SupportTicketStatus,
};
export type {
  V2CustomersListQuery,
  V2OrderListQuery,
  V2StockHistoryQuery,
  V2StockUpdateBody,
  V2SupportListQuery,
  V2SupportUpdateBody,
};

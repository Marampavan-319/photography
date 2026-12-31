export interface OrderItemSummary {
  id: string;
  orderId: string;
  productId: string | null;
  name: string | null;
  category: string | null;
  img: string | null;
  qty: number;
  price: number;
  options: Record<string, unknown>;
  photoPath: string | null;
}

export interface OrderSummary {
  id: string;
  requestId: string | null;
  stage: string | null;
  subtotal: number;
  gst: number;
  total: number;
  paymentMethod: string | null;
  createdAt: string | null;
  items: OrderItemSummary[];
}

export interface OrderItemDetail {
  id: string;
  orderId: string;
  productId: string | null;
  snapshot: Record<string, unknown> | null;
  qty: number;
  price: number;
  options: Record<string, unknown>;
  photoPath: string | null;
}

export interface OrderDetail extends Omit<OrderSummary, 'items'> {
  customerName: string | null;
  customerEmail: string | null;
  customerPhone: string | null;
  deliveryAddress: unknown;
  deliveryNotes: string | null;
  items: OrderItemDetail[];
}

export interface OrderHistoryEntry {
  id: string;
  orderId: string;
  stage: string | null;
  changedAt: string | null;
}

export interface OrderHistoryResult {
  orderId: string;
  history: OrderHistoryEntry[];
}

import type { ChatbotIntent } from '../../types/chatbot.types';
import {
  CHATBOT_ORDER_LIMITS,
  chatbotOrderRefSchema,
  sanitizeCustomerOrder,
  type ChatbotOrderAdapter,
  type ChatbotOrderAuthContext,
  type PublicChatbotOrderSummary,
} from './order.adapter';

export interface ChatbotOrderResponse {
  reply: string;
  orders: PublicChatbotOrderSummary[];
  requiresAuth: boolean;
  fallbackUsed: boolean;
  ambiguous?: boolean;
  readOnlyBlocked?: boolean;
}

const NOT_FOUND_OR_UNAUTHORIZED_MESSAGE =
  'I could not find an order matching that reference on your account.';

const ORDER_MUTATION_PATTERN =
  /\b(?:cancel|modify|change|edit|refund|update)\s+(?:my\s+)?order\b/i;

const LATEST_ORDER_PATTERN = /\b(?:latest|last|most\s+recent|newest)\s+order\b/i;

export function extractOrderReference(rawMessage: string): string | null {
  const orderNumMatch = rawMessage.match(/\b(MP-[A-Z0-9]{8})\b/i);
  if (orderNumMatch?.[1]) {
    return orderNumMatch[1].toUpperCase();
  }
  const uuidMatch = rawMessage.match(
    /\b([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\b/i,
  );
  return uuidMatch?.[1] ?? null;
}

export function isCustomerSpecificDeliveryQuestion(rawMessage: string): boolean {
  return /\b(?:my\s+order|has\s+my|when\s+will\s+my|is\s+my\s+.+\s+ready|track\s+my)\b/i.test(
    rawMessage,
  );
}

function formatOrderDetail(order: PublicChatbotOrderSummary): string {
  const itemsText =
    order.productSummary.length > 0 ? order.productSummary.join(', ') : 'Items unavailable';
  const lastUpdate = order.lastUpdatedAt ?? 'Not available';
  const tracking = order.trackingInfo ?? 'Tracking information is not yet available.';
  const estimate = order.estimatedDispatch ?? 'Delivery estimate is not currently available.';
  const historyText =
    order.stageHistory.length > 0
      ? order.stageHistory.map((h) => `${h.stage} (${h.changedAt})`).join(' → ')
      : 'No stage updates recorded yet.';

  return [
    `Order ${order.orderNumber} (placed ${order.createdAt})`,
    `Status: ${order.status}`,
    `Products: ${itemsText}`,
    `Last update: ${lastUpdate}`,
    `History: ${historyText}`,
    `Shipment tracking: ${tracking}`,
    `Delivery estimate: ${estimate}`,
  ].join('\n');
}

function formatOrderSummaryLine(order: PublicChatbotOrderSummary): string {
  return `- ${order.orderNumber}: ${order.status} (placed ${order.createdAt})`;
}

/**
 * Authenticated, strictly read-only customer order tracking and history service.
 * Never invents order status, shipment dates, delivery dates, tracking numbers,
 * payment status, or refund status. Never sends private order data to Groq.
 */
export class ChatbotOrderService {
  private readonly adapter?: ChatbotOrderAdapter;

  constructor(adapter?: ChatbotOrderAdapter) {
    this.adapter = adapter;
  }

  public isAvailable(): boolean {
    return Boolean(this.adapter);
  }

  private assertAuthorizedCustomer(auth: ChatbotOrderAuthContext): string | null {
    if (!auth.isAuthenticated || !auth.customerId) {
      return null;
    }
    if (auth.portalRole !== 'customer') {
      return null;
    }
    return auth.customerId;
  }

  public async handleOrderIntent(
    intent: ChatbotIntent,
    rawMessage: string,
    auth: ChatbotOrderAuthContext,
  ): Promise<ChatbotOrderResponse> {
    // Strictly read-only: refuse mutations via chatbot.
    if (ORDER_MUTATION_PATTERN.test(rawMessage)) {
      return {
        reply:
          'I can only provide read-only order tracking and history. I cannot cancel, modify, refund, or update orders through chat. Please contact Customer Support for order changes.',
        orders: [],
        requiresAuth: false,
        fallbackUsed: false,
        readOnlyBlocked: true,
      };
    }

    const customerId = this.assertAuthorizedCustomer(auth);
    if (!customerId) {
      return {
        reply:
          'Please sign in with your Customer account to view order tracking or order history.',
        orders: [],
        requiresAuth: true,
        fallbackUsed: false,
      };
    }

    if (!this.adapter) {
      return {
        reply:
          'Order tracking data is temporarily unavailable. I cannot provide unverified order status or delivery details right now.',
        orders: [],
        requiresAuth: true,
        fallbackUsed: true,
      };
    }

    try {
      const extractedRef = extractOrderReference(rawMessage);
      if (extractedRef) {
        const validRef = chatbotOrderRefSchema.safeParse(extractedRef);
        if (!validRef.success) {
          return {
            reply: NOT_FOUND_OR_UNAUTHORIZED_MESSAGE,
            orders: [],
            requiresAuth: true,
            fallbackUsed: false,
          };
        }

        const rawOrder = await this.adapter.getCustomerOrderByRef(customerId, validRef.data);
        const order = rawOrder ? sanitizeCustomerOrder(rawOrder, customerId) : null;
        if (!order) {
          // Equivalent safe response for nonexistent or unauthorized order IDs.
          return {
            reply: NOT_FOUND_OR_UNAUTHORIZED_MESSAGE,
            orders: [],
            requiresAuth: true,
            fallbackUsed: false,
          };
        }

        return {
          reply: formatOrderDetail(order),
          orders: [order],
          requiresAuth: true,
          fallbackUsed: false,
        };
      }

      const rawOrders = await this.adapter.listCustomerOrders(
        customerId,
        CHATBOT_ORDER_LIMITS.maxOrdersReturned,
      );
      if (!Array.isArray(rawOrders)) {
        throw new Error('Invalid order response');
      }

      const orders = rawOrders
        .map((row) => sanitizeCustomerOrder(row, customerId))
        .filter((order): order is PublicChatbotOrderSummary => order !== null)
        .slice(0, CHATBOT_ORDER_LIMITS.maxOrdersReturned);

      if (orders.length === 0) {
        return {
          reply: 'You do not have any orders recorded on your account yet.',
          orders: [],
          requiresAuth: true,
          fallbackUsed: false,
        };
      }

      if (intent === 'order_history') {
        return {
          reply: `Here are your recent orders:\n${orders.map(formatOrderSummaryLine).join('\n')}`,
          orders,
          requiresAuth: true,
          fallbackUsed: false,
        };
      }

      if (LATEST_ORDER_PATTERN.test(rawMessage) || orders.length === 1) {
        return {
          reply: formatOrderDetail(orders[0]!),
          orders: [orders[0]!],
          requiresAuth: true,
          fallbackUsed: false,
        };
      }

      // Multiple orders without a specific reference: ask the customer to choose.
      return {
        reply: `You have multiple recent orders. Which order would you like to track?\n${orders
          .map(formatOrderSummaryLine)
          .join('\n')}`,
        orders,
        requiresAuth: true,
        fallbackUsed: false,
        ambiguous: true,
      };
    } catch {
      return {
        reply:
          'Order tracking data is temporarily unavailable. Please check My Profile → Order History or try again shortly.',
        orders: [],
        requiresAuth: true,
        fallbackUsed: true,
      };
    }
  }
}

export function createChatbotOrderService(adapter?: ChatbotOrderAdapter): ChatbotOrderService {
  return new ChatbotOrderService(adapter);
}

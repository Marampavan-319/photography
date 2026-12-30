import { createHash } from 'node:crypto';
import { z } from 'zod';
import { isSafeCustomerNavigationPath } from './faq.service';

/**
 * Customer shopping-journey assistance for Mindful AI Assistant:
 * - Saved cart (`public.photo_saved_cart`) — read-only unless approved confirmation RPC exists.
 * - Wishlist (`public.photo_customer_state.wishlist`) — read-only unless approved confirmation RPC exists.
 * - Registration, login, profile & password recovery guidance.
 * - Referral code & ambassador programme guidance (write-once at signup only).
 * - Checkout & purchase workflow guidance (test payment mode distinction).
 *
 * SECURITY:
 * - Private cart/wishlist data requires verified `customer` auth + ownership.
 * - Never sends private cart/wishlist data to Groq.
 * - Never collects passwords, OTPs, or auth tokens.
 * - Never auto-places orders or executes payments/refunds.
 */

export const cartActionSchema = z
  .object({
    action: z.enum(['add', 'remove', 'update_qty']),
    productId: z.string().trim().min(1).max(120).regex(/^[a-zA-Z0-9_-]+$/),
    variantId: z.string().trim().min(1).max(160).optional(),
    qty: z.number().int().min(1).max(99).optional(),
    hasRequiredCustomization: z.boolean().default(false),
    hasRequiredPhotoSubmission: z.boolean().default(false),
  })
  .strict();

export const wishlistActionSchema = z
  .object({
    action: z.enum(['add', 'remove']),
    productId: z.string().trim().min(1).max(120).regex(/^[a-zA-Z0-9_-]+$/),
  })
  .strict();

export type CartActionInput = z.infer<typeof cartActionSchema>;
export type WishlistActionInput = z.infer<typeof wishlistActionSchema>;

export interface CartItemSummary {
  productId: string;
  name: string;
  variantLabel?: string;
  qty: number;
  unitPriceInr: number | null;
  inStock: boolean | null;
}

export interface WishlistItemSummary {
  productId: string;
  name: string;
  priceInr: number | null;
  inStock: boolean | null;
  pagePath: string;
}

export interface ShoppingAuthContext {
  isAuthenticated: boolean;
  portalRole: 'customer' | 'admin' | 'manufacturer' | 'ambassador' | null;
  customerId: string | null;
  sessionId: string | null;
}

export interface ActionConfirmationPreview {
  actionType: 'cart' | 'wishlist';
  action: string;
  payloadHash: string;
  requiresExplicitConfirmation: true;
  executionEnabled: false;
  summary: string;
}

export interface ChatbotCartAdapter {
  getCustomerCart(customerId: string): Promise<CartItemSummary[]>;
}

export interface ChatbotWishlistAdapter {
  getCustomerWishlist(customerId: string): Promise<WishlistItemSummary[]>;
}

export function hashActionPayload(payload: Record<string, unknown>): string {
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

function safeNav(label: string, path: string): Array<{ label: string; path: string }> {
  return isSafeCustomerNavigationPath(path) ? [{ label, path }] : [];
}

export class ChatbotShoppingJourneyService {
  private readonly cartAdapter?: ChatbotCartAdapter;
  private readonly wishlistAdapter?: ChatbotWishlistAdapter;

  constructor(deps: { cartAdapter?: ChatbotCartAdapter; wishlistAdapter?: ChatbotWishlistAdapter } = {}) {
    this.cartAdapter = deps.cartAdapter;
    this.wishlistAdapter = deps.wishlistAdapter;
  }

  private getCustomerId(auth: ShoppingAuthContext): string | null {
    return auth.isAuthenticated && auth.portalRole === 'customer' && auth.customerId
      ? auth.customerId
      : null;
  }

  public async handleCartEnquiry(auth: ShoppingAuthContext) {
    const customerId = this.getCustomerId(auth);
    if (!customerId) {
      return {
        reply:
          'Please sign in with your Customer account to view your saved cart. Guests can browse products and add items locally in the Cart page.',
        requiresAuth: true,
        fallbackUsed: false,
        cartSummary: null,
        navigationActions: safeNav('Sign In', '/customer/auth'),
      };
    }

    if (!this.cartAdapter) {
      return {
        reply:
          'Your saved cart is temporarily unavailable in chat. Please open the Cart page to view your items and authoritative pricing.',
        requiresAuth: true,
        fallbackUsed: true,
        cartSummary: null,
        navigationActions: safeNav('Open Cart', '/cart'),
      };
    }

    try {
      const items = await this.cartAdapter.getCustomerCart(customerId);
      if (items.length === 0) {
        return {
          reply: 'Your saved cart is currently empty.',
          requiresAuth: true,
          fallbackUsed: false,
          cartSummary: { itemCount: 0, items: [], catalogueSubtotalInr: 0, finalCheckoutTotalAvailable: false },
          navigationActions: safeNav('Browse Catalogue', '/products'),
        };
      }

      const itemCount = items.reduce((sum, item) => sum + item.qty, 0);
      const hasAllPrices = items.every((item) => typeof item.unitPriceInr === 'number');
      const subtotal = hasAllPrices
        ? items.reduce((sum, item) => sum + item.qty * (item.unitPriceInr ?? 0), 0)
        : null;
      const unavailableCount = items.filter((item) => item.inStock === false).length;

      const lines = items.map(
        (i) =>
          `- ${i.qty}× ${i.name}${i.variantLabel ? ` (${i.variantLabel})` : ''}: ${i.unitPriceInr !== null ? `INR ${i.unitPriceInr} each` : 'Price unavailable'}${i.inStock === false ? ' [Out of stock]' : ''}`,
      );

      return {
        reply: [
          `Your saved cart has ${itemCount} item(s):`,
          ...lines,
          subtotal !== null
            ? `Catalogue subtotal: INR ${subtotal} (final checkout total including applicable GST is calculated on Checkout via authoritative quote).`
            : 'Final checkout total is calculated on the Checkout page.',
          ...(unavailableCount > 0 ? [`Note: ${unavailableCount} item(s) are currently out of stock.`] : []),
        ].join('\n'),
        requiresAuth: true,
        fallbackUsed: false,
        cartSummary: {
          itemCount,
          items,
          catalogueSubtotalInr: subtotal,
          finalCheckoutTotalAvailable: false,
        },
        navigationActions: safeNav('Open Cart', '/cart'),
      };
    } catch {
      return {
        reply: 'Your saved cart could not be loaded right now. Please open the Cart page.',
        requiresAuth: true,
        fallbackUsed: true,
        cartSummary: null,
        navigationActions: safeNav('Open Cart', '/cart'),
      };
    }
  }

  public prepareCartAction(rawInput: unknown, auth: ShoppingAuthContext) {
    const customerId = this.getCustomerId(auth);
    if (!customerId || !auth.sessionId) {
      return {
        reply: 'Please sign in with your Customer account to update your saved cart.',
        requiresAuth: true,
        fallbackUsed: false,
        actionPreview: undefined,
      };
    }

    const parsed = cartActionSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        reply: 'Please provide a valid product ID, variant, and quantity (1–99) for your cart request.',
        requiresAuth: true,
        fallbackUsed: false,
        actionPreview: undefined,
      };
    }

    const data = parsed.data;
    if (data.action === 'add' && (!data.hasRequiredCustomization || !data.hasRequiredPhotoSubmission)) {
      return {
        reply:
          'Please select the required product options (such as size or photo capacity) and complete the mandatory photo submission on the product page before adding this item to your cart.',
        requiresAuth: true,
        fallbackUsed: false,
        actionPreview: undefined,
      };
    }

    const payloadHash = hashActionPayload({
      customerId,
      sessionId: auth.sessionId,
      ...data,
    });

    const preview: ActionConfirmationPreview = {
      actionType: 'cart',
      action: data.action,
      payloadHash,
      requiresExplicitConfirmation: true,
      executionEnabled: false,
      summary: `Cart ${data.action} for ${data.productId}${data.variantId ? ` (${data.variantId})` : ''}${data.qty ? ` × ${data.qty}` : ''}`,
    };

    return {
      reply:
        'Cart updates require explicit confirmation bound to this session. Direct cart writes from chat are currently disabled until atomic confirmation storage is verified — please use the product or Cart page to apply this change.',
      requiresAuth: true,
      fallbackUsed: false,
      actionPreview: preview,
    };
  }

  public async handleWishlistEnquiry(auth: ShoppingAuthContext, maxBudget?: number) {
    const customerId = this.getCustomerId(auth);
    if (!customerId) {
      return {
        reply: 'Please sign in with your Customer account to view your saved wishlist.',
        requiresAuth: true,
        fallbackUsed: false,
        wishlistItems: [] as WishlistItemSummary[],
        navigationActions: safeNav('Sign In', '/customer/auth'),
      };
    }

    if (!this.wishlistAdapter) {
      return {
        reply: 'Your wishlist is temporarily unavailable in chat. Please visit the Wishlist page.',
        requiresAuth: true,
        fallbackUsed: true,
        wishlistItems: [] as WishlistItemSummary[],
        navigationActions: safeNav('Open Wishlist', '/wishlist'),
      };
    }

    try {
      let items = await this.wishlistAdapter.getCustomerWishlist(customerId);
      if (maxBudget !== undefined) {
        items = items.filter((item) => item.priceInr !== null && item.priceInr <= maxBudget);
      }

      return {
        reply:
          items.length > 0
            ? `Your saved wishlist${maxBudget !== undefined ? ` within INR ${maxBudget}` : ''}:\n${items
                .map((i) => `- ${i.name}: ${i.priceInr !== null ? `INR ${i.priceInr}` : 'Price unavailable'}`)
                .join('\n')}`
            : 'No matching items were found in your wishlist.',
        requiresAuth: true,
        fallbackUsed: false,
        wishlistItems: items,
        navigationActions: safeNav('Open Wishlist', '/wishlist'),
      };
    } catch {
      return {
        reply: 'Your wishlist could not be loaded right now. Please open the Wishlist page.',
        requiresAuth: true,
        fallbackUsed: true,
        wishlistItems: [] as WishlistItemSummary[],
        navigationActions: safeNav('Open Wishlist', '/wishlist'),
      };
    }
  }

  public prepareWishlistAction(rawInput: unknown, auth: ShoppingAuthContext) {
    const customerId = this.getCustomerId(auth);
    if (!customerId || !auth.sessionId) {
      return {
        reply: 'Please sign in with your Customer account to manage your wishlist.',
        requiresAuth: true,
        fallbackUsed: false,
        actionPreview: undefined,
      };
    }

    const parsed = wishlistActionSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        reply: 'Please provide a valid product ID to update your wishlist.',
        requiresAuth: true,
        fallbackUsed: false,
        actionPreview: undefined,
      };
    }

    const preview: ActionConfirmationPreview = {
      actionType: 'wishlist',
      action: parsed.data.action,
      payloadHash: hashActionPayload({ customerId, sessionId: auth.sessionId, ...parsed.data }),
      requiresExplicitConfirmation: true,
      executionEnabled: false,
      summary: `Wishlist ${parsed.data.action} for ${parsed.data.productId}`,
    };

    return {
      reply:
        'Wishlist changes require explicit confirmation. Direct wishlist writes from chat are currently disabled — please use the Wishlist or product page.',
      requiresAuth: true,
      fallbackUsed: false,
      actionPreview: preview,
    };
  }

  public getRegistrationGuidance(rawMessage: string) {
    if (/forgot\s+(?:my\s+)?password|reset\s+(?:my\s+)?password|recover\s+(?:my\s+)?password/i.test(rawMessage)) {
      return {
        reply:
          'Self-service password reset is not currently enabled on the Pavan portal gateway. Please contact Customer Support for account recovery assistance. Never share passwords, OTPs, or tokens in chat.',
        navigationActions: safeNav('Contact Support', '/support#support'),
      };
    }
    return {
      reply:
        'Create or sign in to a Customer account on the Customer Sign In page using your name, Indian mobile number, email, and password (an account is required to place orders). Never share passwords, OTPs, or tokens in chat.',
      navigationActions: [
        ...safeNav('Customer Sign In', '/customer/auth'),
        ...safeNav('My Profile', '/profile'),
      ],
    };
  }

  public getReferralGuidance() {
    return {
      reply:
        'A referral code can be entered only once during new Customer registration (it cannot be added retroactively). No customer discount is confirmed in current repository contracts, and the ambassador commission rule is currently 2% in test mode only. To become an ambassador, submit an application on the Apply Ambassador page.',
      navigationActions: [
        ...safeNav('Customer Sign In', '/customer/auth'),
        ...safeNav('Apply Ambassador', '/apply-ambassador'),
      ],
    };
  }

  public getCheckoutGuidance() {
    return {
      reply:
        'To place an order: select your product options and upload required photos (or a Google Drive link on supported products), add to cart, review your Cart, and complete Checkout. Online checkout currently runs in test payment mode (no live charge). I cannot place orders or process payments automatically.',
      navigationActions: [
        ...safeNav('Open Cart', '/cart'),
        ...safeNav('Checkout', '/checkout'),
      ],
    };
  }
}

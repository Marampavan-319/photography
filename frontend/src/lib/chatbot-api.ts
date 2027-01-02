/**
 * Same-origin Customer Portal client for Mindful AI Assistant.
 * Uses ONLY `/api/chatbot/*` endpoints. Zero Supabase or Groq credentials.
 * No browser storage persistence is used anywhere in this module.
 */

export type ChatbotLanguage = "en" | "ta" | "te" | "hi";

export type ChatbotLanguageHint =
  | ChatbotLanguage
  | "tanglish"
  | "hinglish"
  | "telugish"
  | "mixed";

export interface ChatbotHealthStatus {
  status: "disabled" | "degraded" | "ready";
  enabled: boolean;
  provider: string;
  model: string;
  llmConfigured: boolean;
  quotaEnforcementReady: boolean;
  databaseReady: boolean;
}

export interface ChatbotFaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
}

export interface ChatbotSession {
  id: string;
  title: string | null;
  status: "active" | "closed";
  createdAt: string;
  updatedAt: string;
}

export interface ChatbotMessageItem {
  id: string;
  sessionId: string;
  sender: "user" | "assistant" | "system";
  content: string;
  source: "rule" | "faq" | "database" | "llm" | "fallback";
  intent?: string | null;
  createdAt: string;
}

export interface ChatbotComboItem {
  name: string;
  qty: number;
}

export interface ChatbotProductCard {
  productId: string;
  productName: string;
  category: string;
  description?: string;
  selectedVariant: string | null;
  size?: string;
  priceInr: number | null;
  priceType: "catalogue_price" | "unavailable";
  stockStatus: "in_stock" | "out_of_stock" | "unknown";
  photoCapacity?: number;
  comboContents?: Array<string | ChatbotComboItem>;
  customizationOptions?: Array<string | { name?: string; label?: string }>;
  imageUrl?: string | null;
  pagePath: string;
  recommendationReason: string;
  dataAvailabilityStatus?: "verified" | "partial" | "unavailable";
}

export interface ChatbotOrderStageEvent {
  stage: string;
  changedAt: string;
}

export interface ChatbotOrderSummary {
  orderNumber: string;
  createdAt: string;
  status: string;
  stageIndex?: number;
  schemaVersion?: "v1_0_7" | "v2_0_8" | "unknown";
  productSummary: string[];
  stageHistory?: ChatbotOrderStageEvent[];
  lastUpdatedAt?: string | null;
  trackingInfo: string | null;
  trackingUrl?: string | null;
  estimatedDispatch: string | null;
}

export interface ChatbotCartItemSummary {
  productId: string;
  name: string;
  variantLabel?: string;
  qty: number;
  unitPriceInr: number | null;
  inStock: boolean | null;
  pagePath?: string;
}

export interface ChatbotCartSummary {
  itemCount: number;
  catalogueSubtotalInr: number | null;
  finalTotalAvailable?: boolean;
  items: ChatbotCartItemSummary[];
}

export interface ChatbotWishlistItem {
  productId: string;
  name: string;
  priceInr: number | null;
  inStock: boolean | null;
  pagePath: string;
}

export interface ChatbotActionPreview {
  actionType: "cart" | "wishlist";
  confirmedActionType?: ChatbotConfirmedActionType;
  action: string;
  confirmationId?: string;
  payload?: Record<string, unknown>;
  idempotencyKey?: string;
  payloadHash?: string;
  requiresExplicitConfirmation: true;
  executionEnabled: boolean;
  summary: string;
}

export interface ChatbotSupportTicketPreview {
  subject: string;
  category: string;
  description: string;
  payloadHash?: string;
  requiresExplicitConfirmation: true;
  executionEnabled?: boolean;
}

export interface ChatbotIntentResultItem {
  intent: string;
  reply: string;
  source: "rule" | "faq" | "database" | "llm" | "fallback";
  requiresAuth: boolean;
  fallbackUsed: boolean;
}

export interface ChatbotNavigationAction {
  label: string;
  path: string;
}

export interface ChatbotReplyPayload {
  messageId?: string;
  reply: string;
  source: "rule" | "faq" | "database" | "llm" | "fallback";
  intent: string;
  strategy?: "deterministic" | "faq" | "database" | "llm" | "auth_required" | "fallback";
  requiresAuth: boolean;
  fallbackUsed: boolean;
  requiresConfirmation?: boolean;
  detectedLanguage?: ChatbotLanguage;
  languageHint?: ChatbotLanguageHint;
  partialFailure?: boolean;
  truncatedIntents?: boolean;
  intentResults?: ChatbotIntentResultItem[];
  productCards?: ChatbotProductCard[];
  orderSummaries?: ChatbotOrderSummary[];
  cartSummary?: ChatbotCartSummary | null;
  wishlistItems?: ChatbotWishlistItem[];
  supportTicketPreview?: ChatbotSupportTicketPreview | null;
  actionPreview?: ChatbotActionPreview | null;
  navigationActions?: ChatbotNavigationAction[];
}

export const PAVAN_V2_ORDER_STAGES: readonly string[] = [
  "Order Placed",
  "Order Confirmed",
  "Manufacturer Processing",
  "Production",
  "Quality Check",
  "Packaging",
  "Dispatch",
  "Delivery",
  "Delivered",
];

export class ChatbotClientError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code:
      | "disabled"
      | "auth_required"
      | "rate_limited"
      | "timeout"
      | "network"
      | "aborted"
      | "error",
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "ChatbotClientError";
  }
}

const REQUEST_TIMEOUT_MS = 12_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string | null | undefined): boolean {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

export function isSafeChatbotNavPath(path: string): boolean {
  if (!path || path.includes("..") || path.includes("\\") || path.includes("//")) return false;
  return /^\/(?:$|products(?:\/[a-zA-Z0-9_-]+)?$|combos\/[a-zA-Z0-9_-]+$|cart$|checkout$|wishlist$|profile(?:\?[a-zA-Z0-9_=&-]+)?$|support(?:#[a-zA-Z0-9_-]+)?$|apply-ambassador$|customer\/auth$)/.test(
    path,
  );
}

/**
 * Only allow verified public relative asset paths or HTTPS public URLs.
 * Rejects signed storage URLs, private bucket paths, data URIs, and javascript: URIs.
 */
export function isSafePublicImageUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.includes("..")) return false;
  if (/^\/(?!\/)(?:images|assets|catalogue|products|api\/catalogue-images)\/[a-zA-Z0-9/_.-]+$/.test(trimmed)) {
    return !/[?#]/.test(trimmed);
  }
  if (/^https:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.searchParams.has("token") || parsed.pathname.includes("/object/sign/")) {
        return false;
      }
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export function isSafeTrackingUrl(url: string | null | undefined): boolean {
  if (!url || typeof url !== "string") return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {},
  signal?: AbortSignal,
): Promise<T> {
  const timeoutSignal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const combined = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

  let response: Response;
  try {
    response = await fetch(`/api/chatbot${path}`, {
      ...init,
      credentials: "same-origin",
      cache: "no-store",
      signal: combined,
      headers: {
        Accept: "application/json",
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...init.headers,
      },
    });
  } catch (err) {
    if (signal?.aborted) {
      throw new ChatbotClientError("Request cancelled.", 0, "aborted");
    }
    if (err instanceof Error && (err.name === "TimeoutError" || timeoutSignal.aborted)) {
      throw new ChatbotClientError("Request timed out. Please try again.", 504, "timeout");
    }
    throw new ChatbotClientError("Unable to reach the assistant right now.", 0, "network");
  }

  const parsed = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      parsed?.error?.message ??
      parsed?.error ??
      "Assistant is temporarily unavailable.";
    if (response.status === 503) {
      throw new ChatbotClientError(message, 503, "disabled");
    }
    if (response.status === 401 || response.status === 403) {
      throw new ChatbotClientError(message, response.status, "auth_required");
    }
    if (response.status === 429) {
      const retry = Number(response.headers.get("retry-after"));
      throw new ChatbotClientError(
        message,
        429,
        "rate_limited",
        Number.isFinite(retry) && retry > 0 ? retry : undefined,
      );
    }
    throw new ChatbotClientError(message, response.status, "error");
  }

  return (parsed?.data ?? parsed) as T;
}

export const chatbotApi = {
  getWelcomeState: (signal?: AbortSignal) =>
    requestJson<{ shouldShow: boolean }>("/welcome-state", { method: "GET" }, signal),
  dismissWelcome: (signal?: AbortSignal) =>
    requestJson<{ dismissed: boolean }>(
      "/welcome-dismiss",
      { method: "POST", body: JSON.stringify({}) },
      signal,
    ),
  getHealth: (signal?: AbortSignal) =>
    requestJson<ChatbotHealthStatus>("/health", { method: "GET" }, signal),
  getFaqs: (category?: string, signal?: AbortSignal) => {
    const qs = category ? `?category=${encodeURIComponent(category)}` : "";
    return requestJson<{ faqs: ChatbotFaqItem[] }>(`/faqs${qs}`, { method: "GET" }, signal);
  },
  createSession: (title?: string, signal?: AbortSignal) =>
    requestJson<{ session: ChatbotSession }>(
      "/sessions",
      { method: "POST", body: JSON.stringify(title ? { title } : {}) },
      signal,
    ),
  listSessions: (signal?: AbortSignal) =>
    requestJson<{ sessions: ChatbotSession[] }>("/sessions", { method: "GET" }, signal),
  getMessages: (sessionId: string, signal?: AbortSignal) =>
    requestJson<{ sessionId?: string; messages: ChatbotMessageItem[] }>(
      `/sessions/${encodeURIComponent(sessionId)}/messages`,
      { method: "GET" },
      signal,
    ),
  sendMessage: (
    sessionId: string,
    content: string,
    options?:
      | { preferredLanguage?: ChatbotLanguage; idempotencyKey?: string; signal?: AbortSignal }
      | AbortSignal,
  ) => {
    const isSignal = options instanceof AbortSignal;
    const signal = isSignal ? options : options?.signal;
    const preferredLanguage = isSignal ? undefined : options?.preferredLanguage;
    const idempotencyKey = isSignal ? undefined : options?.idempotencyKey;
    // Matches backend Zod `.strict()` schema: { sessionId, content, preferredLanguage? }.
    // Never automatically retry message submissions to avoid duplicates.
    return requestJson<ChatbotReplyPayload>(
      "/messages",
      {
        method: "POST",
        headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
        body: JSON.stringify({
          sessionId,
          content,
          ...(preferredLanguage ? { preferredLanguage } : {}),
        }),
      },
      signal,
    );
  },
  submitFeedback: (
    sessionId: string,
    messageId: string,
    rating: -1 | 1,
    comment?: string,
    signal?: AbortSignal,
  ) =>
    requestJson<{ feedback: { id: string } }>(
      "/feedback",
      {
        method: "POST",
        body: JSON.stringify({ sessionId, messageId, rating, ...(comment ? { comment } : {}) }),
      },
      signal,
    ),
  prepareAction: (
    input: {
      sessionId: string;
      actionType: ChatbotConfirmedActionType;
      payload: Record<string, unknown>;
      idempotencyKey: string;
    },
    signal?: AbortSignal,
  ) =>
    requestJson<{ confirmation: ChatbotActionConfirmation }>(
      "/actions/prepare",
      { method: "POST", body: JSON.stringify(input) },
      signal,
    ),
  confirmAction: (
    input: {
      confirmationId: string;
      sessionId: string;
      actionType: ChatbotConfirmedActionType;
      payload: Record<string, unknown>;
      idempotencyKey: string;
      explicitlyConfirmed: true;
    },
    signal?: AbortSignal,
  ) =>
    requestJson<ChatbotActionExecutionResult>(
      "/actions/confirm",
      { method: "POST", body: JSON.stringify(input) },
      signal,
    ),
  cancelAction: (
    input: { confirmationId: string; sessionId: string },
    signal?: AbortSignal,
  ) =>
    requestJson<{ cancelled: boolean }>(
      "/actions/cancel",
      { method: "POST", body: JSON.stringify(input) },
      signal,
    ),
};

export type ChatbotConfirmedActionType =
  | "cart_add"
  | "cart_update_qty"
  | "wishlist_add"
  | "wishlist_remove";

export interface ChatbotActionConfirmation {
  id: string;
  actionType: ChatbotConfirmedActionType;
  status: "pending" | "consumed" | "executed" | "failed" | "uncertain" | "cancelled" | "expired";
  payloadHash: string;
  idempotencyKey: string;
  createdAt: string;
  expiresAt: string;
  executionEnabled: false;
}

export type ChatbotActionExecutionResult =
  | {
      executed: true;
      actionType: ChatbotConfirmedActionType;
      status: "executed";
      resultRef: string;
      summary: string;
    }
  | {
      executed: false;
      actionType?: ChatbotConfirmedActionType;
      status: "disabled" | "rejected" | "failed" | "uncertain";
      reason: string;
    };

/**
 * Confirms a prepared chatbot action via the BFF gateway.
 * Remains blocked server-side while `executionEnabled = false`.
 * Emits `mp-customer-state-refresh` when an action actually executes.
 */
export async function confirmChatbotAction(input: {
  confirmationId: string;
  sessionId: string;
  actionType: ChatbotConfirmedActionType;
  payload: Record<string, unknown>;
  idempotencyKey: string;
}): Promise<ChatbotActionExecutionResult> {
  const response = await fetch("/api/chatbot/actions/confirm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({
      ...input,
      explicitlyConfirmed: true,
    }),
  });
  const data = (await response.json().catch(() => ({}))) as Partial<ChatbotActionExecutionResult> & {
    error?: string;
    message?: string;
  };
  if (!response.ok) {
    return {
      executed: false,
      actionType: input.actionType,
      status: "failed",
      reason: data.error || data.message || "Action confirmation failed.",
    };
  }
  if (data.executed === true && typeof window !== "undefined") {
    window.dispatchEvent(new Event("mp-customer-state-refresh"));
  }
  return data as ChatbotActionExecutionResult;
}

/**
 * Cancels a pending chatbot action confirmation via the BFF gateway.
 */
export async function cancelChatbotAction(input: {
  confirmationId: string;
  sessionId: string;
}): Promise<{ cancelled: boolean; reason?: string }> {
  const response = await fetch("/api/chatbot/actions/cancel", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(input),
  });
  const data = (await response.json().catch(() => ({}))) as {
    cancelled?: boolean;
    error?: string;
    message?: string;
  };
  if (!response.ok) {
    return {
      cancelled: false,
      reason: data.error || data.message || "Action cancellation failed.",
    };
  }
  return { cancelled: Boolean(data.cancelled ?? true) };
}

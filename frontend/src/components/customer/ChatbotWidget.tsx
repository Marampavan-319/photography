"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  History,
  MessageSquare,
  Minus,
  Plus,
  RotateCcw,
  Send,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import { useStore } from "@/context/StoreContext";
import {
  chatbotApi,
  ChatbotClientError,
  cancelChatbotAction,
  confirmChatbotAction,
  isSafeChatbotNavPath,
  isSafePublicImageUrl,
  isSafeTrackingUrl,
  isValidUuid,
  PAVAN_V2_ORDER_STAGES,
  type ChatbotLanguage,
  type ChatbotOrderSummary,
  type ChatbotProductCard,
  type ChatbotReplyPayload,
  type ChatbotSession,
} from "@/lib/chatbot-api";
import { getChatbotStrings, type ChatbotUiStrings } from "@/lib/chatbot-i18n";

interface UiMessage {
  id: string;
  sender: "user" | "assistant";
  text: string;
  createdAt?: string;
  persisted?: boolean;
  payload?: ChatbotReplyPayload;
}

interface WidgetPosition {
  x: number;
  y: number;
}

interface QuickActionDef {
  id: keyof ChatbotUiStrings["quickActions"];
  prompt: string;
  privateAccount?: boolean;
}

const DEFAULT_MARGIN = 20;
const DRAG_THRESHOLD_PX = 6;
const LAUNCHER_SIZE = 56;
const PANEL_WIDTH = 400;
const PANEL_HEIGHT = 540;

const QUICK_ACTION_DEFS: QuickActionDef[] = [
  { id: "budget", prompt: "Find products within my budget" },
  { id: "combos", prompt: "What combos are available?" },
  { id: "gift", prompt: "Recommend a gift for a special occasion" },
  { id: "album", prompt: "Help me find an album for my photos" },
  { id: "track", prompt: "Where is my order?", privateAccount: true },
  { id: "cart", prompt: "What is in my cart?", privateAccount: true },
  { id: "wishlist", prompt: "Show my wishlist", privateAccount: true },
  { id: "upload", prompt: "How do I upload my photos?" },
  { id: "delivery", prompt: "How does delivery work?" },
];

const LANGUAGE_LABELS: Record<ChatbotLanguage, string> = {
  en: "EN",
  ta: "தமிழ்",
  te: "తెలుగు",
  hi: "हिन्दी",
};

function clampPosition(pos: WidgetPosition, width: number, height: number): WidgetPosition {
  const maxX = Math.max(8, window.innerWidth - width - 8);
  const maxY = Math.max(8, window.innerHeight - height - 8);
  return {
    x: Math.min(Math.max(8, pos.x), maxX),
    y: Math.min(Math.max(8, pos.y), maxY),
  };
}

function getDefaultPos(width: number, height: number): WidgetPosition {
  if (typeof window === "undefined") return { x: 20, y: 20 };
  return clampPosition(
    {
      x: window.innerWidth - width - DEFAULT_MARGIN,
      y: window.innerHeight - height - DEFAULT_MARGIN,
    },
    width,
    height,
  );
}

function formatTime(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatDate(iso?: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" });
}

function stockBadgeLabel(status: ChatbotProductCard["stockStatus"], t: ChatbotUiStrings): string {
  if (status === "in_stock") return t.inStock;
  if (status === "out_of_stock") return t.outOfStock;
  return t.stockUnverified;
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest("button, a, input, select, textarea, [data-no-drag='true']"));
}

function OrderTimeline({ order, t }: { order: ChatbotOrderSummary; t: ChatbotUiStrings }) {
  const isV2 = order.schemaVersion === "v2_0_8";
  const stageIdx =
    typeof order.stageIndex === "number" && order.stageIndex >= 0 && order.stageIndex <= 8
      ? order.stageIndex
      : isV2
        ? PAVAN_V2_ORDER_STAGES.findIndex((s) => s.toLowerCase() === order.status.toLowerCase())
        : -1;

  return (
    <div
      data-testid="chatbot-order-card"
      className="rounded-xl border border-outline-variant bg-surface-container-low p-2.5 text-xs space-y-2"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-on-surface break-all">{order.orderNumber}</p>
          {formatDate(order.createdAt) && (
            <p className="text-[11px] text-on-surface-variant">{formatDate(order.createdAt)}</p>
          )}
        </div>
        <span className="shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
          {order.status}
        </span>
      </div>

      {order.productSummary.length > 0 && (
        <ul className="list-disc list-inside text-[11px] text-on-surface-variant space-y-0.5">
          {order.productSummary.map((item, idx) => (
            <li key={`${order.orderNumber}-item-${idx}`} className="break-words">
              {item}
            </li>
          ))}
        </ul>
      )}

      {stageIdx >= 0 && (
        <ol className="space-y-1 pt-1 border-t border-outline-variant/60" aria-label="Order milestones">
          {PAVAN_V2_ORDER_STAGES.map((stageName, idx) => {
            const done = idx <= stageIdx;
            const current = idx === stageIdx;
            return (
              <li
                key={stageName}
                className={`flex items-center gap-1.5 text-[11px] ${
                  current
                    ? "font-semibold text-primary"
                    : done
                      ? "text-on-surface"
                      : "text-on-surface-variant/60"
                }`}
              >
                {done ? (
                  <CheckCircle2 className="h-3 w-3 shrink-0 text-primary" aria-hidden="true" />
                ) : (
                  <Clock className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
                )}
                <span>
                  {idx}. {stageName}
                </span>
              </li>
            );
          })}
        </ol>
      )}

      {order.stageHistory && order.stageHistory.length > 0 && (
        <div className="pt-1 border-t border-outline-variant/60 space-y-0.5">
          {order.stageHistory.map((ev, idx) => (
            <p key={`${ev.stage}-${idx}`} className="text-[11px] text-on-surface-variant">
              {ev.stage}
              {formatDate(ev.changedAt) ? ` — ${formatDate(ev.changedAt)}` : ""}
            </p>
          ))}
        </div>
      )}

      <div className="pt-1 border-t border-outline-variant/60 text-[11px] text-on-surface-variant space-y-0.5">
        <p>{t.orderStageNotice}</p>
        {order.trackingInfo && <p className="break-words">{order.trackingInfo}</p>}
        {order.trackingUrl && isSafeTrackingUrl(order.trackingUrl) && (
          <a
            href={order.trackingUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-primary underline font-medium"
          >
            {order.trackingUrl}
          </a>
        )}
        {order.estimatedDispatch && <p>{order.estimatedDispatch}</p>}
      </div>
    </div>
  );
}

function formatComboContentItem(item: unknown): string | null {
  if (typeof item === "string") {
    const trimmed = item.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (item && typeof item === "object" && !Array.isArray(item)) {
    const entry = item as { name?: unknown; qty?: unknown };
    const name = typeof entry.name === "string" ? entry.name.trim() : "";
    if (!name) return null;
    const qty =
      typeof entry.qty === "number" && Number.isFinite(entry.qty) && entry.qty > 0
        ? Math.floor(entry.qty)
        : typeof entry.qty === "string" && /^\d+$/.test(entry.qty.trim())
          ? Math.max(1, Number(entry.qty.trim()))
          : null;
    return qty !== null && qty > 1 ? `${qty} × ${name}` : name;
  }
  return null;
}

function formatCustomizationOption(item: unknown): string | null {
  if (typeof item === "string") {
    const trimmed = item.trim();
    return trimmed.length > 0 ? trimmed : null;
  }
  if (item && typeof item === "object" && !Array.isArray(item)) {
    const entry = item as { label?: unknown; name?: unknown };
    const text =
      typeof entry.label === "string" && entry.label.trim()
        ? entry.label.trim()
        : typeof entry.name === "string" && entry.name.trim()
          ? entry.name.trim()
          : "";
    return text || null;
  }
  return null;
}

function ProductCard({ card, t }: { card: ChatbotProductCard; t: ChatbotUiStrings }) {
  if (!card || typeof card !== "object") return null;
  const productName = typeof card.productName === "string" ? card.productName : "";
  if (!productName) return null;
  const category = typeof card.category === "string" ? card.category : "";
  const size = typeof card.size === "string" ? card.size : "";
  const selectedVariant = typeof card.selectedVariant === "string" ? card.selectedVariant : "";
  const comboLines = Array.isArray(card.comboContents)
    ? card.comboContents.map(formatComboContentItem).filter((line): line is string => line !== null)
    : [];
  const optionLabels = Array.isArray(card.customizationOptions)
    ? card.customizationOptions
        .map(formatCustomizationOption)
        .filter((opt): opt is string => opt !== null)
    : [];
  const showImage = isSafePublicImageUrl(card.imageUrl);
  return (
    <div
      data-testid="chatbot-product-card"
      className="w-full rounded-xl border border-outline-variant bg-surface-container-low p-3 text-xs space-y-2 min-w-0"
    >
      {showImage && (
        <Image
          src={card.imageUrl!}
          alt={productName}
          width={360}
          height={128}
          unoptimized
          className="h-28 w-full rounded-lg object-cover border border-outline-variant/60"
        />
      )}
      <div className="space-y-0.5 min-w-0">
        <p className="font-semibold text-on-surface break-words">{productName}</p>
        {category && <p className="text-[11px] text-on-surface-variant break-words">{category}</p>}
      </div>
      <div className="flex flex-wrap gap-1">
        <span className="rounded-full bg-surface px-1.5 py-0.5 text-[10px] border border-outline-variant/70">
          {stockBadgeLabel(card.stockStatus, t)}
        </span>
        {size && (
          <span className="rounded-full bg-surface px-1.5 py-0.5 text-[10px] border border-outline-variant/70">
            {size}
          </span>
        )}
        {typeof card.photoCapacity === "number" && (
          <span className="rounded-full bg-surface px-1.5 py-0.5 text-[10px] border border-outline-variant/70">
            {card.photoCapacity} photos
          </span>
        )}
      </div>
      {selectedVariant && (
        <p className="text-[11px] text-on-surface-variant break-words">{selectedVariant}</p>
      )}
      <p className="text-[11px] font-medium text-on-surface">
        {typeof card.priceInr === "number" && Number.isFinite(card.priceInr) ? (
          <>
            INR {card.priceInr}{" "}
            <span className="font-normal text-on-surface-variant">{t.cataloguePriceNote}</span>
          </>
        ) : (
          <span className="font-normal text-on-surface-variant">{t.priceUnavailable}</span>
        )}
      </p>
      {comboLines.length > 0 && (
        <div className="text-[11px] text-on-surface-variant">
          <p className="font-medium text-on-surface">{t.includesLabel}</p>
          <ul className="list-disc list-inside">
            {comboLines.map((item, idx) => (
              <li key={`${card.productId}-combo-${idx}`} className="break-words">
                {item}
              </li>
            ))}
          </ul>
        </div>
      )}
      {optionLabels.length > 0 && (
        <p className="text-[11px] text-on-surface-variant break-words">
          {t.optionsLabel} {optionLabels.join(", ")}
        </p>
      )}
      {isSafeChatbotNavPath(card.pagePath) && (
        <Link href={card.pagePath} className="inline-block text-primary underline font-semibold">
          {t.viewProduct}
        </Link>
      )}
    </div>
  );
}

/**
 * Draggable, responsive, accessible Customer Portal chatbot overlay.
 * Temporary React state only — no localStorage / sessionStorage usage.
 * Live traffic stays disabled while CHATBOT_ENABLED=false.
 */
export function ChatbotWidget() {
  const { profile, isLoggedIn } = useStore();
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [showWelcome, setShowWelcome] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [language, setLanguage] = useState<ChatbotLanguage>("en");
  const [status, setStatus] = useState<"idle" | "checking" | "disabled" | "ready" | "error">("idle");
  const [statusMessageKey, setStatusMessageKey] = useState<
    "disabled" | "db_unavailable" | "fallback_unavailable" | "connect_error" | null
  >(null);
  const [statusMessageOverride, setStatusMessageOverride] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [sessions, setSessions] = useState<ChatbotSession[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [messages, setMessages] = useState<UiMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [errorText, setErrorText] = useState("");
  const [retryAfterSeconds, setRetryAfterSeconds] = useState<number | null>(null);
  const [feedbackState, setFeedbackState] = useState<Record<string, "sending" | "error" | -1 | 1>>({});
  const [pos, setPos] = useState<WidgetPosition | null>(null);

  const t = getChatbotStrings(language);

  const panelRef = useRef<HTMLElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);
  const launcherRef = useRef<HTMLButtonElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const ownerRef = useRef<string | null>(null);
  const welcomedOwnerRef = useRef<string | null>(null);
  const activeRequestRef = useRef<AbortController | null>(null);
  const pendingTurnRef = useRef<{ signature: string; key: string } | null>(null);

  const getCurrentDimensions = useCallback((): { width: number; height: number } => {
    if (!isOpen || isMinimized) {
      return { width: LAUNCHER_SIZE, height: LAUNCHER_SIZE };
    }
    const rect = panelRef.current?.getBoundingClientRect();
    if (rect && rect.width > 0 && rect.height > 0) {
      return { width: rect.width, height: rect.height };
    }
    return {
      width: Math.min(PANEL_WIDTH, window.innerWidth - 16),
      height: Math.min(PANEL_HEIGHT, window.innerHeight - 32),
    };
  }, [isOpen, isMinimized]);

  const cancelActiveRequest = useCallback(() => {
    if (activeRequestRef.current) {
      activeRequestRef.current.abort();
      activeRequestRef.current = null;
    }
  }, []);

  const resetPrivateState = useCallback(() => {
    cancelActiveRequest();
    setSessionId(null);
    setSessions([]);
    setMessages([]);
    setShowHistory(false);
    setShowWelcome(false);
    setErrorText("");
    setRetryAfterSeconds(null);
    setFeedbackState({});
    setSending(false);
    setStatus("idle");
    setStatusMessageKey(null);
    setStatusMessageOverride("");
  }, [cancelActiveRequest]);

  useEffect(() => () => cancelActiveRequest(), [cancelActiveRequest]);

  // Keep launcher/panel clamped inside viewport on open, minimize, resize, and orientation change.
  useEffect(() => {
    const syncPos = () => {
      const { width, height } = getCurrentDimensions();
      setPos((prev) => clampPosition(prev ?? getDefaultPos(width, height), width, height));
    };
    syncPos();
    window.addEventListener("resize", syncPos);
    window.addEventListener("orientationchange", syncPos);
    return () => {
      window.removeEventListener("resize", syncPos);
      window.removeEventListener("orientationchange", syncPos);
    };
  }, [getCurrentDimensions]);

  // Refresh-safe once-per-login-session welcome popup backed by HttpOnly cookie via BFF.
  useEffect(() => {
    const currentOwner = isLoggedIn && profile?.id ? profile.id : null;
    if (ownerRef.current !== currentOwner) {
      if (ownerRef.current !== null) {
        resetPrivateState();
        welcomedOwnerRef.current = null;
      }
      ownerRef.current = currentOwner;
    }
    if (currentOwner && welcomedOwnerRef.current !== currentOwner) {
      welcomedOwnerRef.current = currentOwner;
      const controller = new AbortController();
      void chatbotApi
        .getWelcomeState(controller.signal)
        .then((res) => {
          if (!controller.signal.aborted && res.shouldShow) {
            setShowWelcome(true);
          }
        })
        .catch(() => {
          // Non-fatal; never block customer portal.
        });
      return () => controller.abort();
    }
  }, [isLoggedIn, profile?.id, resetPrivateState]);

  useEffect(() => {
    const onSessionEnded = () => {
      welcomedOwnerRef.current = null;
      ownerRef.current = null;
      resetPrivateState();
    };
    window.addEventListener("mp-session-ended", onSessionEnded);
    return () => window.removeEventListener("mp-session-ended", onSessionEnded);
  }, [resetPrivateState]);

  const dismissWelcomePopup = useCallback(() => {
    setShowWelcome(false);
    void chatbotApi.dismissWelcome().catch(() => {
      // Non-fatal.
    });
  }, []);

  // Close panel (preserves conversation) and restore focus to launcher.
  const handleClose = useCallback(() => {
    dragRef.current = null;
    setIsOpen(false);
    setIsMinimized(false);
    requestAnimationFrame(() => launcherRef.current?.focus());
  }, []);

  // Minimize panel (preserves conversation).
  const handleMinimize = useCallback(() => {
    dragRef.current = null;
    setIsMinimized(true);
    requestAnimationFrame(() => launcherRef.current?.focus());
  }, []);

  // Escape closes open panel or dismisses welcome popup.
  useEffect(() => {
    if ((!isOpen || isMinimized) && !showWelcome) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (isOpen && !isMinimized) {
          handleClose();
        } else if (showWelcome) {
          dismissWelcomePopup();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isMinimized, showWelcome, handleClose, dismissWelcomePopup]);

  useEffect(() => {
    if (isOpen && !isMinimized) {
      messagesEndRef.current?.scrollIntoView?.({ behavior: "smooth", block: "end" });
    }
  }, [messages.length, sending, isOpen, isMinimized]);

  const checkHealth = useCallback(async () => {
    cancelActiveRequest();
    const controller = new AbortController();
    activeRequestRef.current = controller;
    setStatus("checking");
    setErrorText("");
    setRetryAfterSeconds(null);
    setStatusMessageKey(null);
    setStatusMessageOverride("");
    try {
      const health = await chatbotApi.getHealth(controller.signal);
      if (controller.signal.aborted) return;
      if (!health.enabled || health.status === "disabled") {
        setStatus("disabled");
        setStatusMessageKey("disabled");
      } else if (!health.databaseReady) {
        setStatus("disabled");
        setStatusMessageKey("db_unavailable");
      } else {
        setStatus("ready");
      }
    } catch (err) {
      if (err instanceof ChatbotClientError && err.code === "aborted") return;
      if (err instanceof ChatbotClientError && err.code === "disabled") {
        setStatus("disabled");
        setStatusMessageKey("fallback_unavailable");
      } else {
        setStatus("error");
        setStatusMessageKey("connect_error");
        if (err instanceof Error && err.message) {
          setStatusMessageOverride(err.message);
        }
      }
    }
  }, [cancelActiveRequest]);

  const handleOpen = useCallback(() => {
    dragRef.current = null;
    if (showWelcome) {
      dismissWelcomePopup();
    }
    setIsOpen(true);
    setIsMinimized(false);
    if (status === "idle") {
      void checkHealth();
    }
  }, [status, checkHealth, showWelcome, dismissWelcomePopup]);

  const submitPrompt = useCallback(
    async (rawText: string) => {
      const content = rawText.trim();
      if (!content || sending || status !== "ready") return;

      cancelActiveRequest();
      const controller = new AbortController();
      activeRequestRef.current = controller;
      setSending(true);
      setErrorText("");
      setRetryAfterSeconds(null);
      setShowHistory(false);

      try {
        let activeSession = sessionId;
        if (!activeSession) {
          const created = await chatbotApi.createSession(undefined, controller.signal);
          if (controller.signal.aborted) return;
          activeSession = created.session.id;
          setSessionId(activeSession);
        }

        const signature = `${activeSession}:${language}:${content}`;
        if (!pendingTurnRef.current || pendingTurnRef.current.signature !== signature) {
          pendingTurnRef.current = {
            signature,
            key:
              typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
                ? crypto.randomUUID()
                : `turn-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
          };
        }
        const idempotencyKey = pendingTurnRef.current.key;

        const userMsgId = `u-${Date.now()}`;
        setMessages((prev) => [
          ...prev,
          { id: userMsgId, sender: "user", text: content, createdAt: new Date().toISOString() },
        ]);
        const reply = await chatbotApi.sendMessage(activeSession, content, {
          preferredLanguage: language,
          idempotencyKey,
          signal: controller.signal,
        });
        pendingTurnRef.current = null;
        if (controller.signal.aborted) return;
        const hasPersistedId = isValidUuid(reply.messageId);
        setMessages((prev) => [
          ...prev,
          {
            id: hasPersistedId ? reply.messageId! : `a-${Date.now()}`,
            sender: "assistant",
            text: reply.reply,
            createdAt: new Date().toISOString(),
            persisted: hasPersistedId,
            payload: reply,
          },
        ]);
      } catch (err) {
        if (err instanceof ChatbotClientError && err.code === "aborted") return;
        if (err instanceof ChatbotClientError && err.code === "rate_limited") {
          setRetryAfterSeconds(err.retryAfterSeconds ?? null);
        }
        setErrorText(err instanceof Error ? err.message : t.connectErrorMessage);
      } finally {
        if (activeRequestRef.current === controller) {
          activeRequestRef.current = null;
        }
        setSending(false);
      }
    },
    [cancelActiveRequest, language, sending, sessionId, status, t.connectErrorMessage],
  );

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content || sending || status !== "ready") return;
    setDraft("");
    await submitPrompt(content);
  };

  const handleNewConversation = () => {
    cancelActiveRequest();
    setSessionId(null);
    setMessages([]);
    setErrorText("");
    setRetryAfterSeconds(null);
    setFeedbackState({});
    setShowHistory(false);
  };

  const handleToggleHistory = async () => {
    const next = !showHistory;
    setShowHistory(next);
    if (!next || !isLoggedIn || status !== "ready") return;
    setLoadingHistory(true);
    setErrorText("");
    try {
      const data = await chatbotApi.listSessions();
      setSessions(data.sessions ?? []);
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : t.connectErrorMessage);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleOpenSession = async (targetSessionId: string) => {
    if (!isValidUuid(targetSessionId)) return;
    cancelActiveRequest();
    const controller = new AbortController();
    activeRequestRef.current = controller;
    setLoadingHistory(true);
    setErrorText("");
    try {
      const data = await chatbotApi.getMessages(targetSessionId, controller.signal);
      if (controller.signal.aborted) return;
      setSessionId(targetSessionId);
      setMessages(
        (data.messages ?? [])
          .filter((m) => m.sender === "user" || m.sender === "assistant")
          .map((m) => ({
            id: m.id,
            sender: m.sender === "user" ? "user" : "assistant",
            text: m.content,
            createdAt: m.createdAt,
            persisted: isValidUuid(m.id),
          })),
      );
      setShowHistory(false);
    } catch (err) {
      if (err instanceof ChatbotClientError && err.code === "aborted") return;
      setErrorText(err instanceof Error ? err.message : t.connectErrorMessage);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleFeedback = async (messageId: string, rating: -1 | 1) => {
    if (!sessionId || !isValidUuid(sessionId) || !isValidUuid(messageId)) return;
    const existing = feedbackState[messageId];
    if (existing === "sending" || existing === 1 || existing === -1) return;

    setFeedbackState((prev) => ({ ...prev, [messageId]: "sending" }));
    try {
      await chatbotApi.submitFeedback(sessionId, messageId, rating);
      setFeedbackState((prev) => ({ ...prev, [messageId]: rating }));
    } catch {
      setFeedbackState((prev) => ({ ...prev, [messageId]: "error" }));
    }
  };

  // Drag handlers: NEVER capture pointer on interactive control buttons (fixes Close/Minimize clicks).
  const onPointerDown = (e: React.PointerEvent<HTMLElement>, allowFromButtons = false) => {
    if (!allowFromButtons && isInteractiveTarget(e.target)) {
      return;
    }
    if (e.pointerType === "mouse" && e.button !== 0) {
      return;
    }
    const { width, height } = getCurrentDimensions();
    const base = pos ?? getDefaultPos(width, height);
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      origX: base.x,
      origY: base.y,
      moved: false,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointer id.
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
      drag.moved = true;
    }
    if (drag.moved) {
      e.preventDefault();
      const { width, height } = getCurrentDimensions();
      setPos(clampPosition({ x: drag.origX + dx, y: drag.origY + dy }, width, height));
    }
  };

  const endDrag = (e: React.PointerEvent<HTMLElement>, isLauncher: boolean) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const wasMoved = drag.moved;
    dragRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore synthetic events.
    }
    if (isLauncher && !wasMoved) {
      handleOpen();
    }
  };

  const onPointerCancel = (e: React.PointerEvent<HTMLElement>) => {
    if (dragRef.current?.pointerId === e.pointerId) {
      dragRef.current = null;
    }
  };

  const onKeyMove = (e: React.KeyboardEvent<HTMLElement>) => {
    if (isInteractiveTarget(e.target) && e.currentTarget !== e.target) return;
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const step = 20;
    const { width, height } = getCurrentDimensions();
    const base = pos ?? getDefaultPos(width, height);
    if (e.key === "ArrowLeft") setPos(clampPosition({ x: base.x - step, y: base.y }, width, height));
    if (e.key === "ArrowRight") setPos(clampPosition({ x: base.x + step, y: base.y }, width, height));
    if (e.key === "ArrowUp") setPos(clampPosition({ x: base.x, y: base.y - step }, width, height));
    if (e.key === "ArrowDown") setPos(clampPosition({ x: base.x, y: base.y + step }, width, height));
  };

  const resetPosition = () => {
    const { width, height } = getCurrentDimensions();
    setPos(getDefaultPos(width, height));
  };

  const resolvedStatusMessage =
    statusMessageKey === "disabled"
      ? t.disabledMessage
      : statusMessageKey === "db_unavailable"
        ? t.dbUnavailableMessage
        : statusMessageKey === "fallback_unavailable"
          ? t.fallbackUnavailableMessage
          : statusMessageKey === "connect_error"
            ? statusMessageOverride || t.connectErrorMessage
            : "";

  const style: React.CSSProperties = pos
    ? { position: "fixed", left: pos.x, top: pos.y, zIndex: 50 }
    : { position: "fixed", right: DEFAULT_MARGIN, bottom: DEFAULT_MARGIN, zIndex: 50 };

  if (!isOpen || isMinimized) {
    return (
      <div style={style} className="touch-none">
        {showWelcome && (
          <div
            role="status"
            data-testid="chatbot-welcome-popup"
            className="absolute bottom-16 right-0 w-72 max-w-[calc(100vw-24px)] rounded-2xl border border-outline-variant bg-surface p-3.5 text-xs text-on-surface shadow-xl space-y-2"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="font-semibold text-primary">{t.title}</p>
              <button
                type="button"
                aria-label={t.dismissWelcome}
                title={t.dismissWelcome}
                onClick={dismissWelcomePopup}
                className="rounded-full p-0.5 text-on-surface-variant hover:bg-surface-container-low focus-visible:outline-2 focus-visible:outline-primary"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <p className="leading-relaxed text-on-surface">{t.welcome}</p>
            <button
              type="button"
              onClick={handleOpen}
              className="rounded-full bg-primary px-3 py-1.5 text-[11px] font-semibold text-on-primary hover:bg-secondary focus-visible:outline-2 focus-visible:outline-tertiary"
            >
              {t.openAssistant}
            </button>
          </div>
        )}
        <button
          ref={launcherRef}
          type="button"
          aria-label={t.openAria}
          title={t.title}
          onPointerDown={(e) => onPointerDown(e, true)}
          onPointerMove={onPointerMove}
          onPointerUp={(e) => endDrag(e, true)}
          onPointerCancel={onPointerCancel}
          onKeyDown={onKeyMove}
          className="h-14 w-14 rounded-full bg-primary text-on-primary border-2 border-tertiary shadow-lg flex items-center justify-center hover:bg-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-tertiary cursor-grab active:cursor-grabbing motion-reduce:transition-none"
        >
          <MessageSquare className="h-6 w-6" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <section
      ref={panelRef}
      role="dialog"
      aria-label={t.title}
      style={{
        ...style,
        width: "min(400px, calc(100vw - 16px))",
        maxHeight: "min(540px, calc(100dvh - 32px))",
      }}
      className="flex flex-col rounded-2xl border border-outline-variant bg-surface text-on-surface shadow-2xl overflow-hidden overflow-x-hidden"
    >
      <header
        data-testid="chatbot-header"
        onPointerDown={(e) => onPointerDown(e, false)}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => endDrag(e, false)}
        onPointerCancel={onPointerCancel}
        onKeyDown={onKeyMove}
        tabIndex={0}
        aria-label={t.dragHeaderAria}
        className="flex items-center justify-between gap-2 bg-primary text-on-primary px-3 py-2.5 border-b-2 border-tertiary cursor-grab active:cursor-grabbing touch-none select-none focus-visible:outline-2 focus-visible:outline-tertiary"
      >
        <div className="flex-1 min-w-0 pr-1">
          <div
            data-testid="chatbot-title"
            role="heading"
            aria-level={2}
            style={{ fontSize: "14px", lineHeight: "1.25" }}
            className="font-display font-semibold whitespace-nowrap text-on-primary"
          >
            {t.title}
          </div>
          <p
            style={{ fontSize: "11px", lineHeight: "1.25" }}
            className="text-on-primary/80 truncate"
          >
            {t.subtitle}
          </p>
        </div>
        <div
          data-no-drag="true"
          onPointerDown={(e) => e.stopPropagation()}
          className="flex items-center gap-0.5 shrink-0"
        >
          <button
            type="button"
            aria-label={t.newConversation}
            title={t.newConversation}
            onClick={handleNewConversation}
            className="p-1 rounded-full hover:bg-secondary focus-visible:outline-2 focus-visible:outline-tertiary"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          {isLoggedIn && (
            <button
              type="button"
              aria-label={t.history}
              title={t.history}
              onClick={() => void handleToggleHistory()}
              className="p-1 rounded-full hover:bg-secondary focus-visible:outline-2 focus-visible:outline-tertiary"
            >
              <History className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            aria-label={t.resetPosition}
            title={t.resetPosition}
            onClick={resetPosition}
            className="p-1 rounded-full hover:bg-secondary focus-visible:outline-2 focus-visible:outline-tertiary"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={t.minimize}
            title={t.minimize}
            onClick={handleMinimize}
            className="p-1 rounded-full hover:bg-secondary focus-visible:outline-2 focus-visible:outline-tertiary"
          >
            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            aria-label={t.close}
            title={t.close}
            onClick={handleClose}
            className="p-1 rounded-full hover:bg-secondary focus-visible:outline-2 focus-visible:outline-tertiary"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>

      <div className="flex items-center justify-between gap-2 px-3 py-1.5 border-b border-outline-variant/60 bg-surface-container-lowest text-[11px]">
        <span data-testid="chatbot-mode-label" className="text-on-surface-variant truncate">
          {isLoggedIn ? t.customerSession : t.guestMode}
        </span>
        <label className="flex items-center gap-1.5 shrink-0">
          <span className="sr-only">{t.displayLanguageAria}</span>
          <select
            aria-label={t.displayLanguageAria}
            value={language}
            onChange={(e) => setLanguage(e.target.value as ChatbotLanguage)}
            className="rounded border border-outline-variant bg-surface px-1.5 py-0.5 text-[11px] focus-visible:outline-2 focus-visible:outline-primary"
          >
            {(Object.keys(LANGUAGE_LABELS) as ChatbotLanguage[]).map((code) => (
              <option key={code} value={code}>
                {LANGUAGE_LABELS[code]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 space-y-3 text-sm" aria-live="polite">
        {status === "checking" && (
          <p className="text-xs text-on-surface-variant">{t.checkingAvailability}</p>
        )}
        {(status === "disabled" || status === "error") && (
          <div className="rounded-xl border border-outline-variant bg-surface-container-low p-3 space-y-2">
            <p className="text-xs text-on-surface">{resolvedStatusMessage}</p>
            {status === "error" && (
              <button
                type="button"
                onClick={() => void checkHealth()}
                className="text-xs font-semibold text-primary underline"
              >
                {t.retryConnection}
              </button>
            )}
          </div>
        )}

        {showHistory && (
          <div
            data-testid="chatbot-history-panel"
            className="rounded-xl border border-outline-variant bg-surface-container-low p-2.5 space-y-2 text-xs"
          >
            <div className="flex items-center justify-between">
              <p className="font-semibold">{t.previousConversations}</p>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="text-[11px] text-primary underline"
              >
                {t.closeHistory}
              </button>
            </div>
            {loadingHistory && <p className="text-on-surface-variant">{t.loading}</p>}
            {!loadingHistory && sessions.length === 0 && (
              <p className="text-on-surface-variant">{t.noSavedConversations}</p>
            )}
            <ul className="space-y-1">
              {sessions.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    onClick={() => void handleOpenSession(s.id)}
                    className="w-full text-left rounded-lg border border-outline-variant/60 bg-surface px-2.5 py-1.5 hover:bg-surface-container-lowest truncate"
                  >
                    {s.title || t.defaultConversationTitle}{" "}
                    {formatDate(s.updatedAt) ? `· ${formatDate(s.updatedAt)}` : ""}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {!showHistory && messages.length === 0 && (
          <div className="space-y-2.5">
            <p data-testid="chatbot-welcome-text" className="text-xs text-on-surface-variant leading-relaxed">
              {t.welcome}
            </p>
            <div className="flex flex-wrap gap-1.5" aria-label={t.quickActionsAria}>
              {QUICK_ACTION_DEFS.map((action) => (
                <button
                  key={action.id}
                  type="button"
                  disabled={status !== "ready" || sending}
                  onClick={() => void submitPrompt(action.prompt)}
                  className="rounded-full border border-outline-variant bg-surface-container-lowest px-2.5 py-1 text-[11px] font-medium text-on-surface hover:border-primary hover:text-primary disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-primary"
                >
                  {t.quickActions[action.id]}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((msg) => {
          const timeLabel = formatTime(msg.createdAt);
          const fb = feedbackState[msg.id];
          const canSendFeedback =
            msg.sender === "assistant" &&
            msg.persisted === true &&
            isValidUuid(sessionId) &&
            isValidUuid(msg.id);

          return (
            <div
              key={msg.id}
              className={
                msg.sender === "user"
                  ? "ml-auto max-w-[85%] rounded-2xl bg-primary text-on-primary px-3 py-2 break-words space-y-1"
                  : `mr-auto max-w-[95%] rounded-2xl border border-outline-variant bg-surface-container-lowest px-3 py-2 break-words space-y-2${
                      msg.payload?.productCards && msg.payload.productCards.length > 0 ? " w-full" : ""
                    }`
              }
            >
              <p className="whitespace-pre-wrap text-[13px] leading-relaxed">{msg.text}</p>

              {msg.payload?.detectedLanguage && msg.payload.detectedLanguage !== "en" && (
                <p className="text-[10px] text-on-surface-variant">
                  {LANGUAGE_LABELS[msg.payload.detectedLanguage]}
                  {msg.payload.languageHint && msg.payload.languageHint !== msg.payload.detectedLanguage
                    ? " · mixed"
                    : ""}
                </p>
              )}

              {msg.payload?.partialFailure && (
                <div
                  role="status"
                  className="rounded-lg border border-outline-variant bg-warning-container px-2 py-1 text-[11px]"
                >
                  {t.partialFailureNotice}
                </div>
              )}

              {msg.payload?.truncatedIntents && (
                <p className="text-[11px] text-on-surface-variant">{t.truncatedIntentsNotice}</p>
              )}

              {msg.payload?.intentResults && msg.payload.intentResults.length > 1 && (
                <div
                  data-testid="chatbot-multi-intent"
                  className="space-y-1.5 pt-1 border-t border-outline-variant/60"
                >
                  {msg.payload.intentResults.map((item, idx) => (
                    <div
                      key={`${msg.id}-intent-${idx}`}
                      className="rounded-lg border border-outline-variant/70 bg-surface-container-low p-2 text-[11px] space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-primary">
                          {item.intent.replace(/_/g, " ")}
                        </span>
                        {item.requiresAuth && (
                          <span className="rounded bg-warning-container px-1.5 py-0.5 text-[10px]">
                            {t.signInRequired}
                          </span>
                        )}
                      </div>
                      <p className="text-on-surface whitespace-pre-wrap break-words">{item.reply}</p>
                    </div>
                  ))}
                </div>
              )}

              {msg.payload?.productCards && msg.payload.productCards.length > 0 && (
                <div className="space-y-2.5 w-full">
                  {msg.payload.productCards.map((card) => (
                    <ProductCard key={card.productId} card={card} t={t} />
                  ))}
                </div>
              )}

              {msg.payload?.orderSummaries && msg.payload.orderSummaries.length > 0 && (
                <div className="space-y-2">
                  {msg.payload.orderSummaries.map((order) => (
                    <OrderTimeline key={order.orderNumber} order={order} t={t} />
                  ))}
                </div>
              )}

              {msg.payload?.cartSummary && (
                <div
                  data-testid="chatbot-cart-summary"
                  className="rounded-xl border border-outline-variant bg-surface-container-low p-2.5 text-xs space-y-1.5"
                >
                  <p className="font-semibold">
                    {t.savedCartLabel} ({msg.payload.cartSummary.itemCount})
                  </p>
                  <ul className="space-y-1">
                    {msg.payload.cartSummary.items.map((item) => (
                      <li key={`${item.productId}-${item.variantLabel ?? "base"}`} className="text-[11px]">
                        <span className="font-medium break-words">{item.name}</span>
                        {item.variantLabel ? ` (${item.variantLabel})` : ""} × {item.qty}
                        {item.unitPriceInr !== null ? ` — INR ${item.unitPriceInr}` : ""}
                        {item.pagePath && isSafeChatbotNavPath(item.pagePath) && (
                          <>
                            {" "}
                            <Link href={item.pagePath} className="text-primary underline">
                              {t.viewLink}
                            </Link>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                  <p className="text-[11px] text-on-surface-variant">
                    {msg.payload.cartSummary.catalogueSubtotalInr !== null
                      ? `INR ${msg.payload.cartSummary.catalogueSubtotalInr}. `
                      : ""}
                    {t.finalCheckoutNote}
                  </p>
                </div>
              )}

              {msg.payload?.wishlistItems && msg.payload.wishlistItems.length > 0 && (
                <div
                  data-testid="chatbot-wishlist-summary"
                  className="rounded-xl border border-outline-variant bg-surface-container-low p-2.5 text-xs space-y-1"
                >
                  <p className="font-semibold">{t.savedWishlistLabel}</p>
                  <ul className="space-y-1">
                    {msg.payload.wishlistItems.map((item) => (
                      <li key={item.productId} className="text-[11px] flex items-center justify-between gap-2">
                        <span className="break-words">
                          {item.name}
                          {item.priceInr !== null ? ` — INR ${item.priceInr}` : ""}
                        </span>
                        {isSafeChatbotNavPath(item.pagePath) && (
                          <Link href={item.pagePath} className="shrink-0 text-primary underline">
                            {t.viewLink}
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {msg.payload?.supportTicketPreview && (
                <div
                  data-testid="chatbot-support-preview"
                  className="rounded-xl border border-outline-variant bg-warning-container p-2.5 text-xs space-y-1.5"
                >
                  <p className="font-semibold">{t.supportPreviewTitle}</p>
                  <p className="break-words">{msg.payload.supportTicketPreview.subject}</p>
                  <p className="text-[11px] break-words">{msg.payload.supportTicketPreview.description}</p>
                  <button
                    type="button"
                    disabled={!msg.payload.supportTicketPreview.executionEnabled}
                    className="rounded bg-primary/40 px-2 py-1 text-[11px] text-on-primary cursor-not-allowed"
                  >
                    {t.supportDisabledButton}
                  </button>
                </div>
              )}

              {msg.payload?.actionPreview && (
                <div
                  data-testid="chatbot-action-preview"
                  className="rounded-xl border border-outline-variant bg-warning-container p-2.5 text-xs space-y-1.5"
                >
                  <p className="break-words">{msg.payload.actionPreview.summary}</p>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={!msg.payload.actionPreview.executionEnabled}
                      onClick={() => {
                        const preview = msg.payload?.actionPreview;
                        if (
                          !preview ||
                          !preview.executionEnabled ||
                          !sessionId ||
                          !preview.confirmationId ||
                          !preview.confirmedActionType ||
                          !preview.idempotencyKey
                        ) {
                          return;
                        }
                        void confirmChatbotAction({
                          confirmationId: preview.confirmationId,
                          sessionId,
                          actionType: preview.confirmedActionType,
                          payload: preview.payload ?? {},
                          idempotencyKey: preview.idempotencyKey,
                        });
                      }}
                      title={
                        msg.payload.actionPreview.executionEnabled
                          ? "Confirm action"
                          : "Direct cart and wishlist execution is disabled pending concurrency-safe DB RPCs."
                      }
                      className="rounded bg-primary/40 px-2 py-1 text-[11px] text-on-primary cursor-not-allowed"
                    >
                      {t.actionDisabledButton}
                    </button>
                    {msg.payload.actionPreview.confirmationId && (
                      <button
                        type="button"
                        onClick={() => {
                          const confirmationId = msg.payload?.actionPreview?.confirmationId;
                          if (!confirmationId || !sessionId) return;
                          void cancelChatbotAction({ confirmationId, sessionId });
                        }}
                        className="rounded border border-outline-variant px-2 py-1 text-[11px] text-on-surface"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              )}

              {msg.payload?.navigationActions &&
                msg.payload.navigationActions.filter((nav) => isSafeChatbotNavPath(nav.path)).length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-0.5">
                    {msg.payload.navigationActions
                      .filter((nav) => isSafeChatbotNavPath(nav.path))
                      .map((nav) => (
                        <Link
                          key={nav.path}
                          href={nav.path}
                          className="text-xs font-semibold text-primary underline"
                        >
                          {nav.label}
                        </Link>
                      ))}
                  </div>
                )}

              <div className="flex items-center justify-between gap-2 pt-0.5">
                {timeLabel && (
                  <span
                    className={`text-[10px] ${
                      msg.sender === "user" ? "text-on-primary/75" : "text-on-surface-variant"
                    }`}
                  >
                    {timeLabel}
                  </span>
                )}
                {canSendFeedback && (
                  <div className="flex items-center gap-1 ml-auto" aria-label={t.feedbackGroupAria}>
                    <button
                      type="button"
                      aria-label={t.helpfulLabel}
                      title={t.helpfulLabel}
                      disabled={fb === "sending" || fb === 1 || fb === -1}
                      onClick={() => void handleFeedback(msg.id, 1)}
                      className={`p-1 rounded hover:bg-surface-container-low disabled:opacity-50 ${
                        fb === 1 ? "text-primary" : "text-on-surface-variant"
                      }`}
                    >
                      <ThumbsUp className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-label={t.unhelpfulLabel}
                      title={t.unhelpfulLabel}
                      disabled={fb === "sending" || fb === 1 || fb === -1}
                      onClick={() => void handleFeedback(msg.id, -1)}
                      className={`p-1 rounded hover:bg-surface-container-low disabled:opacity-50 ${
                        fb === -1 ? "text-error" : "text-on-surface-variant"
                      }`}
                    >
                      <ThumbsDown className="h-3 w-3" aria-hidden="true" />
                    </button>
                    {fb === "error" && (
                      <span className="text-[10px] text-error">{t.feedbackError}</span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}

        {sending && (
          <p className="text-xs text-on-surface-variant" aria-label={t.thinking}>
            {t.thinking}
          </p>
        )}
        {errorText && (
          <div
            role="alert"
            className="rounded-lg border border-error bg-error-container px-3 py-2 text-xs text-on-error-container space-y-1"
          >
            <p>{errorText}</p>
            {retryAfterSeconds !== null && (
              <p className="text-[11px]">
                {t.retryAfterPrefix} {retryAfterSeconds}
                {t.retryAfterSuffix}
              </p>
            )}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <form
        onSubmit={(e) => void handleSend(e)}
        className="flex items-center gap-2 border-t border-outline-variant p-2 bg-surface-container-lowest"
      >
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={1000}
          disabled={status !== "ready" || sending}
          placeholder={status === "ready" ? t.messagePlaceholderReady : t.messagePlaceholderDisabled}
          aria-label={t.messageInputAria}
          className="flex-1 min-w-0 rounded-full border border-outline-variant bg-surface px-3 py-2 text-xs focus-visible:outline-2 focus-visible:outline-primary disabled:opacity-60"
        />
        <button
          type="submit"
          disabled={status !== "ready" || sending || !draft.trim()}
          aria-label={t.sendMessageAria}
          title={t.sendMessageAria}
          className="h-9 w-9 shrink-0 rounded-full bg-primary text-on-primary flex items-center justify-center hover:bg-secondary disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-tertiary"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      </form>
    </section>
  );
}

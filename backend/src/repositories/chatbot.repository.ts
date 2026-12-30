import type {
  ChatbotFaqRecord,
  ChatbotFeedbackRating,
  ChatbotFeedbackRecord,
  ChatbotIntent,
  ChatbotMessageRecord,
  ChatbotPagination,
  ChatbotReplySource,
  ChatbotSender,
  ChatbotSessionOwner,
  ChatbotSessionRecord,
} from '../types/chatbot.types';

/**
 * Persistence contract for the Customer Portal hybrid chatbot backed by Supabase.
 *
 * Task 03 boundary:
 * - Defines repository interfaces ONLY.
 * - Do NOT implement live database queries until the Pavan Supabase schema/RLS contract is verified.
 * - Do NOT substitute local files, local databases, or persistent in-memory maps.
 */
export interface CreateChatbotSessionInput {
  owner: ChatbotSessionOwner;
  title?: string;
}

export interface SaveChatbotMessageInput {
  sessionId: string;
  sender: ChatbotSender;
  content: string;
  source: ChatbotReplySource;
  intent: ChatbotIntent | null;
  metadata?: Record<string, unknown>;
}

export interface RecordChatbotFeedbackInput {
  sessionId: string;
  messageId: string;
  customerId: string | null;
  owner?: ChatbotSessionOwner;
  rating: ChatbotFeedbackRating;
  comment?: string;
}

export interface ReserveChatbotTurnInput {
  sessionId: string;
  owner: ChatbotSessionOwner;
  idempotencyKey: string;
  requestHash: string;
}

export interface ReserveChatbotTurnResult {
  status: 'reserved' | 'in_progress' | 'completed';
  reservationToken?: string;
  reclaimed?: boolean;
  userMessageId?: string;
  assistantMessageId?: string;
  assistantContent?: string;
  responsePayload?: Record<string, unknown> | null;
}

export interface ReleaseChatbotTurnInput {
  sessionId: string;
  owner: ChatbotSessionOwner;
  idempotencyKey: string;
  reservationToken: string;
}

export interface SaveChatbotTurnInput {
  sessionId: string;
  owner: ChatbotSessionOwner;
  idempotencyKey: string;
  requestHash?: string;
  reservationToken?: string;
  userContent: string;
  assistantContent: string;
  source: ChatbotReplySource;
  intent: ChatbotIntent | null;
  userMetadata?: Record<string, unknown>;
  assistantMetadata?: Record<string, unknown>;
  responsePayload?: Record<string, unknown> | null;
}

export interface SaveChatbotTurnResult {
  userMessageId: string;
  assistantMessageId: string;
  assistantContent?: string;
  duplicate: boolean;
}

export interface ListChatbotFaqsInput {
  category?: string;
  pagination: ChatbotPagination;
}

export interface SaveAssistantMessageInput {
  sessionId: string;
  owner: ChatbotSessionOwner;
  content: string;
  source: ChatbotReplySource;
  intent: ChatbotIntent | null;
  metadata?: Record<string, unknown>;
}

/**
 * Dedicated backend-only persistence interface for assistant messages.
 * Keeps customer-facing ChatbotRepository locked with allowPrivilegedWrites=false
 * so customers can never forge assistant or system messages.
 */
export interface AssistantMessageWriter {
  saveAssistantMessage(input: SaveAssistantMessageInput): Promise<ChatbotMessageRecord>;
}

export interface ChatbotRepository {
  createSession(input: CreateChatbotSessionInput): Promise<ChatbotSessionRecord>;
  listSessions(
    owner: ChatbotSessionOwner,
    pagination: ChatbotPagination,
  ): Promise<ChatbotSessionRecord[]>;
  verifySessionOwnership(
    sessionId: string,
    owner: ChatbotSessionOwner,
  ): Promise<ChatbotSessionRecord | null>;
  getConversationHistory(
    sessionId: string,
    pagination: ChatbotPagination,
  ): Promise<ChatbotMessageRecord[]>;
  saveMessage(input: SaveChatbotMessageInput): Promise<ChatbotMessageRecord>;
  reserveTurn?(input: ReserveChatbotTurnInput): Promise<ReserveChatbotTurnResult>;
  releaseTurn?(input: ReleaseChatbotTurnInput): Promise<boolean>;
  saveTurn?(input: SaveChatbotTurnInput): Promise<SaveChatbotTurnResult>;
  listActiveFaqs(input: ListChatbotFaqsInput): Promise<ChatbotFaqRecord[]>;
  recordFeedback(input: RecordChatbotFeedbackInput): Promise<ChatbotFeedbackRecord>;
}

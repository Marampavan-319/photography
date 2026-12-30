import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  ChatbotFaqRecord,
  ChatbotFeedbackRecord,
  ChatbotMessageRecord,
  ChatbotPagination,
  ChatbotSessionOwner,
  ChatbotSessionRecord,
} from '../types/chatbot.types';
import { ConflictError, ForbiddenError, ServiceUnavailableError } from '../utils/AppError';
import { redactSensitiveData } from '../services/chatbot/privacy.util';
import type {
  AssistantMessageWriter,
  ChatbotRepository,
  CreateChatbotSessionInput,
  ListChatbotFaqsInput,
  RecordChatbotFeedbackInput,
  ReleaseChatbotTurnInput,
  ReserveChatbotTurnInput,
  ReserveChatbotTurnResult,
  SaveAssistantMessageInput,
  SaveChatbotMessageInput,
  SaveChatbotTurnInput,
  SaveChatbotTurnResult,
} from './chatbot.repository';

/**
 * Contract-gated Supabase repository for the Customer Portal hybrid chatbot.
 *
 * Proposed Pavan tables (NOT yet deployed/verified on tlojhceaanyuqezczjmu):
 * - public.photo_chat_sessions
 * - public.photo_chat_messages
 * - public.photo_chat_faqs
 * - public.photo_chat_feedback
 *
 * Defaults to `contractVerified: false` so live queries stay disabled until
 * database-team approval and live contract verification are complete.
 * No local JSON files, local databases, or persistent in-memory maps are used.
 */

export interface SupabaseChatbotRepositoryOptions {
  client: SupabaseClient | null;
  contractVerified?: boolean;
  allowPrivilegedWrites?: boolean;
}

const CHATBOT_TABLES = {
  sessions: 'photo_chat_sessions',
  messages: 'photo_chat_messages',
  faqs: 'photo_chat_faqs',
  feedback: 'photo_chat_feedback',
} as const;

function hasSingleOwner(owner: ChatbotSessionOwner): boolean {
  const hasCustomer = typeof owner.customerId === 'string' && owner.customerId.length > 0;
  const hasGuest = typeof owner.guestTokenHash === 'string' && /^[0-9a-f]{64}$/i.test(owner.guestTokenHash);
  return hasCustomer !== hasGuest;
}

function mapSessionRow(row: Record<string, unknown>): ChatbotSessionRecord | null {
  if (typeof row.id !== 'string' || typeof row.status !== 'string') {
    return null;
  }
  if (row.status !== 'active' && row.status !== 'closed') {
    return null;
  }
  return {
    id: row.id,
    customerId: typeof row.customer_id === 'string' ? row.customer_id : null,
    title: typeof row.title === 'string' ? row.title : null,
    status: row.status,
    createdAt: typeof row.created_at === 'string' ? row.created_at : '',
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : '',
  };
}

function mapMessageRow(row: Record<string, unknown>): ChatbotMessageRecord | null {
  if (
    typeof row.id !== 'string' ||
    typeof row.session_id !== 'string' ||
    typeof row.sender !== 'string' ||
    typeof row.content !== 'string' ||
    typeof row.source !== 'string'
  ) {
    return null;
  }
  return {
    id: row.id,
    sessionId: row.session_id,
    sender: row.sender as ChatbotMessageRecord['sender'],
    content: row.content,
    source: row.source as ChatbotMessageRecord['source'],
    intent: typeof row.intent === 'string' ? (row.intent as ChatbotMessageRecord['intent']) : null,
    metadata:
      row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
        ? (row.metadata as Record<string, unknown>)
        : {},
    createdAt: typeof row.created_at === 'string' ? row.created_at : '',
  };
}

function mapFaqRow(row: Record<string, unknown>): ChatbotFaqRecord | null {
  if (
    typeof row.id !== 'string' ||
    typeof row.category !== 'string' ||
    typeof row.question !== 'string' ||
    typeof row.answer !== 'string'
  ) {
    return null;
  }
  if (row.active !== true || row.approved !== true) {
    return null;
  }
  return {
    id: row.id,
    category: row.category,
    question: row.question,
    answer: row.answer,
    keywords: Array.isArray(row.keywords)
      ? row.keywords.filter((k): k is string => typeof k === 'string')
      : [],
    priority: typeof row.priority === 'number' && Number.isFinite(row.priority) ? row.priority : 100,
    active: true,
    approved: true,
    createdAt: typeof row.created_at === 'string' ? row.created_at : '',
    updatedAt: typeof row.updated_at === 'string' ? row.updated_at : '',
  };
}

export class SupabaseChatbotRepository implements ChatbotRepository {
  private readonly client: SupabaseClient | null;
  private readonly contractVerified: boolean;
  private readonly allowPrivilegedWrites: boolean;

  constructor(options: SupabaseChatbotRepositoryOptions) {
    this.client = options.client;
    this.contractVerified = options.contractVerified ?? false;
    this.allowPrivilegedWrites = options.allowPrivilegedWrites ?? false;
  }

  private requireReadyClient(): SupabaseClient {
    if (!this.contractVerified) {
      throw new ServiceUnavailableError(
        'Chatbot database contracts are not verified on the target Pavan database.',
      );
    }
    if (!this.client) {
      throw new ServiceUnavailableError('Chatbot database client is not configured.');
    }
    return this.client;
  }

  public async createSession(input: CreateChatbotSessionInput): Promise<ChatbotSessionRecord> {
    const client = this.requireReadyClient();
    if (!hasSingleOwner(input.owner)) {
      throw new ForbiddenError('Session must belong strictly to one customer or one hashed guest token.');
    }

    const { data, error } = await client
      .from(CHATBOT_TABLES.sessions)
      .insert({
        customer_id: input.owner.customerId,
        guest_token_hash: input.owner.guestTokenHash,
        title: input.title ?? null,
        status: 'active',
      })
      .select('id, customer_id, title, status, created_at, updated_at')
      .single();

    if (error || !data) {
      throw new ServiceUnavailableError('Chatbot session could not be created.');
    }

    const mapped = mapSessionRow(data as Record<string, unknown>);
    if (!mapped) {
      throw new ServiceUnavailableError('Chatbot session response was invalid.');
    }
    return mapped;
  }

  public async listSessions(
    owner: ChatbotSessionOwner,
    pagination: ChatbotPagination,
  ): Promise<ChatbotSessionRecord[]> {
    const client = this.requireReadyClient();
    if (!hasSingleOwner(owner)) {
      throw new ForbiddenError('Valid single session owner is required.');
    }

    const from = Math.max(0, pagination.offset);
    const to = from + Math.max(1, Math.min(pagination.limit, 50)) - 1;

    let query = client
      .from(CHATBOT_TABLES.sessions)
      .select('id, customer_id, title, status, created_at, updated_at');

    query = owner.customerId
      ? query.eq('customer_id', owner.customerId)
      : query.eq('guest_token_hash', owner.guestTokenHash!);

    const { data, error } = await query.order('updated_at', { ascending: false }).range(from, to);
    if (error || !Array.isArray(data)) {
      throw new ServiceUnavailableError('Chatbot sessions could not be loaded.');
    }

    return data
      .map((row) => mapSessionRow(row as Record<string, unknown>))
      .filter((row): row is ChatbotSessionRecord => row !== null);
  }

  public async verifySessionOwnership(
    sessionId: string,
    owner: ChatbotSessionOwner,
  ): Promise<ChatbotSessionRecord | null> {
    const client = this.requireReadyClient();
    if (!hasSingleOwner(owner)) {
      return null;
    }

    let query = client
      .from(CHATBOT_TABLES.sessions)
      .select('id, customer_id, title, status, created_at, updated_at')
      .eq('id', sessionId);

    query = owner.customerId
      ? query.eq('customer_id', owner.customerId)
      : query.eq('guest_token_hash', owner.guestTokenHash!);

    const { data, error } = await query.maybeSingle();
    if (error) {
      throw new ServiceUnavailableError('Chatbot session ownership check failed.');
    }
    if (!data) {
      return null;
    }
    return mapSessionRow(data as Record<string, unknown>);
  }

  public async getConversationHistory(
    sessionId: string,
    pagination: ChatbotPagination,
  ): Promise<ChatbotMessageRecord[]> {
    const client = this.requireReadyClient();
    const from = Math.max(0, pagination.offset);
    const to = from + Math.max(1, Math.min(pagination.limit, 50)) - 1;

    const { data, error } = await client
      .from(CHATBOT_TABLES.messages)
      .select('id, session_id, sender, content, source, intent, metadata, created_at')
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true })
      .range(from, to);

    if (error || !Array.isArray(data)) {
      throw new ServiceUnavailableError('Chatbot conversation history could not be loaded.');
    }

    return data
      .map((row) => mapMessageRow(row as Record<string, unknown>))
      .filter((row): row is ChatbotMessageRecord => row !== null);
  }

  public async saveMessage(input: SaveChatbotMessageInput): Promise<ChatbotMessageRecord> {
    const client = this.requireReadyClient();

    // Prevent customer-context calls from forging assistant or system messages.
    if (input.sender !== 'user' && !this.allowPrivilegedWrites) {
      throw new ForbiddenError('Only backend-authorized writers may store assistant or system messages.');
    }

    // Apply data minimization / redaction before retaining any user message in Supabase.
    const sanitized =
      input.sender === 'user' ? redactSensitiveData(input.content) : { sanitizedText: input.content, redactedCategories: [] };

    const metadata = {
      ...(input.metadata ?? {}),
      ...(sanitized.redactedCategories.length > 0
        ? { redactedCategories: sanitized.redactedCategories }
        : {}),
    };

    const { data, error } = await client
      .from(CHATBOT_TABLES.messages)
      .insert({
        session_id: input.sessionId,
        sender: input.sender,
        content: sanitized.sanitizedText,
        source: input.source,
        intent: input.intent,
        metadata,
      })
      .select('id, session_id, sender, content, source, intent, metadata, created_at')
      .single();

    if (error || !data) {
      throw new ServiceUnavailableError('Chatbot message could not be saved.');
    }

    await client
      .from(CHATBOT_TABLES.sessions)
      .update({ updated_at: new Date().toISOString() })
      .eq('id', input.sessionId);

    const mapped = mapMessageRow(data as Record<string, unknown>);
    if (!mapped) {
      throw new ServiceUnavailableError('Chatbot message response was invalid.');
    }
    return mapped;
  }

  public async listActiveFaqs(input: ListChatbotFaqsInput): Promise<ChatbotFaqRecord[]> {
    const client = this.requireReadyClient();
    const from = Math.max(0, input.pagination.offset);
    const to = from + Math.max(1, Math.min(input.pagination.limit, 50)) - 1;

    let query = client
      .from(CHATBOT_TABLES.faqs)
      .select(
        'id, category, question, answer, keywords, priority, active, approved, created_at, updated_at',
      )
      .eq('active', true)
      .eq('approved', true);

    if (input.category) {
      query = query.eq('category', input.category);
    }

    const { data, error } = await query
      .order('priority', { ascending: false })
      .range(from, to);

    if (error || !Array.isArray(data)) {
      throw new ServiceUnavailableError('Chatbot FAQs could not be loaded.');
    }

    return data
      .map((row) => mapFaqRow(row as Record<string, unknown>))
      .filter((row): row is ChatbotFaqRecord => row !== null);
  }

  public async recordFeedback(input: RecordChatbotFeedbackInput): Promise<ChatbotFeedbackRecord> {
    const client = this.requireReadyClient();

    if (input.owner) {
      if (!hasSingleOwner(input.owner)) {
        throw new ForbiddenError('Valid single session owner is required for feedback.');
      }
      const { data: rpcData, error: rpcError } = await client.rpc(
        'photo_chat_record_feedback_v1',
        {
          p_session_id: input.sessionId,
          p_customer_id: input.owner.customerId,
          p_guest_token_hash: input.owner.guestTokenHash,
          p_message_id: input.messageId,
          p_rating: input.rating,
          p_comment: input.comment ?? null,
        },
      );
      if (rpcError || !rpcData || typeof rpcData !== 'object') {
        const pgCode = (rpcError as { code?: unknown } | null)?.code;
        if (pgCode === '23505') {
          throw new ConflictError('Feedback has already been submitted for this message.');
        }
        if (pgCode === '23503') {
          throw new ForbiddenError(
            'Feedback can only be recorded for assistant messages in the same session.',
          );
        }
        if (pgCode === '42501') {
          throw new ForbiddenError('Feedback access denied or owner mismatch.');
        }
        throw new ServiceUnavailableError('Chatbot feedback could not be recorded.');
      }
      const r = rpcData as Record<string, unknown>;
      return {
        id: String(r.id),
        messageId: String(r.message_id),
        sessionId: String(r.session_id),
        customerId: typeof r.customer_id === 'string' ? r.customer_id : null,
        rating: r.rating === 1 ? 1 : -1,
        comment: typeof r.comment === 'string' ? r.comment : null,
        createdAt: typeof r.created_at === 'string' ? r.created_at : '',
      };
    }

    // Verify message belongs to the specified session before recording feedback.
    const { data: msg, error: msgError } = await client
      .from(CHATBOT_TABLES.messages)
      .select('id, session_id')
      .eq('id', input.messageId)
      .eq('session_id', input.sessionId)
      .maybeSingle();

    if (msgError) {
      throw new ServiceUnavailableError('Chatbot feedback validation failed.');
    }
    if (!msg) {
      throw new ForbiddenError('Feedback message does not belong to the specified session.');
    }

    const { data, error } = await client
      .from(CHATBOT_TABLES.feedback)
      .insert({
        session_id: input.sessionId,
        message_id: input.messageId,
        customer_id: input.customerId,
        rating: input.rating,
        comment: input.comment ?? null,
      })
      .select('id, message_id, session_id, customer_id, rating, comment, created_at')
      .single();

    if (error || !data) {
      const pgCode = (error as { code?: unknown } | null)?.code;
      if (pgCode === '23505') {
        throw new ConflictError('Feedback has already been submitted for this message.');
      }
      if (pgCode === '23503') {
        throw new ForbiddenError(
          'Feedback can only be recorded for assistant messages in the same session.',
        );
      }
      if (pgCode === '42501') {
        throw new ForbiddenError('Feedback owner does not match the session owner.');
      }
      throw new ServiceUnavailableError('Chatbot feedback could not be recorded.');
    }

    const row = data as Record<string, unknown>;
    return {
      id: String(row.id),
      messageId: String(row.message_id),
      sessionId: String(row.session_id),
      customerId: typeof row.customer_id === 'string' ? row.customer_id : null,
      rating: row.rating === 1 ? 1 : -1,
      comment: typeof row.comment === 'string' ? row.comment : null,
      createdAt: typeof row.created_at === 'string' ? row.created_at : '',
    };
  }

  public async reserveTurn(input: ReserveChatbotTurnInput): Promise<ReserveChatbotTurnResult> {
    const client = this.requireReadyClient();
    if (!hasSingleOwner(input.owner)) {
      throw new ForbiddenError('Valid single session owner is required to reserve a turn.');
    }

    const { data, error } = await client.rpc('photo_chat_reserve_turn_v1', {
      p_session_id: input.sessionId,
      p_customer_id: input.owner.customerId,
      p_guest_token_hash: input.owner.guestTokenHash,
      p_idempotency_key: input.idempotencyKey,
      p_request_hash: input.requestHash,
    });

    if (error || !data || typeof data !== 'object') {
      const pgCode = (error as { code?: unknown } | null)?.code;
      if (pgCode === '23505') {
        throw new ConflictError('Idempotency key reused with different request content.');
      }
      if (pgCode === '42501' || pgCode === '23503') {
        throw new ForbiddenError('Chatbot session access denied or session is closed.');
      }
      throw new ServiceUnavailableError('Chatbot turn reservation could not be completed.');
    }

    const row = data as Record<string, unknown>;
    return {
      status:
        row.status === 'completed'
          ? 'completed'
          : row.status === 'in_progress'
            ? 'in_progress'
            : 'reserved',
      reservationToken:
        typeof row.reservation_token === 'string' ? row.reservation_token : undefined,
      reclaimed: row.reclaimed === true,
      userMessageId: typeof row.user_message_id === 'string' ? row.user_message_id : undefined,
      assistantMessageId:
        typeof row.assistant_message_id === 'string' ? row.assistant_message_id : undefined,
      assistantContent:
        typeof row.assistant_content === 'string' ? row.assistant_content : undefined,
      responsePayload:
        row.response_payload && typeof row.response_payload === 'object' && !Array.isArray(row.response_payload)
          ? (row.response_payload as Record<string, unknown>)
          : null,
    };
  }

  public async releaseTurn(input: ReleaseChatbotTurnInput): Promise<boolean> {
    const client = this.requireReadyClient();
    if (!hasSingleOwner(input.owner)) {
      return false;
    }
    const { data, error } = await client.rpc('photo_chat_release_turn_v1', {
      p_session_id: input.sessionId,
      p_customer_id: input.owner.customerId,
      p_guest_token_hash: input.owner.guestTokenHash,
      p_idempotency_key: input.idempotencyKey,
      p_reservation_token: input.reservationToken,
    });
    if (error) return false;
    return data === true;
  }

  public async saveTurn(input: SaveChatbotTurnInput): Promise<SaveChatbotTurnResult> {
    const client = this.requireReadyClient();
    if (!hasSingleOwner(input.owner)) {
      throw new ForbiddenError('Valid single session owner is required to persist a turn.');
    }

    const sanitizedUser = redactSensitiveData(input.userContent);
    const userMetadata = {
      ...(input.userMetadata ?? {}),
      ...(sanitizedUser.redactedCategories.length > 0
        ? { redactedCategories: sanitizedUser.redactedCategories }
        : {}),
    };

    const { data, error } = await client.rpc('photo_chat_save_turn_v1', {
      p_session_id: input.sessionId,
      p_customer_id: input.owner.customerId,
      p_guest_token_hash: input.owner.guestTokenHash,
      p_idempotency_key: input.idempotencyKey,
      p_request_hash: input.requestHash ?? '',
      p_reservation_token: input.reservationToken ?? null,
      p_user_content: sanitizedUser.sanitizedText,
      p_assistant_content: input.assistantContent,
      p_source: input.source,
      p_intent: input.intent,
      p_user_metadata: userMetadata,
      p_assistant_metadata: input.assistantMetadata ?? {},
      p_response_payload: input.responsePayload ?? null,
    });

    if (error || !data || typeof data !== 'object') {
      const pgCode = (error as { code?: unknown } | null)?.code;
      if (pgCode === '42501' || pgCode === '23503') {
        throw new ForbiddenError('Chatbot session access denied or session is closed.');
      }
      if (pgCode === '23505') {
        throw new ConflictError('Idempotency key reused with different request content.');
      }
      throw new ServiceUnavailableError('Chatbot conversation turn could not be persisted.');
    }

    const row = data as Record<string, unknown>;
    return {
      userMessageId: String(row.user_message_id),
      assistantMessageId: String(row.assistant_message_id),
      assistantContent:
        typeof row.assistant_content === 'string' ? row.assistant_content : undefined,
      duplicate: row.duplicate === true,
    };
  }

  public async closeSession(
    sessionId: string,
    owner: ChatbotSessionOwner,
  ): Promise<boolean> {
    const client = this.requireReadyClient();
    const owned = await this.verifySessionOwnership(sessionId, owner);
    if (!owned) {
      return false;
    }

    const { error } = await client
      .from(CHATBOT_TABLES.sessions)
      .update({ status: 'closed', updated_at: new Date().toISOString() })
      .eq('id', sessionId);

    return !error;
  }
}

export interface SupabaseAssistantMessageWriterOptions {
  client: SupabaseClient | null;
  contractVerified?: boolean;
}

/**
 * Dedicated backend-only assistant message writer.
 * - Fails closed when contractVerified is false or client is unavailable.
 * - Verifies single owner + session ownership before inserting.
 * - Always writes strictly with sender='assistant'.
 * - Never grants unrestricted privileged writes to customer-facing repository services.
 */
export class SupabaseAssistantMessageWriter implements AssistantMessageWriter {
  private readonly client: SupabaseClient | null;
  private readonly contractVerified: boolean;

  constructor(options: SupabaseAssistantMessageWriterOptions) {
    this.client = options.client;
    this.contractVerified = options.contractVerified ?? false;
  }

  public async saveAssistantMessage(
    input: SaveAssistantMessageInput,
  ): Promise<ChatbotMessageRecord> {
    if (!this.contractVerified) {
      throw new ServiceUnavailableError(
        'Assistant message persistence contract is not verified on the target Pavan database.',
      );
    }
    if (!this.client) {
      throw new ServiceUnavailableError('Assistant message writer client is not configured.');
    }
    if (!hasSingleOwner(input.owner)) {
      throw new ForbiddenError('Valid single session owner is required for assistant persistence.');
    }

    let ownerQuery = this.client
      .from(CHATBOT_TABLES.sessions)
      .select('id, status')
      .eq('id', input.sessionId);

    ownerQuery = input.owner.customerId
      ? ownerQuery.eq('customer_id', input.owner.customerId)
      : ownerQuery.eq('guest_token_hash', input.owner.guestTokenHash!);

    const { data: session, error: sessionError } = await ownerQuery.maybeSingle();
    if (sessionError) {
      throw new ServiceUnavailableError('Session ownership check failed before assistant persistence.');
    }
    if (!session || (session as { status?: unknown }).status === 'closed') {
      throw new ForbiddenError('Chatbot session access denied.');
    }

    const { data, error } = await this.client
      .from(CHATBOT_TABLES.messages)
      .insert({
        session_id: input.sessionId,
        sender: 'assistant',
        content: input.content,
        source: input.source,
        intent: input.intent,
        metadata: input.metadata ?? {},
      })
      .select('id, session_id, sender, content, source, intent, metadata, created_at')
      .single();

    if (error || !data) {
      throw new ServiceUnavailableError('Assistant message could not be persisted.');
    }

    await this.client
      .from(CHATBOT_TABLES.sessions)
      .update({ updated_at: new Date().toISOString() })
      .eq('id', input.sessionId);

    const mapped = mapMessageRow(data as Record<string, unknown>);
    if (!mapped) {
      throw new ServiceUnavailableError('Persisted assistant message response was invalid.');
    }
    return mapped;
  }
}

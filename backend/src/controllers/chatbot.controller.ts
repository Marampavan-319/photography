import { createHash, randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/http';
import type {
  AssistantMessageWriter,
  ChatbotRepository,
} from '../repositories/chatbot.repository';
import type { SupabaseClient } from '@supabase/supabase-js';
import type {
  CancelChatbotActionBody,
  ChatbotFaqsQuery,
  ChatbotFeedbackBody,
  ChatbotPaginationQuery,
  ChatbotSessionParams,
  ConfirmChatbotActionBody,
  CreateChatbotSessionBody,
  PrepareChatbotActionBody,
  SendChatbotMessageBody,
} from '../schemas/chatbot.schema';
import type {
  ActionConfirmationStore,
  ChatbotActionConfirmationService,
} from '../services/chatbot/action-confirmation.service';
import type { ChatbotActionExecutor } from '../services/chatbot/action-executor.service';
import type { ChatbotService } from '../services/chatbot/chatbot.service';
import { redactSensitiveData } from '../services/chatbot/privacy.util';
import {
  extractSalesRequirements,
  mergeFollowUpRequirements,
  type CustomerSalesRequirements,
} from '../services/chatbot/sales-requirements.util';
import type { ChatbotSessionOwner } from '../types/chatbot.types';
import {
  ConflictError,
  ForbiddenError,
  ServiceUnavailableError,
  UnauthorizedError,
  ValidationError,
} from '../utils/AppError';
import { sendSuccess } from '../utils/response';

export interface ChatbotActorContext {
  owner: ChatbotSessionOwner;
  isAuthenticated: boolean;
  portalRole: 'customer' | null;
}

export interface ChatbotController {
  getHealth: (req: Request, res: Response) => void;
  listFaqs: (req: Request, res: Response) => Promise<void>;
  createSession: (req: Request, res: Response) => Promise<void>;
  listSessions: (req: Request, res: Response) => Promise<void>;
  getMessages: (req: Request, res: Response) => Promise<void>;
  sendMessage: (req: Request, res: Response) => Promise<void>;
  submitFeedback: (req: Request, res: Response) => Promise<void>;
  prepareAction: (req: Request, res: Response) => Promise<void>;
  confirmAction: (req: Request, res: Response) => Promise<void>;
  cancelAction: (req: Request, res: Response) => Promise<void>;
}

export interface ChatbotControllerOptions {
  /**
   * Optional per-request service resolver used to bind authenticated customer
   * business adapters (orders, cart, wishlist, support, ambassador) to the
   * caller's JWT-scoped Supabase client (never service_role).
   */
  resolveService?: (res: Response) => ChatbotService;
  actionConfirmationService?: ChatbotActionConfirmationService;
  actionConfirmationStore?: ActionConfirmationStore;
  actionExecutor?: ChatbotActionExecutor;
}

function getActor(res: Response): ChatbotActorContext {
  return res.locals.chatbotActor as ChatbotActorContext;
}

/**
 * Controller for the Customer Portal hybrid chatbot API endpoints.
 * Derives identity strictly from verified authentication / hashed guest cookie context.
 */
export function createChatbotController(
  service: ChatbotService,
  repository: ChatbotRepository,
  assistantWriter?: AssistantMessageWriter,
  options: ChatbotControllerOptions = {},
): ChatbotController {
  return {
    getHealth(_req: Request, res: Response): void {
      sendSuccess(res, service.getStatus(), HTTP_STATUS.OK);
    },

    async listFaqs(_req: Request, res: Response): Promise<void> {
      const query = res.locals.validated?.query as ChatbotFaqsQuery;
      const faqs = await repository.listActiveFaqs({
        category: query.category,
        pagination: { limit: query.limit, offset: query.offset },
      });
      sendSuccess(res, { faqs }, HTTP_STATUS.OK);
    },

    async createSession(_req: Request, res: Response): Promise<void> {
      const actor = getActor(res);
      const body = res.locals.validated?.body as CreateChatbotSessionBody;
      const session = await repository.createSession({
        owner: actor.owner,
        title: body.title,
      });
      sendSuccess(res, { session }, HTTP_STATUS.CREATED);
    },

    async listSessions(_req: Request, res: Response): Promise<void> {
      const actor = getActor(res);
      if (!actor.isAuthenticated || !actor.owner.customerId) {
        throw new UnauthorizedError('Sign in required to list saved conversations.');
      }
      const query = res.locals.validated?.query as ChatbotPaginationQuery;
      const sessions = await repository.listSessions(actor.owner, {
        limit: query.limit,
        offset: query.offset,
      });
      sendSuccess(res, { sessions }, HTTP_STATUS.OK);
    },

    async getMessages(_req: Request, res: Response): Promise<void> {
      const actor = getActor(res);
      const params = res.locals.validated?.params as ChatbotSessionParams;
      const query = res.locals.validated?.query as ChatbotPaginationQuery;
      const session = await repository.verifySessionOwnership(params.sessionId, actor.owner);
      if (!session) {
        throw new ForbiddenError('Chatbot session access denied.');
      }
      const messages = await repository.getConversationHistory(params.sessionId, {
        limit: query.limit,
        offset: query.offset,
      });
      sendSuccess(res, { sessionId: params.sessionId, messages }, HTTP_STATUS.OK);
    },

    async sendMessage(req: Request, res: Response): Promise<void> {
      const actor = getActor(res);
      const body = res.locals.validated?.body as SendChatbotMessageBody;
      const session = await repository.verifySessionOwnership(body.sessionId, actor.owner);
      if (!session) {
        throw new ForbiddenError('Chatbot session access denied.');
      }
      if (session.status === 'closed') {
        throw new ForbiddenError('This chatbot session is closed.');
      }

      const rawIdempotency = req.get('idempotency-key')?.trim();
      const idempotencyKey =
        rawIdempotency && rawIdempotency.length >= 8 && rawIdempotency.length <= 128
          ? rawIdempotency
          : randomUUID();
      const requestHash = createHash('sha256')
        .update(JSON.stringify({ content: body.content, preferredLanguage: body.preferredLanguage ?? null }))
        .digest('hex');

      // Production must NEVER fall back to non-atomic persistence paths.
      if (process.env.NODE_ENV === 'production' && (!repository.reserveTurn || !repository.saveTurn)) {
        throw new ServiceUnavailableError('Atomic chatbot persistence RPCs are required in production.');
      }

      // Reserve idempotency slot BEFORE calling Groq or business services.
      let reservationToken: string | undefined;
      if (repository.reserveTurn) {
        const reservation = await repository.reserveTurn({
          sessionId: body.sessionId,
          owner: actor.owner,
          idempotencyKey,
          requestHash,
        });
        if (reservation.status === 'completed' && reservation.assistantMessageId) {
          const replayBody = reservation.responsePayload ?? {
            reply: reservation.assistantContent ?? '',
            source: 'database',
            intent: 'general_question',
            strategy: 'deterministic',
            requiresAuth: false,
            fallbackUsed: false,
            redactedCategories: [],
          };
          sendSuccess(
            res,
            {
              ...replayBody,
              messageId: reservation.assistantMessageId,
              duplicate: true,
            },
            HTTP_STATUS.OK,
          );
          return;
        }
        if (reservation.status === 'in_progress') {
          throw new ConflictError('A matching chatbot message is already being processed.');
        }
        reservationToken = reservation.reservationToken;
      }

      // Load bounded repository-backed conversation history and recover prior sales requirements.
      let sanitizedHistory: Array<{ role: 'user' | 'assistant'; content: string }> = [];
      let previousRequirements: CustomerSalesRequirements | undefined;
      try {
        const recent = await repository.getConversationHistory(body.sessionId, {
          limit: 6,
          offset: 0,
        });
        sanitizedHistory = recent
          .filter((m): m is typeof m & { sender: 'user' | 'assistant' } =>
            m.sender === 'user' || m.sender === 'assistant',
          )
          .slice(-6)
          .map((m) => ({
            role: m.sender,
            content: redactSensitiveData(m.content).sanitizedText.slice(0, 500),
          }));

        // Reconstruct budget/category context from recent user turns stored in Pavan.
        for (const turn of sanitizedHistory) {
          if (turn.role !== 'user') continue;
          const extractedTurn = extractSalesRequirements(turn.content);
          if (extractedTurn.hasBudgetConstraint || extractedTurn.category || extractedTurn.comboPreference || extractedTurn.requiredSize || extractedTurn.photoCount !== undefined) {
            previousRequirements = mergeFollowUpRequirements(previousRequirements, extractedTurn);
          }
        }
      } catch {
        sanitizedHistory = [];
        previousRequirements = undefined;
      }

      const activeService = options.resolveService ? options.resolveService(res) : service;

      // Run hybrid/LLM handling with NO database transaction or row lock held.
      let result: Awaited<ReturnType<ChatbotService['handleMessage']>>;
      try {
        result = await activeService.handleMessage(body.content, {
          sessionId: body.sessionId,
          owner: actor.owner,
          isAuthenticated: actor.isAuthenticated,
          portalRole: actor.portalRole ?? undefined,
          preferredLanguage: body.preferredLanguage,
          sanitizedHistory,
          previousRequirements,
        });
      } catch (err) {
        if (reservationToken && repository.releaseTurn) {
          await repository.releaseTurn({
            sessionId: body.sessionId,
            owner: actor.owner,
            idempotencyKey,
            reservationToken,
          });
        }
        throw err;
      }

      let assistantMessageId: string | undefined;
      if (repository.saveTurn) {
        const turn = await repository.saveTurn({
          sessionId: body.sessionId,
          owner: actor.owner,
          idempotencyKey,
          requestHash,
          reservationToken,
          userContent: body.content,
          assistantContent: result.reply,
          source: result.source,
          intent: result.intent,
          assistantMetadata: {
            strategy: result.strategy,
            fallbackUsed: result.fallbackUsed,
            detectedLanguage: result.detectedLanguage,
            requiresAuth: result.requiresAuth,
          },
          responsePayload: result as unknown as Record<string, unknown>,
        });
        assistantMessageId = turn.assistantMessageId;
      } else {
        await repository.saveMessage({
          sessionId: body.sessionId,
          sender: 'user',
          content: body.content,
          source: 'rule',
          intent: null,
        });

        const savedAssistant = assistantWriter
          ? await assistantWriter.saveAssistantMessage({
              sessionId: body.sessionId,
              owner: actor.owner,
              content: result.reply,
              source: result.source,
              intent: result.intent,
              metadata: {
                strategy: result.strategy,
                fallbackUsed: result.fallbackUsed,
                detectedLanguage: result.detectedLanguage,
                requiresAuth: result.requiresAuth,
              },
            })
          : await repository.saveMessage({
              sessionId: body.sessionId,
              sender: 'assistant',
              content: result.reply,
              source: result.source,
              intent: result.intent,
              metadata: {
                strategy: result.strategy,
                fallbackUsed: result.fallbackUsed,
                detectedLanguage: result.detectedLanguage,
                requiresAuth: result.requiresAuth,
              },
            });
        assistantMessageId = savedAssistant?.id;
      }

      sendSuccess(
        res,
        {
          ...result,
          ...(assistantMessageId ? { messageId: assistantMessageId } : {}),
        },
        HTTP_STATUS.OK,
      );
    },

    async submitFeedback(_req: Request, res: Response): Promise<void> {
      const actor = getActor(res);
      const body = res.locals.validated?.body as ChatbotFeedbackBody;
      const session = await repository.verifySessionOwnership(body.sessionId, actor.owner);
      if (!session) {
        throw new ForbiddenError('Chatbot session access denied.');
      }
      const feedback = await repository.recordFeedback({
        sessionId: body.sessionId,
        messageId: body.messageId,
        customerId: actor.owner.customerId,
        owner: actor.owner,
        rating: body.rating,
        comment: body.comment,
      });
      sendSuccess(res, { feedback }, HTTP_STATUS.CREATED);
    },

    async prepareAction(_req: Request, res: Response): Promise<void> {
      const actor = getActor(res);
      if (!actor.isAuthenticated || actor.portalRole !== 'customer' || !actor.owner.customerId) {
        throw new ForbiddenError('Authenticated Customer session required.');
      }
      if (!options.actionConfirmationService) {
        throw new ServiceUnavailableError('Chatbot action confirmation service is not available.');
      }
      const body = res.locals.validated?.body as PrepareChatbotActionBody;
      const session = await repository.verifySessionOwnership(body.sessionId, actor.owner);
      if (!session) {
        throw new ForbiddenError('Chatbot session access denied.');
      }
      if (session.status === 'closed') {
        throw new ForbiddenError('This chatbot session is closed.');
      }
      const confirmation = await options.actionConfirmationService.prepareConfirmation(
        {
          actionType: body.actionType,
          payload: body.payload,
          idempotencyKey: body.idempotencyKey,
        },
        {
          isAuthenticated: actor.isAuthenticated,
          portalRole: actor.portalRole,
          customerId: actor.owner.customerId,
          sessionId: body.sessionId,
        },
      );
      sendSuccess(res, { confirmation }, HTTP_STATUS.CREATED);
    },

    async confirmAction(_req: Request, res: Response): Promise<void> {
      const actor = getActor(res);
      if (!actor.isAuthenticated || actor.portalRole !== 'customer' || !actor.owner.customerId) {
        throw new ForbiddenError('Authenticated Customer session required.');
      }
      if (!options.actionExecutor) {
        throw new ServiceUnavailableError('Chatbot action execution is disabled.');
      }
      const body = res.locals.validated?.body as ConfirmChatbotActionBody;
      const session = await repository.verifySessionOwnership(body.sessionId, actor.owner);
      if (!session) {
        throw new ForbiddenError('Chatbot session access denied.');
      }
      if (session.status === 'closed') {
        throw new ForbiddenError('This chatbot session is closed.');
      }
      const scopedClient = (res.locals.chatbotScopedClient as SupabaseClient | undefined) ?? null;
      const outcome = await options.actionExecutor.executeConfirmedAction({
        confirmationId: body.confirmationId,
        sessionId: body.sessionId,
        actionType: body.actionType,
        payload: body.payload,
        idempotencyKey: body.idempotencyKey,
        explicitlyConfirmed: body.explicitlyConfirmed,
        auth: {
          isAuthenticated: actor.isAuthenticated,
          portalRole: actor.portalRole,
          customerId: actor.owner.customerId,
        },
        customerScopedClient: scopedClient,
      });
      if (outcome.executed) {
        sendSuccess(res, outcome, HTTP_STATUS.OK);
        return;
      }
      if (outcome.status === 'disabled') {
        throw new ServiceUnavailableError(outcome.reason);
      }
      if (outcome.status === 'rejected') {
        throw new ConflictError(outcome.reason);
      }
      if (outcome.status === 'failed') {
        throw new ValidationError(outcome.reason);
      }
      // `uncertain`: return HTTP 202 so clients know NOT to blindly retry.
      sendSuccess(res, outcome, 202);
    },

    async cancelAction(_req: Request, res: Response): Promise<void> {
      const actor = getActor(res);
      if (!actor.isAuthenticated || actor.portalRole !== 'customer' || !actor.owner.customerId) {
        throw new ForbiddenError('Authenticated Customer session required.');
      }
      if (!options.actionConfirmationStore) {
        throw new ServiceUnavailableError('Chatbot action confirmation service is not available.');
      }
      const body = res.locals.validated?.body as CancelChatbotActionBody;
      const session = await repository.verifySessionOwnership(body.sessionId, actor.owner);
      if (!session) {
        throw new ForbiddenError('Chatbot session access denied.');
      }
      const cancelled = await options.actionConfirmationStore.cancel({
        confirmationId: body.confirmationId,
        customerId: actor.owner.customerId,
        sessionId: body.sessionId,
      });
      sendSuccess(res, { cancelled }, HTTP_STATUS.OK);
    },
  };
}

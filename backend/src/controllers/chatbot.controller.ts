import { createHash, randomUUID } from 'node:crypto';
import type { Request, Response } from 'express';
import { HTTP_STATUS } from '../constants/http';
import type {
  AssistantMessageWriter,
  ChatbotRepository,
} from '../repositories/chatbot.repository';
import type {
  ChatbotFaqsQuery,
  ChatbotFeedbackBody,
  ChatbotPaginationQuery,
  ChatbotSessionParams,
  CreateChatbotSessionBody,
  SendChatbotMessageBody,
} from '../schemas/chatbot.schema';
import type { ChatbotService } from '../services/chatbot/chatbot.service';
import type { ChatbotSessionOwner } from '../types/chatbot.types';
import {
  ConflictError,
  ForbiddenError,
  ServiceUnavailableError,
  UnauthorizedError,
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

      // Run hybrid/LLM handling with NO database transaction or row lock held.
      let result: Awaited<ReturnType<ChatbotService['handleMessage']>>;
      try {
        result = await service.handleMessage(body.content, {
          sessionId: body.sessionId,
          owner: actor.owner,
          isAuthenticated: actor.isAuthenticated,
          portalRole: actor.portalRole ?? undefined,
          preferredLanguage: body.preferredLanguage,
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
  };
}

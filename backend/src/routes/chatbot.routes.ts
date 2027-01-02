import type { SupabaseClient } from '@supabase/supabase-js';
import { createHash, timingSafeEqual } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  isApprovedPavanSupabaseUrl,
  parseChatbotConfig,
} from '../config/chatbot.config';
import { createChatbotPersistenceClient } from '../config/chatbot-supabase';
import type { EnvConfig } from '../config/env';
import { createRequestScopedSupabaseClient } from '../config/supabase';
import { HTTP_STATUS } from '../constants/http';
import {
  createChatbotController,
  type ChatbotActorContext,
} from '../controllers/chatbot.controller';
import { validateRequest } from '../middleware/validate';
import type {
  AssistantMessageWriter,
  ChatbotRepository,
} from '../repositories/chatbot.repository';
import {
  cancelChatbotActionBodySchema,
  chatbotFaqsQuerySchema,
  chatbotFeedbackBodySchema,
  chatbotPaginationQuerySchema,
  chatbotSessionParamsSchema,
  confirmChatbotActionBodySchema,
  createChatbotSessionBodySchema,
  prepareChatbotActionBodySchema,
  sendChatbotMessageBodySchema,
} from '../schemas/chatbot.schema';
import {
  ChatbotActionConfirmationService,
  SupabaseActionConfirmationStore,
} from '../services/chatbot/action-confirmation.service';
import { ChatbotActionExecutor } from '../services/chatbot/action-executor.service';
import { composeChatbotService } from '../services/chatbot/chatbot.composer';
import type { ChatbotService } from '../services/chatbot/chatbot.service';
import {
  GUEST_CHAT_COOKIE_NAME,
  hashGuestToken,
} from '../services/chatbot/guest-session.util';
import type { ChatbotConfig } from '../types/chatbot.types';
import {
  ForbiddenError,
  ServiceUnavailableError,
  UnauthorizedError,
} from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';

export interface ChatbotRouterOptions {
  config?: ChatbotConfig;
  envConfig?: EnvConfig;
  supabaseClient?: SupabaseClient | null;
  persistenceClient?: SupabaseClient | null;
  repository?: ChatbotRepository;
  assistantWriter?: AssistantMessageWriter;
  service?: ChatbotService;
  contractVerified?: boolean;
  messageRateLimitMax?: number;
}

function hasValidGatewayKey(req: Request): boolean {
  const expected = process.env.PORTAL_GATEWAY_KEY;
  const provided = req.get('x-mp-gateway-key');
  // Never accept gateway credentials through query parameters.
  if (!expected || expected.length < 32 || !provided) {
    return false;
  }
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  return a.length === b.length && timingSafeEqual(a, b);
}

function readGuestTokenFromRequest(req: Request): string | null {
  const cookieHeader = req.get('cookie');
  if (cookieHeader) {
    for (const part of cookieHeader.split(';')) {
      const [k, ...rest] = part.trim().split('=');
      if (k === GUEST_CHAT_COOKIE_NAME && rest.length > 0) {
        return decodeURIComponent(rest.join('='));
      }
    }
  }
  return null;
}

function actorRateLimitKey(req: Request, res: Response): string {
  const actor = res.locals.chatbotActor as ChatbotActorContext | undefined;
  const identity =
    actor?.owner.customerId ?? actor?.owner.guestTokenHash ?? req.ip ?? 'anonymous';
  return createHash('sha256').update(identity).digest('hex');
}

/**
 * Guarded Express router for the Customer Portal hybrid chatbot API.
 * Compatible with PAVAN_GATEWAY_ONLY=true mode.
 *
 * Defaults to CHATBOT_ENABLED=false (returns 503 with zero Supabase/Groq calls).
 */
export function createChatbotRouter(options: ChatbotRouterOptions = {}): Router {
  const router = Router();
  const config = options.config ?? parseChatbotConfig();
  const supabaseClient = options.supabaseClient ?? null;
  const contractVerified = options.contractVerified ?? config.contractsVerified ?? false;
  const persistenceClient =
    options.persistenceClient !== undefined
      ? options.persistenceClient
      : config.enabled && contractVerified
        ? createChatbotPersistenceClient()
        : null;
  const composed =
    options.service && options.repository
      ? {
          service: options.service,
          repository: options.repository,
          assistantWriter: options.assistantWriter,
          quotaManager: undefined,
          llmProvider: undefined,
        }
      : composeChatbotService({
          config,
          supabaseClient,
          persistenceClient,
          contractVerified,
        });

  const actionConfirmationStore = new SupabaseActionConfirmationStore({
    client: persistenceClient,
    contractVerified,
  });
  const actionConfirmationService = new ChatbotActionConfirmationService(actionConfirmationStore);
  const actionExecutor = new ChatbotActionExecutor({
    store: actionConfirmationStore,
    executionEnabled: false,
  });

  const controller = createChatbotController(
    composed.service,
    composed.repository,
    composed.assistantWriter,
    {
      resolveService(res: Response) {
        if (options.service) {
          return options.service;
        }
        const scopedClient = res.locals.chatbotScopedClient as SupabaseClient | undefined;
        if (!scopedClient || !contractVerified) {
          return composed.service;
        }
        return composeChatbotService({
          config,
          supabaseClient: scopedClient,
          persistenceClient,
          contractVerified,
          quotaManager: composed.quotaManager,
          llmProvider: composed.llmProvider,
          allowSharedCatalogueCache: false,
        }).service;
      },
      actionConfirmationService,
      actionConfirmationStore,
      actionExecutor,
    },
  );

  // 1. Strict server-only gateway key check (timing-safe; header only).
  router.use((req: Request, _res: Response, next: NextFunction) => {
    if (!hasValidGatewayKey(req)) {
      next(new ForbiddenError('Gateway access required.'));
      return;
    }
    next();
  });

  // 2. Feature gate: fail closed with zero external calls when disabled.
  router.use((_req: Request, _res: Response, next: NextFunction) => {
    if (!config.enabled) {
      next(
        new ServiceUnavailableError(
          'Chatbot is disabled. Complete database integration and security verification first.',
        ),
      );
      return;
    }
    next();
  });

  // 3. Pavan project isolation guard (reject Ganesh or any non-Pavan project URL).
  router.use((_req: Request, _res: Response, next: NextFunction) => {
    const supabaseUrl = options.envConfig?.supabase.url ?? process.env.SUPABASE_URL;
    if (!isApprovedPavanSupabaseUrl(supabaseUrl)) {
      next(
        new ServiceUnavailableError(
          'Chatbot is restricted to the approved Pavan Supabase project.',
        ),
      );
      return;
    }
    next();
  });

  // 4. Customer JWT verification (never downgrades invalid/non-customer tokens to guest)
  //    or hashed HttpOnly guest cookie identity.
  const resolveActor = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.get('authorization');
    if (authHeader) {
      const match = authHeader.match(/^Bearer (.+)$/i);
      const token = match?.[1]?.trim();
      if (!token) {
        throw new UnauthorizedError('Malformed authorization header.');
      }
      if (!supabaseClient) {
        throw new ServiceUnavailableError('Authentication service unavailable.');
      }
      const verified = await supabaseClient.auth.getUser(token);
      if (verified.error || !verified.data.user) {
        throw new UnauthorizedError('Invalid or expired access token.');
      }

      const scoped = options.envConfig
        ? createRequestScopedSupabaseClient(options.envConfig, token)
        : null;
      if (scoped) {
        const roleCheck = await scoped.rpc('photo_verify_portal_v3', { p_portal: 'customer' });
        if (
          roleCheck.error ||
          roleCheck.data?.role !== 'customer' ||
          !roleCheck.data?.profile?.active ||
          roleCheck.data.profile.id !== verified.data.user.id
        ) {
          throw new ForbiddenError('Active Customer portal access required.');
        }
      }

      if (scoped) {
        res.locals.chatbotScopedClient = scoped;
      }

      res.locals.chatbotActor = {
        owner: { customerId: verified.data.user.id, guestTokenHash: null },
        isAuthenticated: true,
        portalRole: 'customer',
      } satisfies ChatbotActorContext;
      next();
      return;
    }

    const rawGuestToken = readGuestTokenFromRequest(req);
    let guestTokenHash: string | null = null;
    if (rawGuestToken) {
      try {
        guestTokenHash = hashGuestToken(rawGuestToken);
      } catch {
        throw new UnauthorizedError('Invalid guest session token.');
      }
    }

    res.locals.chatbotActor = {
      owner: { customerId: null, guestTokenHash },
      isAuthenticated: false,
      portalRole: null,
    } satisfies ChatbotActorContext;
    next();
  });

  // 5. Process-local rate limiters (defense in depth; NOT global multi-instance quota).
  const messageLimiter = rateLimit({
    windowMs: 60_000,
    limit: options.messageRateLimitMax ?? 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req, res) => actorRateLimitKey(req, res),
    message: { error: 'Too many chatbot messages. Please slow down.' },
  });

  const sessionLimiter = rateLimit({
    windowMs: 60_000,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req, res) => actorRateLimitKey(req, res),
    message: { error: 'Too many chatbot session requests.' },
  });

  const feedbackLimiter = rateLimit({
    windowMs: 60_000,
    limit: 20,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req, res) => actorRateLimitKey(req, res),
    message: { error: 'Too many feedback submissions.' },
  });

  const actionLimiter = rateLimit({
    windowMs: 60_000,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: (req, res) => actorRateLimitKey(req, res),
    message: { error: 'Too many chatbot action requests.' },
  });

  router.get('/health', asyncHandler(controller.getHealth));
  router.get(
    '/faqs',
    validateRequest({ query: chatbotFaqsQuerySchema }),
    asyncHandler(controller.listFaqs),
  );
  router.post(
    '/sessions',
    resolveActor,
    sessionLimiter,
    validateRequest({ body: createChatbotSessionBodySchema }),
    asyncHandler(controller.createSession),
  );
  router.get(
    '/sessions',
    resolveActor,
    validateRequest({ query: chatbotPaginationQuerySchema }),
    asyncHandler(controller.listSessions),
  );
  router.get(
    '/sessions/:sessionId/messages',
    resolveActor,
    validateRequest({
      params: chatbotSessionParamsSchema,
      query: chatbotPaginationQuerySchema,
    }),
    asyncHandler(controller.getMessages),
  );
  router.post(
    '/messages',
    resolveActor,
    messageLimiter,
    validateRequest({ body: sendChatbotMessageBodySchema }),
    asyncHandler(controller.sendMessage),
  );
  router.post(
    '/feedback',
    resolveActor,
    feedbackLimiter,
    validateRequest({ body: chatbotFeedbackBodySchema }),
    asyncHandler(controller.submitFeedback),
  );
  router.post(
    '/actions/prepare',
    resolveActor,
    actionLimiter,
    validateRequest({ body: prepareChatbotActionBodySchema }),
    asyncHandler(controller.prepareAction),
  );
  router.post(
    '/actions/confirm',
    resolveActor,
    actionLimiter,
    validateRequest({ body: confirmChatbotActionBodySchema }),
    asyncHandler(controller.confirmAction),
  );
  router.post(
    '/actions/cancel',
    resolveActor,
    actionLimiter,
    validateRequest({ body: cancelChatbotActionBodySchema }),
    asyncHandler(controller.cancelAction),
  );

  router.use((_req: Request, res: Response) => {
    res.status(HTTP_STATUS.NOT_FOUND).json({ error: 'Chatbot endpoint not found.' });
  });

  return router;
}

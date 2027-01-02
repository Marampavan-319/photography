import type { SupabaseClient } from '@supabase/supabase-js';
import {
  SupabaseAssistantMessageWriter,
  SupabaseChatbotRepository,
} from '../../repositories/chatbot-supabase.repository';
import type { ChatbotConfig } from '../../types/chatbot.types';
import { ChatbotAmbassadorService } from './ambassador.service';
import { ChatbotCatalogueService } from './catalogue.service';
import { ChatbotService } from './chatbot.service';
import { ChatbotFaqService } from './faq.service';
import { createLlmProvider, type LlmProvider } from './llm-provider';
import { ChatbotOrderService } from './order.service';
import type { LlmQuotaManager } from './quota.interface';
import { ChatbotShoppingJourneyService } from './shopping-journey.service';
import {
  SupabaseChatbotAmbassadorAdapter,
  SupabaseChatbotCartAdapter,
  SupabaseChatbotCatalogueAdapter,
  SupabaseChatbotOrderAdapter,
  SupabaseChatbotSupportAdapter,
  SupabaseChatbotWishlistAdapter,
  SupabaseLlmQuotaManager,
} from './supabase-adapters';
import { ChatbotSupportService } from './support.service';

export interface ComposeChatbotDependenciesOptions {
  config: ChatbotConfig;
  supabaseClient: SupabaseClient | null;
  /**
   * Dedicated server-only service_role client strictly for chatbot persistence
   * (photo_chat_sessions, photo_chat_messages, photo_chat_feedback).
   * NEVER shared with business-data adapters (orders/cart/wishlist/support).
   */
  persistenceClient?: SupabaseClient | null;
  /**
   * Must remain `false` until live Pavan database contracts are formally verified.
   * Never hardcode to `true`.
   */
  contractVerified?: boolean;
  /**
   * Optional shared instances so per-request customer-scoped services preserve
   * process-wide LLM concurrency limits and quota controls.
   */
  llmProvider?: LlmProvider;
  quotaManager?: LlmQuotaManager;
  /**
   * Set `false` when `supabaseClient` is a customer JWT-scoped client so it
   * never populates the shared public catalogue cache.
   */
  allowSharedCatalogueCache?: boolean;
}

/**
 * Composes all hybrid chatbot services and contract-gated Supabase adapters using DI.
 */
export function composeChatbotService({
  config,
  supabaseClient,
  persistenceClient = null,
  contractVerified = false,
  llmProvider: sharedLlmProvider,
  quotaManager: sharedQuotaManager,
  allowSharedCatalogueCache = true,
}: ComposeChatbotDependenciesOptions): {
  repository: SupabaseChatbotRepository;
  assistantWriter: SupabaseAssistantMessageWriter;
  quotaManager: LlmQuotaManager;
  llmProvider: LlmProvider;
  service: ChatbotService;
} {
  const clientOptions = { client: supabaseClient, contractVerified };

  // Never fall back to the publishable client for private chatbot persistence tables.
  const repository = new SupabaseChatbotRepository({
    client: persistenceClient,
    contractVerified,
    allowPrivilegedWrites: false,
  });

  // Dedicated backend-only assistant writer; never loosens customer-facing repository permissions.
  const assistantWriter = new SupabaseAssistantMessageWriter({
    client: persistenceClient,
    contractVerified,
  });

  const faqService = new ChatbotFaqService(repository);
  const catalogueService = new ChatbotCatalogueService(
    new SupabaseChatbotCatalogueAdapter({
      ...clientOptions,
      allowSharedCache: allowSharedCatalogueCache,
    }),
  );
  const orderService = new ChatbotOrderService(
    new SupabaseChatbotOrderAdapter(clientOptions),
  );
  const supportService = new ChatbotSupportService(
    new SupabaseChatbotSupportAdapter(clientOptions),
  );
  const ambassadorService = new ChatbotAmbassadorService(
    new SupabaseChatbotAmbassadorAdapter(clientOptions),
  );
  const shoppingJourneyService = new ChatbotShoppingJourneyService({
    cartAdapter: new SupabaseChatbotCartAdapter(clientOptions),
    wishlistAdapter: new SupabaseChatbotWishlistAdapter(clientOptions),
  });
  const quotaManager =
    sharedQuotaManager ??
    new SupabaseLlmQuotaManager({
      client: persistenceClient,
      contractVerified,
    });
  const llmProvider = sharedLlmProvider ?? createLlmProvider(config);

  const service = new ChatbotService({
    config,
    repository,
    faqService,
    catalogueService,
    orderService,
    supportService,
    ambassadorService,
    shoppingJourneyService,
    quotaManager,
    llmProvider,
  });

  return { repository, assistantWriter, quotaManager, llmProvider, service };
}

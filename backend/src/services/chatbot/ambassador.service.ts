import {
  sanitizeAmbassadorApplication,
  type ChatbotAmbassadorAdapter,
  type ChatbotAmbassadorAuthContext,
  type PublicAmbassadorApplicationStatus,
} from './ambassador.adapter';

export interface ChatbotAmbassadorResponse {
  reply: string;
  application: PublicAmbassadorApplicationStatus | null;
  requiresAuth: boolean;
  fallbackUsed: boolean;
}

const APPLICATION_STATUS_PATTERN =
  /\b(?:my\s+application|application\s+status|was\s+i\s+approved|am\s+i\s+approved|rejected)\b/i;

/**
 * Read-only ambassador assistance service.
 * General programme details come from approved Supabase FAQs (`photo_chat_faqs`).
 * Application status requires verified customer authentication and ownership.
 */
export class ChatbotAmbassadorService {
  private readonly adapter?: ChatbotAmbassadorAdapter;

  constructor(adapter?: ChatbotAmbassadorAdapter) {
    this.adapter = adapter;
  }

  public isStatusQuery(rawMessage: string): boolean {
    return APPLICATION_STATUS_PATTERN.test(rawMessage);
  }

  public async handleAmbassadorIntent(
    rawMessage: string,
    auth: ChatbotAmbassadorAuthContext,
    faqAnswer?: string,
  ): Promise<ChatbotAmbassadorResponse> {
    if (!this.isStatusQuery(rawMessage)) {
      if (faqAnswer && faqAnswer.trim().length > 0) {
        return {
          reply: faqAnswer.trim(),
          application: null,
          requiresAuth: false,
          fallbackUsed: false,
        };
      }
      return {
        reply:
          'Ambassador programme details are temporarily unavailable from our approved knowledge base. Please visit the Apply Ambassador page for current programme guidance.',
        application: null,
        requiresAuth: false,
        fallbackUsed: true,
      };
    }

    if (!auth.isAuthenticated || auth.portalRole !== 'customer' || !auth.customerId) {
      return {
        reply:
          'Please sign in with your Customer account to check your ambassador application status.',
        application: null,
        requiresAuth: true,
        fallbackUsed: false,
      };
    }

    if (!this.adapter) {
      return {
        reply:
          'Ambassador application status is temporarily unavailable. Please check My Profile or try again later.',
        application: null,
        requiresAuth: true,
        fallbackUsed: true,
      };
    }

    try {
      const raw = await this.adapter.getCustomerApplicationStatus(auth.customerId);
      const application = raw ? sanitizeAmbassadorApplication(raw, auth.customerId) : null;
      if (!application) {
        return {
          reply: 'No ambassador application was found on your account.',
          application: null,
          requiresAuth: true,
          fallbackUsed: false,
        };
      }

      const reviewedText = application.reviewedAt
        ? ` (reviewed ${application.reviewedAt})`
        : '';
      return {
        reply: `Your ambassador application status is ${application.status} (submitted ${application.submittedAt})${reviewedText}.`,
        application,
        requiresAuth: true,
        fallbackUsed: false,
      };
    } catch {
      return {
        reply:
          'Ambassador application status is temporarily unavailable. Please check your profile later.',
        application: null,
        requiresAuth: true,
        fallbackUsed: true,
      };
    }
  }
}

export function createChatbotAmbassadorService(
  adapter?: ChatbotAmbassadorAdapter,
): ChatbotAmbassadorService {
  return new ChatbotAmbassadorService(adapter);
}

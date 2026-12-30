import {
  confirmSupportTicketSchema,
  hashSupportTicketPayload,
  prepareSupportTicketSchema,
  sanitizeSupportTicket,
  type ChatbotSupportAdapter,
  type ChatbotSupportAuthContext,
  type ConfirmSupportTicketInput,
  type PrepareSupportTicketInput,
  type PublicSupportTicketSummary,
} from './support.adapter';

export const CHATBOT_SUPPORT_LIMITS = {
  maxTicketsReturned: 5,
} as const;

export interface SupportServiceResult<T = unknown> {
  ok: boolean;
  message: string;
  data?: T;
  errorCode?:
    | 'unauthenticated'
    | 'forbidden'
    | 'validation_error'
    | 'confirmation_invalid'
    | 'confirmation_expired'
    | 'confirmation_used'
    | 'payload_mismatch'
    | 'duplicate_submission'
    | 'service_unavailable';
}

/**
 * Customer support ticket assistance and explicit confirmation workflow.
 *
 * Strictly enforces:
 * - Verified customer auth + role + session ownership.
 * - Exact payload preview & payload-hash binding.
 * - Single-use, expiring server-side confirmation (no in-memory maps/local storage).
 * - Atomic idempotency check before reporting success.
 * - Never treats an unrelated "yes" message or LLM output as authorization.
 */
export class ChatbotSupportService {
  private readonly adapter?: ChatbotSupportAdapter;

  constructor(adapter?: ChatbotSupportAdapter) {
    this.adapter = adapter;
  }

  public isAvailable(): boolean {
    return Boolean(this.adapter);
  }

  private getCustomerId(auth: ChatbotSupportAuthContext): string | null {
    if (!auth.isAuthenticated || auth.portalRole !== 'customer' || !auth.customerId) {
      return null;
    }
    return auth.customerId;
  }

  public prepareTicket(
    rawInput: unknown,
    auth: ChatbotSupportAuthContext,
  ): SupportServiceResult<{
    preview: PrepareSupportTicketInput;
    payloadHash: string;
    requiresExplicitConfirmation: true;
  }> {
    if (!this.getCustomerId(auth) || !auth.sessionId) {
      return {
        ok: false,
        errorCode: 'unauthenticated',
        message: 'Please sign in with your Customer account to prepare a support ticket.',
      };
    }

    const parsed = prepareSupportTicketSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {
        ok: false,
        errorCode: 'validation_error',
        message: 'Please provide a valid support category, subject (3–160 chars), and description (8–2000 chars).',
      };
    }

    const payloadHash = hashSupportTicketPayload(parsed.data);
    return {
      ok: true,
      message:
        'Please review the support ticket preview below and explicitly confirm to submit it. No ticket has been created yet.',
      data: {
        preview: parsed.data,
        payloadHash,
        requiresExplicitConfirmation: true,
      },
    };
  }

  public async confirmTicketCreation(
    rawConfirm: unknown,
    expectedTicket: PrepareSupportTicketInput,
    auth: ChatbotSupportAuthContext,
    nowMs = Date.now(),
  ): Promise<SupportServiceResult<{ ticketId: string; status?: string; duplicate?: boolean }>> {
    const customerId = this.getCustomerId(auth);
    if (!customerId || !auth.sessionId) {
      return {
        ok: false,
        errorCode: 'unauthenticated',
        message: 'Customer authentication and active chatbot session are required.',
      };
    }

    if (!this.adapter) {
      return {
        ok: false,
        errorCode: 'service_unavailable',
        message: 'Live support ticket creation is disabled until database confirmation storage is configured.',
      };
    }

    const parsedConfirm = confirmSupportTicketSchema.safeParse(rawConfirm);
    if (!parsedConfirm.success) {
      return {
        ok: false,
        errorCode: 'confirmation_invalid',
        message: 'Explicit confirmation bound to this session and ticket is required.',
      };
    }

    const input: ConfirmSupportTicketInput = parsedConfirm.data;
    if (input.sessionId !== auth.sessionId) {
      return {
        ok: false,
        errorCode: 'forbidden',
        message: 'Confirmation does not belong to the active chatbot session.',
      };
    }

    const parsedTicket = prepareSupportTicketSchema.safeParse(expectedTicket);
    if (!parsedTicket.success) {
      return {
        ok: false,
        errorCode: 'validation_error',
        message: 'Support ticket payload is invalid.',
      };
    }

    const record = await this.adapter.getConfirmation(input.confirmationId);
    if (!record) {
      return {
        ok: false,
        errorCode: 'confirmation_invalid',
        message: 'Support ticket confirmation was not found.',
      };
    }

    if (record.customerId !== customerId || record.sessionId !== auth.sessionId) {
      return {
        ok: false,
        errorCode: 'forbidden',
        message: 'Confirmation does not match the authenticated customer or session.',
      };
    }

    if (record.usedAt || record.cancelledAt) {
      return {
        ok: false,
        errorCode: 'confirmation_used',
        message: 'This confirmation has already been used or cancelled.',
      };
    }

    const expiresMs = Date.parse(record.expiresAt);
    if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
      return {
        ok: false,
        errorCode: 'confirmation_expired',
        message: 'This confirmation has expired. Please prepare the ticket again.',
      };
    }

    const expectedHash = hashSupportTicketPayload(parsedTicket.data);
    if (record.payloadHash !== expectedHash) {
      return {
        ok: false,
        errorCode: 'payload_mismatch',
        message: 'Ticket details changed after preview. Please review and confirm the updated ticket.',
      };
    }

    const created = await this.adapter.consumeConfirmationAndCreateTicket({
      confirmationId: record.id,
      customerId,
      sessionId: auth.sessionId,
      payloadHash: expectedHash,
      idempotencyKey: input.idempotencyKey,
      ticket: parsedTicket.data,
    });

    if ('duplicate' in created) {
      return {
        ok: false,
        errorCode: 'duplicate_submission',
        message: 'This support ticket was already submitted.',
        data: { ticketId: created.createdTicketId, duplicate: true },
      };
    }

    return {
      ok: true,
      message: 'Your support ticket has been created.',
      data: { ticketId: created.createdTicketId, status: created.status },
    };
  }

  public async cancelPreparation(
    confirmationId: string,
    auth: ChatbotSupportAuthContext,
  ): Promise<SupportServiceResult> {
    const customerId = this.getCustomerId(auth);
    if (!customerId || !auth.sessionId) {
      return {
        ok: false,
        errorCode: 'unauthenticated',
        message: 'Customer authentication required.',
      };
    }

    if (!this.adapter) {
      return {
        ok: false,
        errorCode: 'service_unavailable',
        message: 'Support confirmation storage is currently unavailable.',
      };
    }

    const cancelled = await this.adapter.cancelConfirmation(
      confirmationId,
      customerId,
      auth.sessionId,
    );
    return cancelled
      ? { ok: true, message: 'Support ticket preparation has been cancelled.' }
      : { ok: false, errorCode: 'confirmation_invalid', message: 'Confirmation could not be cancelled.' };
  }

  public async listCustomerTickets(
    auth: ChatbotSupportAuthContext,
  ): Promise<SupportServiceResult<PublicSupportTicketSummary[]>> {
    const customerId = this.getCustomerId(auth);
    if (!customerId) {
      return {
        ok: false,
        errorCode: 'unauthenticated',
        message: 'Please sign in with your Customer account to view your support tickets.',
      };
    }

    if (!this.adapter) {
      return {
        ok: false,
        errorCode: 'service_unavailable',
        message: 'Support ticket history is temporarily unavailable.',
      };
    }

    const rows = await this.adapter.listCustomerTickets(
      customerId,
      CHATBOT_SUPPORT_LIMITS.maxTicketsReturned,
    );
    const tickets = Array.isArray(rows)
      ? rows
          .map((row) => sanitizeSupportTicket(row, customerId))
          .filter((ticket): ticket is PublicSupportTicketSummary => ticket !== null)
      : [];

    return {
      ok: true,
      message:
        tickets.length > 0
          ? tickets.map((t) => `- ${t.subject}: ${t.status}`).join('\n')
          : 'You do not have any support tickets yet.',
      data: tickets,
    };
  }

  public async getCustomerTicketStatus(
    ticketId: string,
    auth: ChatbotSupportAuthContext,
  ): Promise<SupportServiceResult<PublicSupportTicketSummary>> {
    const customerId = this.getCustomerId(auth);
    if (!customerId) {
      return {
        ok: false,
        errorCode: 'unauthenticated',
        message: 'Please sign in with your Customer account to check ticket status.',
      };
    }

    if (!this.adapter) {
      return {
        ok: false,
        errorCode: 'service_unavailable',
        message: 'Support ticket status is temporarily unavailable.',
      };
    }

    const raw = await this.adapter.getCustomerTicketById(customerId, ticketId);
    const ticket = raw ? sanitizeSupportTicket(raw, customerId) : null;
    if (!ticket) {
      return {
        ok: false,
        errorCode: 'forbidden',
        message: 'I could not find a support ticket matching that reference on your account.',
      };
    }

    return {
      ok: true,
      message: `Support ticket "${ticket.subject}" is currently ${ticket.status}.`,
      data: ticket,
    };
  }
}

export function createChatbotSupportService(
  adapter?: ChatbotSupportAdapter,
): ChatbotSupportService {
  return new ChatbotSupportService(adapter);
}

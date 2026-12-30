import { createHash } from 'node:crypto';
import { z } from 'zod';

/**
 * Customer support contracts for the Customer Portal hybrid chatbot.
 *
 * Grounded on existing Pavan V2 contracts:
 * - `public.photo_v2_support` (GET under RLS)
 * - `public.photo_support_create_v2` RPC (customer-only ticket creation)
 *
 * SECURITY:
 * - No separate support ticket system is created.
 * - Confirmation records MUST be stored server-side in Supabase (expiring, single-use,
 *   bound to customer + session + exact payload hash) with atomic idempotency.
 * - Do NOT persist confirmation state in local files, browser storage, or in-memory maps.
 */

export const SUPPORT_CATEGORIES = [
  'order_issue',
  'photo_upload',
  'payment_billing',
  'delivery_shipping',
  'refund_replacement',
  'account_access',
  'ambassador_programme',
  'general',
] as const;

export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

export const prepareSupportTicketSchema = z
  .object({
    category: z.enum(SUPPORT_CATEGORIES),
    subject: z.string().trim().min(3).max(160),
    description: z.string().trim().min(8).max(2000),
    orderId: z.string().uuid().optional(),
  })
  .strict();

export const confirmSupportTicketSchema = z
  .object({
    confirmationId: z.string().uuid(),
    sessionId: z.string().uuid(),
    idempotencyKey: z.string().uuid(),
    explicitlyConfirmed: z.literal(true),
  })
  .strict();

export const rawSupportTicketSchema = z.object({
  id: z.string().min(1).max(120),
  customerId: z.string().min(1).max(120),
  subject: z.string().min(1).max(160),
  status: z.string().min(1).max(60),
  orderId: z.string().nullable().optional(),
  createdAt: z.string().min(1).max(60),
  // Sensitive fields ignored/dropped by sanitizer:
  email: z.unknown().optional(),
  internalNotes: z.unknown().optional(),
});

export type PrepareSupportTicketInput = z.infer<typeof prepareSupportTicketSchema>;
export type ConfirmSupportTicketInput = z.infer<typeof confirmSupportTicketSchema>;

export interface PublicSupportTicketSummary {
  id: string;
  subject: string;
  status: string;
  orderId: string | null;
  createdAt: string;
}

export interface SupportTicketConfirmationRecord {
  id: string;
  customerId: string;
  sessionId: string;
  payloadHash: string;
  ticket: PrepareSupportTicketInput;
  expiresAt: string;
  usedAt: string | null;
  cancelledAt: string | null;
}

export interface ChatbotSupportAuthContext {
  isAuthenticated: boolean;
  portalRole: 'customer' | 'admin' | 'manufacturer' | 'ambassador' | null;
  customerId: string | null;
  sessionId: string | null;
}

/**
 * Dependency-injected support & confirmation adapter backed by Supabase in production.
 * Live ticket creation stays disabled until approved DB-backed confirmation storage exists.
 */
export interface ChatbotSupportAdapter {
  listCustomerTickets(customerId: string, limit: number): Promise<unknown[]>;
  getCustomerTicketById(customerId: string, ticketId: string): Promise<unknown | null>;
  // Confirmation lifecycle backed by Supabase (single-use, expiring, atomic idempotency):
  getConfirmation(confirmationId: string): Promise<SupportTicketConfirmationRecord | null>;
  consumeConfirmationAndCreateTicket(input: {
    confirmationId: string;
    customerId: string;
    sessionId: string;
    payloadHash: string;
    idempotencyKey: string;
    ticket: PrepareSupportTicketInput;
  }): Promise<{ createdTicketId: string; status: string } | { duplicate: true; createdTicketId: string }>;
  cancelConfirmation(confirmationId: string, customerId: string, sessionId: string): Promise<boolean>;
}

/**
 * Computes a canonical SHA-256 hash binding a confirmation record to the exact ticket payload.
 */
export function hashSupportTicketPayload(ticket: PrepareSupportTicketInput): string {
  const canonical = JSON.stringify({
    category: ticket.category,
    subject: ticket.subject.trim(),
    description: ticket.description.trim(),
    orderId: ticket.orderId ?? null,
  });
  return createHash('sha256').update(canonical).digest('hex');
}

export function sanitizeSupportTicket(
  raw: unknown,
  verifiedCustomerId: string,
): PublicSupportTicketSummary | null {
  const parsed = rawSupportTicketSchema.safeParse(raw);
  if (!parsed.success || parsed.data.customerId !== verifiedCustomerId) {
    return null;
  }

  return {
    id: parsed.data.id,
    subject: parsed.data.subject,
    status: parsed.data.status,
    orderId: parsed.data.orderId ?? null,
    createdAt: parsed.data.createdAt,
  };
}

import { z } from 'zod';

/**
 * Read-only ambassador assistance contracts for the Customer Portal hybrid chatbot.
 *
 * Grounded on existing Pavan V2 contracts:
 * - `public.photo_applications` (customer-owned application status)
 * - `public.photo_ambassadors` (ambassador identity — credentials/commissions NOT exposed)
 *
 * SECURITY:
 * - Never expose ambassador credentials, other users' commissions, internal admin review notes,
 *   or private account information.
 * - Never create, approve, reject, or modify applications through the chatbot.
 */

export const rawAmbassadorApplicationSchema = z.object({
  id: z.string().min(1).max(120),
  customerId: z.string().min(1).max(120),
  status: z.enum(['Pending', 'Approved', 'Rejected']),
  submittedAt: z.string().min(1).max(60),
  reviewedAt: z.string().nullable().optional(),
  // Sensitive / internal fields stripped unconditionally:
  reviewNotes: z.unknown().optional(),
  phone: z.unknown().optional(),
  email: z.unknown().optional(),
  password: z.unknown().optional(),
});

export interface PublicAmbassadorApplicationStatus {
  applicationId: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  submittedAt: string;
  reviewedAt: string | null;
}

export interface ChatbotAmbassadorAuthContext {
  isAuthenticated: boolean;
  portalRole: 'customer' | 'admin' | 'manufacturer' | 'ambassador' | null;
  customerId: string | null;
}

export interface ChatbotAmbassadorAdapter {
  getCustomerApplicationStatus(customerId: string): Promise<unknown | null>;
}

/**
 * Strictly validates ownership and strips internal admin notes / PII.
 */
export function sanitizeAmbassadorApplication(
  raw: unknown,
  verifiedCustomerId: string,
): PublicAmbassadorApplicationStatus | null {
  const parsed = rawAmbassadorApplicationSchema.safeParse(raw);
  if (!parsed.success || parsed.data.customerId !== verifiedCustomerId) {
    return null;
  }

  return {
    applicationId: parsed.data.id,
    status: parsed.data.status,
    submittedAt: parsed.data.submittedAt,
    reviewedAt: parsed.data.reviewedAt ?? null,
  };
}

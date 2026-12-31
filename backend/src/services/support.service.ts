import type { SupabaseClient } from '@supabase/supabase-js';
import {
  createCustomerSupportTicket,
  listCustomerSupportTickets,
  type PaginatedResult,
  type SupportTicketRecord,
} from '../repositories';
import type { CreateSupportBody, ListSupportQuery } from '../schemas/support.schema';

/**
 * Lists support tickets belonging to the authenticated customer (`newest` first).
 */
export async function fetchCustomerSupportTickets(
  client: SupabaseClient,
  userId: string,
  query: ListSupportQuery,
): Promise<PaginatedResult<SupportTicketRecord>> {
  return listCustomerSupportTickets(client, userId, query);
}

/**
 * Creates a new customer support ticket bound exclusively to `userId`.
 */
export async function submitCustomerSupportTicket(
  client: SupabaseClient,
  userId: string,
  input: CreateSupportBody,
): Promise<{ ticket: SupportTicketRecord }> {
  const ticket = await createCustomerSupportTicket(client, userId, {
    subject: input.subject,
    message: input.message,
  });

  return { ticket };
}

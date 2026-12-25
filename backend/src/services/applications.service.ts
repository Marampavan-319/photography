import type { SupabaseClient } from '@supabase/supabase-js';
import {
  createAmbassadorApplication,
  listMyAmbassadorApplications,
  type AmbassadorApplicationRecord,
  type AmbassadorApplicationStatus,
} from '../repositories';
import type {
  CreateAmbassadorApplicationBody,
  ListNotificationsQuery,
} from '../schemas/applications.schema';

export interface MyAmbassadorApplicationsResult {
  status: 'Not Applied' | AmbassadorApplicationStatus;
  application: AmbassadorApplicationRecord | null;
  history: AmbassadorApplicationRecord[];
}

export interface CustomerNotificationRecord {
  id: string;
  type: 'approved' | 'rejected';
  title: string;
  message: string;
  applicationId: string;
  status: 'Approved' | 'Rejected';
  createdAt: string;
  persisted: false;
}

export interface CustomerNotificationsResult {
  items: CustomerNotificationRecord[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  synthesized: true;
  persistentReadStateSupported: false;
}

/**
 * Retrieves the authenticated user's own ambassador application status and history.
 */
export async function fetchMyAmbassadorApplications(
  client: SupabaseClient,
  customerId: string,
): Promise<MyAmbassadorApplicationsResult> {
  const history = await listMyAmbassadorApplications(client, customerId);
  const latest = history[0] ?? null;

  return {
    status: latest ? latest.status : 'Not Applied',
    application: latest,
    history,
  };
}

/**
 * Submits an ambassador application strictly for `customerId` with database-supported fields.
 */
export async function submitAmbassadorApplication(
  client: SupabaseClient,
  customerId: string,
  input: CreateAmbassadorApplicationBody,
): Promise<{ application: AmbassadorApplicationRecord }> {
  const application = await createAmbassadorApplication(client, customerId, {
    fullName: input.full_name,
    phone: input.phone,
    social: input.social,
    reason: input.reason,
    experience: input.experience,
    ...(input.college !== undefined ? { college: input.college } : {}),
    ...(input.pincode !== undefined ? { pincode: input.pincode } : {}),
  });

  return { application };
}

/**
 * Synthesizes non-persisted customer notifications from reviewed (`Approved` / `Rejected`)
 * rows of the authenticated user's own `photo_applications` records without exposing private
 * application fields such as phone, social handles, or reason.
 */
export async function fetchCustomerNotifications(
  client: SupabaseClient,
  customerId: string,
  query?: Partial<ListNotificationsQuery>,
): Promise<CustomerNotificationsResult> {
  const applications = await listMyAmbassadorApplications(client, customerId);

  const allItems: CustomerNotificationRecord[] = [];
  for (const app of applications) {
    if (app.status !== 'Approved' && app.status !== 'Rejected') {
      continue;
    }

    const isApproved = app.status === 'Approved';
    allItems.push({
      id: `application:${app.id}:${app.status.toLowerCase()}`,
      type: isApproved ? 'approved' : 'rejected',
      title: isApproved ? 'Ambassador Application Approved' : 'Ambassador Application Update',
      message: isApproved
        ? 'Your Ambassador application has been approved. Your Partner account is now active.'
        : 'Your Ambassador application was not approved at this time.',
      applicationId: app.id,
      status: app.status,
      createdAt: app.reviewedAt ?? app.createdAt,
      persisted: false,
    });
  }

  const page = query?.page ?? 1;
  const limit = query?.limit ?? 20;
  const total = allItems.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
  const start = (page - 1) * limit;
  const items = allItems.slice(start, start + limit);

  return {
    items,
    total,
    page,
    limit,
    totalPages,
    synthesized: true,
    persistentReadStateSupported: false,
  };
}

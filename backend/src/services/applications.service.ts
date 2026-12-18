import type { SupabaseClient } from '@supabase/supabase-js';
import {
  createAmbassadorApplication,
  listMyAmbassadorApplications,
  type AmbassadorApplicationRecord,
  type AmbassadorApplicationStatus,
} from '../repositories';
import type { CreateAmbassadorApplicationBody } from '../schemas/applications.schema';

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
): Promise<CustomerNotificationsResult> {
  const applications = await listMyAmbassadorApplications(client, customerId);

  const items: CustomerNotificationRecord[] = [];
  for (const app of applications) {
    if (app.status !== 'Approved' && app.status !== 'Rejected') {
      continue;
    }

    const isApproved = app.status === 'Approved';
    items.push({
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

  return {
    items,
    synthesized: true,
    persistentReadStateSupported: false,
  };
}

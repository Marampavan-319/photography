import { ServiceUnavailableError } from '../utils/AppError';
import type { PortalRole, VerifiedAccessContext } from './auth';

export const STAFF_PORTAL_ROLES = ['manufacturer', 'admin'] as const;

export type StaffPortalRole = Extract<PortalRole, (typeof STAFF_PORTAL_ROLES)[number]>;

/**
 * Immutable default database-readiness gates for Staff / Admin / Manufacturer modules.
 * Every capability remains `false` (`0-7` DB stage mode only) until a verified database
 * contract is implemented and connected in concrete repositories.
 */
export const DEFAULT_STAFF_DATABASE_GATES = Object.freeze({
  verifiedAdminRpcAvailable: false as const,
  verifiedRpcAvailable: false as const,
  verifiedMutationContractEnabled: false as const,
  staffStorageAuthEnabled: false as const,
  stage8ContractVerified: false as const,
});

/**
 * Strict fail-closed assertion ensuring a database readiness flag is literally `true`
 * before any privileged staff/admin mutation or Storage signing executes.
 */
export function assertVerifiedDatabaseGate(
  flag: unknown,
  capability: string,
  errorFactory: (message: string) => Error = (message) => new ServiceUnavailableError(message),
): void {
  if (flag !== true) {
    throw errorFactory(
      `${capability} is unavailable until verified database role and RPC contracts are deployed`,
    );
  }
}

/**
 * Type guard verifying a value is an explicit staff portal role (`'manufacturer'` or `'admin'`).
 * Never accepts `'customer'`, `'ambassador'`, empty values, or generic `'staff'`.
 */
export function isStaffPortalRole(value: unknown): value is StaffPortalRole {
  return typeof value === 'string' && (STAFF_PORTAL_ROLES as readonly string[]).includes(value);
}

/**
 * Verified RBAC context specifically narrowed to an explicit staff portal role.
 */
export interface VerifiedStaffAccessContext extends VerifiedAccessContext {
  role: StaffPortalRole;
}

/**
 * Shared authenticated staff identity returned once `photo_staff` includes
 * an explicit `role` (`'manufacturer' | 'admin'`) and staff profile attributes.
 */
export interface SharedStaffProfileDto {
  userId: string;
  role: StaffPortalRole;
  active: boolean;
  name: string;
  email: string;
  phone: string;
  city: string;
  avatarUrl: string;
  createdAt: string;
}

export interface StaffPortalActivationStatus {
  portal: StaffPortalRole;
  readyWithoutDbChanges: false;
  requiredDatabaseContracts: readonly string[];
}

export const STAFF_ACTIVATION_BLOCKERS: Readonly<
  Record<StaffPortalRole, StaffPortalActivationStatus>
> = {
  manufacturer: {
    portal: 'manufacturer',
    readyWithoutDbChanges: false,
    requiredDatabaseContracts: [
      "public.photo_staff.role column check (role in ('admin', 'manufacturer')) + profile columns (name, email, phone, city, avatar_url, created_at)",
      "photography_private.has_staff_role(required_role text) + Admin-only guards on Admin mutations inside photography_private.operation",
      'public.photo_orders.manufacturer_id assignment column + manufacturer-scoped RLS on orders, items, history, and Storage downloads',
      'public.photo_orders.stage 0..8, order_number, payment_status, photo_order_history audit columns, and operation() revert action',
      'public.photo_order_items Drive/combo/multi-photo extensions + public.photo_order_item_photos',
      'Reconciled public.photo_catalogue + variant/combo stock keys and public.photo_support Resolved status + order_id',
    ],
  },
  admin: {
    portal: 'admin',
    readyWithoutDbChanges: false,
    requiredDatabaseContracts: [
      "public.photo_staff.role column check (role in ('admin', 'manufacturer')) + profile columns + admin policy on photo_staff",
      "photography_private.has_staff_role('admin') enforced on review_application, set_ambassador, set_customer, publish_review, payment settlement, manufacturer assignment, and catalogue edits",
      'public.photo_orders.manufacturer_id, order_number, payment_status, payment_confirmed_at, target stage 0..8 (current DB 0..7), and revert history columns',
      'public.photo_ambassadors extended profile fields (college, pincode, social, bio, tier, nullable application_id) + public.photo_applications college/pincode',
      'Ambassador payout settlement table & atomic FOR UPDATE payout settlement RPC (exact table name pending database-team decision)',
      'Campus posts, post notification targets, and append-only Admin activity log tables (exact table names pending database-team decision)',
    ],
  },
};

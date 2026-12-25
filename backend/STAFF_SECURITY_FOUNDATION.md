# Shared Staff Security Foundation (`STAFF_SECURITY_FOUNDATION.md`)

**Project:** Mindful Photography Backend (`D:\memories\photography\backend`)
**Phase:** Phase 7.1 â€” Shared Staff Security Foundation
**Purpose:** Establish verified authentication, strict RBAC boundaries, and strongly typed DTO/API contracts for the **Manufacturer** and **Admin** portals without assuming unmodeled staff roles or bypassing PostgreSQL RLS.

---

## 1. Authentication & Request-Scoped RLS Architecture

Every protected staff endpoint follows a four-stage fail-closed pipeline:

1. **JWT Verification (`src/middleware/authenticate.ts`)**
   - Rejects missing or malformed `Authorization: Bearer <token>` headers with `401 UNAUTHORIZED` before any upstream Supabase call.
   - Verifies the token directly with Supabase Auth (`supabaseClient.auth.getUser(token)`). Transport errors return `503 SERVICE_UNAVAILABLE`; invalid/expired tokens or missing users return `401 UNAUTHORIZED`.
   - Never trusts client headers, decoded unverified JWT claims, or `sessionStorage`/`localStorage` flags.
2. **Request-Scoped Supabase Client (`src/config/supabase.ts`)**
   - Created **only after** `auth.getUser(token)` succeeds (`createRequestScopedSupabaseClient`).
   - Uses `SUPABASE_PUBLISHABLE_KEY` + global `Authorization: Bearer <verified-jwt>` header with `persistSession: false`, `autoRefreshToken: false`, `detectSessionInUrl: false`.
   - Never uses `SUPABASE_SERVICE_ROLE_KEY`; every PostgREST query, RPC, and Storage call runs under the caller's PostgreSQL RLS session.
3. **Database Access Context Resolution (`src/repositories/access.repository.ts`, `src/services/access.service.ts`)**
   - Queries `photo_staff`, `photo_profiles`, and `photo_ambassadors` under `req.supabase` with explicit equality filters and defensive user-ID checks.
   - Inactive `photo_staff` (`active = false`) throws `403 ACCOUNT_INACTIVE`.
   - Active `photo_staff` (`active = true`) intentionally returns `null` rather than guessing `'admin'` vs `'manufacturer'` until `public.photo_staff.role` exists in the database.
   - `photo_ambassadors` resolves strictly as `'ambassador'`; remaining active profiles resolve as `'customer'`.
4. **Role & Active Enforcement (`src/middleware/authorize.ts`, `requireRole`)**
   - Unauthenticated (`!req.user || !req.supabase`) -> `401 UNAUTHORIZED`.
   - Missing/invalid `VerifiedAccessContext` (including unseparated `photo_staff` returning `null`) -> `403 FORBIDDEN`.
   - Deactivated account (`active === false`) -> `403 ACCOUNT_INACTIVE`.
   - Mismatched role (`customer`, `ambassador`, or `manufacturer` hitting `admin` or vice versa) -> `403 INSUFFICIENT_PERMISSIONS`.

---

## 2. Verified Security Boundaries

- Unauthenticated and unverified-JWT requests always fail with `401` and never instantiate a request-scoped Supabase client.
- Inactive staff always fail with `403 ACCOUNT_INACTIVE` across both `/api/v1/auth/*` and `requireRole`.
- Active `photo_staff` rows without a DB `role` column always fail closed (`403 FORBIDDEN`) on `requireRole('manufacturer')` and `requireRole('admin')`.
- Customers and Ambassadors are blocked (`403 INSUFFICIENT_PERMISSIONS`) from Manufacturer and Admin routes.
- Manufacturer and Admin roles are strictly disjoint (`PORTAL_ROLES`, `STAFF_PORTAL_ROLES`, `isStaffPortalRole`) and never inferable from generic staff membership.
- Zero placeholder `/api/v1/manufacturer/*` or `/api/v1/admin/*` endpoints are mounted while DB role separation is pending.
- All existing Customer (`/api/v1/customers/*`, `/api/v1/orders/*`, `/api/v1/cart/*`, `/api/v1/uploads/*`, `/api/v1/reviews`, `/api/v1/support/*`) and Ambassador (`/api/v1/ambassadors/*`, `/api/v1/ambassador-applications/*`) endpoints remain unchanged.

---

## 3. Typed Portal Contracts (`src/types/`)

- **Shared Staff Context:** [src/types/staff.ts](src/types/staff.ts) (`StaffPortalRole`, `isStaffPortalRole`, `VerifiedStaffAccessContext`, `SharedStaffProfileDto`, `STAFF_ACTIVATION_BLOCKERS`).
- **Manufacturer Portal DTOs & Route Map:** [src/types/manufacturer.ts](src/types/manufacturer.ts) (`ManufacturerProfileDto`, `ManufacturerDashboardSummaryDto`, `ManufacturerOrderSummaryDto`, `ManufacturerOrderDetailDto`, stage advance/revert DTOs, order photo signed-URL DTOs, product pause/stock/history DTOs, support ticket DTOs).
- **Admin Portal DTOs & Route Map:** [src/types/admin.ts](src/types/admin.ts) (`AdminProfileDto`, `AdminDashboardSummaryDto`, customer/manufacturer/ambassador management DTOs, application review & college assignment DTOs, order assignment/stage/payment DTOs, payout settlement DTOs, campus post & activity history DTOs).

---

## 4. Database Contracts Required Before Activating Staff Portals

### Shared Prerequisite (Unlocks Staff RBAC)
1. **`public.photo_staff`**: Add `role text not null default 'manufacturer' check (role in ('admin', 'manufacturer'))`, `name`, `email`, `phone`, `city`, `avatar_url`, `created_at`; add RLS allowing Admin directory management (`admin`) while restricting Manufacturers to their own row (`own_staff`).
2. **`photography_private.has_staff_role(required_role text)`**: Database helper checking `user_id = auth.uid() AND active AND role = required_role`.
3. **`photography_private.operation` Hardening**: Gate Admin-only actions (`review_application`, `set_ambassador`, `set_customer`, `publish_review`, payment confirm/refund, manufacturer assignment, payout settlement, catalogue edits) strictly behind `has_staff_role('admin')` rather than generic `staff()`.

### Additional Manufacturer Portal Prerequisites
- `public.photo_orders.manufacturer_id` + RLS/RPC enforcement limiting Manufacturer reads, stage transitions, and Storage photo downloads (`photo_download_scoped`) strictly to assigned orders (`manufacturer_id = auth.uid()`).
- `public.photo_orders.order_number`, `payment_status`, stage expansion `0..8` (`7 = Delivery`, `8 = Delivered` â€” note: current production DB is `0..7` where `7 = Delivered`), `photo_order_history` audit columns (`reason`, `actor_role`, `changed_by`), and `operation()` single-step `'revert'` action (mandatory `reason`, locked on `Delivered`).
- `public.photo_order_items` Drive/combo/multi-photo fields (order-item photo attachment table name pending database-team decision).
- Reconciled `public.photo_catalogue` (7 products + 10 combos / 31 tiers + variant/combo stock keys) and `public.photo_support` (`'Resolved'` status + `order_id`).

### Additional Admin Portal Prerequisites
- All Shared Staff + Order lifecycle prerequisites above.
- `public.photo_ambassadors` extensions (`college`, `pincode`, `social`, `bio`, `tier`, nullable `application_id`) + `public.photo_applications` (`college`, `pincode`, `is_custom_college`, `avatar_url`).
- Future payout settlement table & atomic `FOR UPDATE` balance-locked payout settlement RPCs (`has_staff_role('admin')`) â€” *exact table name (e.g. `photo_payouts` vs `photo_ambassador_payouts`) pending database-team decision*.
- Future campus posts, post notification targets, and append-only Admin activity log tables â€” *exact table names (e.g. `photo_posts`, `photo_post_targets`/`photo_post_notifications`, `photo_admin_histories`/`photo_admin_activity`) pending database-team decision*.
- Controlled Admin provisioning workflow for creating Manufacturer & Ambassador Auth accounts without client-side passwords.
- Shared fail-closed readiness defaults (`DEFAULT_STAFF_DATABASE_GATES` in `src/types/staff.ts`, all `false`) and default `'0-7'` DB stage configuration (`DEFAULT_ORDER_STAGE_RUNTIME_CONFIG` in `src/utils/rowNormalization.ts`).

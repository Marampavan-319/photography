> Historical reference from Karthi backend. Do not use any Ganesh project configuration here. Integrated Pavan runtime uses Mindful-Photography-Testing (Pavan account), with V2 gateway routes; Ganesh remains read-only. See PAVAN_INTEGRATION.md.

﻿# Mindful Photography â€” Consolidated Database Requirements & Integration Handoff (`DATABASE_TEAM_HANDOFF.md`)

**Project:** `D:\memories\photography` (`branch: karthi`)
**Backend:** `D:\memories\photography\backend` (Phases 7.1â€“7.8 complete; **38 test files / 313 tests passing**)
**Supabase Reference:** `mgdvudcaqrdccatienmn` (PostgreSQL `17.12`)
**Verification Basis:** Pulled baseline migrations (`20261214044209`, `20261214044421`, `20261214044517`), backend source/tests, and prior read-only live database inspection reports (`DATABASE_GAP_ANALYSIS.md`, `API_DATABASE_CONTRACT.md`, `PHASE_7_8_FINAL_AUDIT.md`).

> **Classification Legend (Strictly Applied Throughout):**
> - **[Verified existing]** â€” Confirmed present in pulled production migrations / live DB inspection.
> - **[Required modification]** â€” Existing database table, column, constraint, grant, policy, or RPC that must be altered.
> - **[Proposed new object]** â€” New table, column, index, function, or policy not yet present in Supabase.
> - **[Pending confirmation]** â€” Design or canonical naming decision requiring database-team confirmation before backend wiring.

---

## 1. Executive Summary

The Mindful Photography Express + TypeScript backend has completed all backend-only development and security hardening (Phases 1â€“7.8) **without using `service_role`, bypassing RLS, or modifying the database**.

- **Ready today on current DB:** Authentication (register/login/logout/password reset/password update), Public Catalogue reads, Customer Profile (`GET`/`PATCH`), Customer State (wishlist/addresses), Saved Cart (`GET`/`PUT`), Orders Read (`GET`), Photo Uploads & Unattached Deletion (`photo-order-images`), Reviews (`GET`/`POST`), Support (`GET`/`POST`), Ambassador Applications & Profile/Referrals.
- **Blocked on Database Work:**
  1. **Staff Role Separation (`admin` vs `manufacturer`):** `public.photo_staff` currently has only `(user_id, active)` with no `role` column, and `photography_private.staff()` / `photography_private.operation()` grant all staff permissions uniformly.
  2. **Customer Checkout Contract Parity:** `photography_private.checkout` / `checkout_referred` only support 1 uploaded `photo_path` per item, flat `photo_catalogue.price`, and stage `0..7` â€” whereas the frontend requires multi-photo items, Google Drive links, combo tier pricing, size/photo-count variants, and `payment_method` / `payment_status`.
  3. **Manufacturer Fulfillment Isolation:** `photo_orders` lacks `manufacturer_id`, `order_number`, stage `0..8` (if adopted), `'revert'` transitions, and manufacturer-scoped RLS/Storage policies.
  4. **Ambassador Direct Creation & Payouts:** `photo_ambassadors.application_id` is currently `NOT NULL` (blocking direct admin creation without an application), and payout/commission persistence tables do not exist yet.
  5. **Admin Operations & Audit Ledger:** Admin payment confirmation/refunds, review moderation (`Admin`-only), campus posts, notifications, and immutable audit history tables/RPCs do not exist yet.

---

## 2. Current Verified Database State

### 2.1 Public Tables (`14` `[Verified existing]`)
1. `public.photo_profiles` (`id`, `email`, `name`, `phone`, `city`, `active`, `created_at`) â€” `SELECT` + column-scoped `UPDATE(name, phone, city)` granted to `authenticated`.
2. `public.photo_staff` (`user_id`, `active`) â€” `SELECT` own row only; **no `role`, `name`, `email`, `phone`, `city`, `address`, `avatar_url`, or `created_at`**.
3. `public.photo_catalogue` (`id`, `details jsonb`, `price`, `stock`, `published`, `paused`) â€” Contains `10` older rows (`243` total stock); **0 of the 7 frontend products and 0 of the 10 combos (31 tiers)** exist in live DB.
4. `public.photo_customer_state` (`user_id`, `wishlist text[]`, `addresses jsonb <= 30`).
5. `public.photo_saved_cart` (`user_id`, `lines jsonb` check `<= 20`, `updated_at`).
6. `public.photo_orders` (`id`, `customer_id`, `request_id`, `created_at`, `customer_name`, `customer_email`, `customer_phone`, `delivery_address`, `delivery_notes`, `stage smallint check (0..7)`, `subtotal`, `gst`, `payment_method` default `'Demo (no payment collected)'`). Currently `0` rows.
7. `public.photo_order_items` (`id`, `order_id`, `product_id`, `snapshot`, `qty 1..99`, `price`, `options`, `photo_path text not null unique`).
8. `public.photo_order_history` (`id`, `order_id`, `stage check (0..7)`, `changed_at`). Currently `0` rows.
9. `public.photo_applications` (`id`, `customer_id`, `full_name`, `phone`, `social`, `reason`, `experience`, `status in ('Pending','Approved','Rejected')`, `created_at`, `reviewed_at`, `review_notes`, partial unique `photo_one_open_application`).
10. `public.photo_ambassadors` (`user_id`, `application_id uuid not null unique`, `referral_code unique`, `active`, `created_at`).
11. `public.photo_referral_orders` (`order_id`, `ambassador_id`, `created_at`).
12. `public.photo_support` (`id`, `user_id`, `subject`, `message`, `status in ('Received','In Review')`, `created_at`).
13. `public.photo_reviews` (`id`, `user_id`, `product_id`, `author`, `rating 1..5`, `comment`, `published`, `created_at`, `unique(user_id, product_id)`).
14. `public.photo_stock_history` (`id`, `product_id`, `delta`, `stock_after`, `reason`, `created_at`).

### 2.2 Storage & Functions (`[Verified existing]`)
- **Bucket:** `photo-order-images` (private, `5 MB` max, `image/jpeg`, `image/png`, `image/webp`); policies `photo_upload_own`, `photo_download_scoped`, `photo_unattached_remove`.
- **Auth Trigger:** `photo_profile_after_signup` -> `photography_private.create_profile()`.
- **Private Helpers & RPCs:** `photography_private.staff()`, `photography_private.active_customer()`, `photography_private.checkout` / `checkout_referred` (+ `public.photo_checkout` wrappers), `photography_private.operation` (+ `public.photo_staff_operation`), `photography_private.review` (+ `public.photo_submit_review`), `photography_private.review_queue` (+ `public.photo_review_queue`).
- **Security Advisor Open Items:** Missing covering FK indexes on `photo_order_items.product_id`, `photo_reviews.product_id`, `photo_stock_history.product_id`; `PUBLIC` `EXECUTE` ACL on `public.rls_auto_enable()`; Leaked-Password Protection disabled in Supabase Auth.

---

## 3. Current Backend Capabilities

- **Mounted Live Routes (`/api/v1` in [src/routes/index.ts](file:///D:/memories/photography/backend/src/routes/index.ts)):**
  - `GET /`, `GET /api/v1/health`
  - `POST /auth/register`, `/auth/login`, `/auth/logout`, `/auth/forgot-password`, `GET /auth/me`, `PATCH /auth/password`
  - `GET /catalogue`, `GET /catalogue/:id`
  - `GET`/`PATCH /customers/me`, `GET`/`PUT /customers/me/state`
  - `GET`/`PUT /cart` (maps `items` <-> DB `lines`, supports `googleDriveLink` & `submissionType`)
  - `GET /orders`, `GET /orders/:id`, `GET /orders/:id/history`
  - `POST /uploads/photos`, `POST /uploads/photos/signed-urls`, `DELETE /uploads/photos`
  - `GET`/`POST /reviews`, `GET`/`POST /support`
  - `GET /ambassador-applications/me`, `POST /ambassador-applications`, `GET /notifications`
  - `GET`/`PATCH /ambassadors/me`, `GET /ambassadors/me/referrals`
- **Prepared Internal Services (Unmounted & Gated `false`):**
  - **Shared Security:** `resolveVerifiedAccessContext` ([access.service.ts](file:///D:/memories/photography/backend/src/services/access.service.ts)) fails closed (`null` -> `403`) for active `photo_staff` until `photo_staff.role` exists; `DEFAULT_STAFF_DATABASE_GATES` ([staff.ts](file:///D:/memories/photography/backend/src/types/staff.ts)) freezes all privileged flags to `false`.
  - **Manufacturer ([manufacturer.service.ts](file:///D:/memories/photography/backend/src/services/manufacturer.service.ts)):** `fetchManufacturerProfile`, `fetchManufacturerDashboardSummary`, `fetchManufacturerOrders`, `fetchManufacturerOrderDetail`, `transitionManufacturerOrderStage`, `authorizeAndSignManufacturerOrderPhotos`, `fetchManufacturerCatalogue`, `fetchManufacturerStockHistory`, `applyManufacturerProductPause`, `applyManufacturerStockAdjustment`, `fetchManufacturerSupportTickets`, `markManufacturerSupportTicketInReview`.
  - **Admin ([admin.service.ts](file:///D:/memories/photography/backend/src/services/admin.service.ts)):** `getAdminProfile`, `updateAdminProfile`, `getAdminDashboardSummary`, Customer/Ambassador/Manufacturer directory & status management (with self-deactivation prevention), `reviewAmbassadorApplication`, `assignAmbassadorCollege`, `assignOrderToManufacturer`, `transitionAdminOrderStage`, `recordAdminOrderPayment`, `createAdminOrderPhotoSignedUrls`, `getAdminPaymentsOverview`, `listAdminPayouts`, `settleAmbassadorPayout`, Catalogue/Combo/Stock management, `listAdminPosts`, `createAdminPost`, `listAdminHistories`, `listAdminPendingReviews`, `moderateAdminReview`, `listAdminNotifications`, `createAdminNotification`.
  - **Explicit Stage Safety ([rowNormalization.ts](file:///D:/memories/photography/backend/src/utils/rowNormalization.ts)):** Defaults to `'0-7'` DB mode (`7 = Delivered`); rejects `'0-8'` unless `stage8ContractVerified: true`.

---

## 4. Portal-by-Portal Database Requirements

### 4.1 Customer Portal Requirements
1. **Auth & Profile:**
   - `[Verified existing]` `photo_profile_after_signup` populates `id, email, name, phone` on signup; `SELECT` + `UPDATE(name, phone, city)` granted.
   - `[Required modification]` Add `avatar_url text not null default ''` on `photo_profiles` (if profile photo persistence is required) and include `avatar_url` in column-scoped `UPDATE` grant; enable Supabase Auth Leaked-Password Protection (HIBP).
2. **Product Catalogue & Variants / Combos:**
   - `[Required modification]` Reconcile `public.photo_catalogue` with the **7 frontend products** (`mp-albums-01`, `mp-frames-01`, `mp-calendars-01`, `mp-polaroids-01`, `mp-mini-01`, `mp-journal-01`, plus 7th item) and **10 combo collections (31 tier options)** (`â‚¹449â€“â‚¹5,199`). Unpublish (`published = false`) the 10 legacy demo rows rather than deleting if FK integrity must be preserved.
   - `[Proposed new object]` / `[Pending confirmation]` Variant pricing (`sizeOptions`, `photoCountPrices`) and per-variant/per-combo-tier stock & pause keys (either structured JSONB schema inside `photo_catalogue.details` validated by RPC or a dedicated variant/combo SKU table).
3. **Cart Persistence:**
   - `[Verified existing]` `photo_saved_cart.lines` (`<= 20` elements).
   - `[Required modification]` Frontend `cart.schema.ts` allows up to 50 cart lines; confirm whether `photo_saved_cart` constraint should stay `20` or expand to `50`.
4. **Checkout RPC vs Frontend Mismatch (`[Required modification]` â€” Critical Contract Gap):**
   - **Current `photography_private.checkout` / `checkout_referred`:**
     - Requires every line item to provide **one** `photo_path` (`text not null unique`) present in `storage.objects` (`photo-order-images`).
     - Rejects Google Drive links, rejects items with `0` or `>1` uploaded Storage paths, computes `product.price * qty` from flat `photo_catalogue.price` (ignoring `sizeOptions`, `photoCountPrices`, and combo tiers), calculates `round(sub * 0.12)` GST, and sets `payment_method = 'Demo (no payment collected)'`.
   - **Required Frontend Checkout Contract:**
     - **Multiple uploaded photos per item:** e.g. Frames (`1..6` files) and Combo groups with multiple photo slots (`photoPaths[]`). `photo_order_items.photo_path` cannot remain `NOT NULL UNIQUE` for Drive-only or multi-photo items.
     - **Google Drive link support:** Albums, Polaroids, Journal Books, Mini Albums, and Combo album tiers submit a validated `drive.google.com` URL (`google_drive_link`, `submission_type in ('upload', 'drive')`) with zero Storage files.
     - **Combo & Variant Pricing:** Server/SQL checkout must look up authoritative variant/combo tier unit prices from `photo_catalogue` (never trusting client-submitted unit prices, subtotals, or GST).
     - **Order Number & Payment Tracking:** Persist `order_number`, `payment_method` (`upi`, `card`, etc.), `payment_status` (`Pending | Confirmed | Failed | Refunded`), `payment_confirmed_at`, and `gateway_reference`.
     - **Idempotency:** Preserve `UNIQUE (customer_id, request_id)` and idempotent return of existing `order_id`.
     - **Optional Post-Checkout Cart Clear:** Either clear `photo_saved_cart` inside checkout RPC or keep explicit client `PUT /cart` sync.
5. **Order History & Stage Tracking:**
   - `[Required modification]` Align stage range (`0..7` vs `0..8`; see Section 6), add `order_number`, `payment_status`, `manufacturer_id`, and `photo_order_history` (`reason`, `actor_role`, `changed_by`).
6. **Reviews & Moderation:**
   - `[Verified existing]` `photo_submit_review` inserts unpublished review after checking delivered order.
   - `[Required modification]` Update `photography_private.review` delivered-stage check if orders move from stage `7` to `8` (`o.stage = 8` when `0..8` is enabled).
7. **Support Requests:**
   - `[Verified existing]` `photo_support` (`Received | In Review`).
   - `[Required modification]` Add `'Resolved'` to `photo_support.status` check constraint and optional `order_id uuid references photo_orders(id)` if linked to orders.
8. **Secure Photo Storage:**
   - `[Verified existing]` Private bucket `photo-order-images` (`5 MB`, JPEG/PNG/WebP), `photo_upload_own`, `photo_unattached_remove`.
   - `[Required modification]` Update `photo_unattached_remove` and `findAttachedOrderPhotoPaths` logic if multi-photo items move paths to an item-photos table so attached photos can never be deleted after checkout.

### 4.2 Ambassador Portal Requirements
1. **Profile & Activation:**
   - `[Verified existing]` `photo_ambassadors` (`user_id`, `application_id`, `referral_code`, `active`, `created_at`).
   - `[Required modification]` Add `college`, `pincode`, `social`, `bio`, `tier` (or join cleanly from `photo_profiles` + `photo_applications`).
2. **Application Review & Approval:**
   - `[Required modification]` Add `college`, `pincode` (6-digit check), `is_custom_college`, `avatar_url`, and `reviewed_by uuid` to `photo_applications`; restrict approval/rejection RPCs to `has_staff_role('admin')`.
3. **Impact of `photo_ambassadors.application_id NOT NULL` (`[Required modification]`):**
   - Currently `application_id uuid not null unique references public.photo_applications` ([20261214044209_mindful_photography.sql](file:///D:/memories/photography/backend/supabase/migrations/20261214044209_mindful_photography.sql#L57)).
   - **Impact:** Admin direct ambassador creation (`createAdminAmbassador`) **cannot succeed** without either altering `application_id` to `NULL`able (with a partial unique index `WHERE application_id IS NOT NULL`) OR creating an approved application record atomically inside an Admin provisioning RPC.
4. **Referral Code & Customer Attribution:**
   - `[Verified existing]` `MP-<32 hex>` regex in `checkout_referred`, prevents self-referral (`a.user_id <> uid`), checks `a.active and p.active`.
   - `[Pending confirmation]` Frontend referral codes from legacy/custom flows vs `MP-[A-F0-9]{32}` format; confirm whether case-insensitive normalization (`upper(trim(p_ref))`) should be applied in SQL.
5. **Referral Order Visibility & Commission Persistence:**
   - `[Verified existing]` `photo_referral_orders` (`order_id`, `ambassador_id`, `created_at`).
   - `[Required modification]` Ambassadors need safe order summary visibility (non-PII order status, stage, `subtotal + gst`, `payment_status`) for referred orders so dashboard KPIs and 2% commission ledgers can be computed server-side (`Earned` only when `payment_status = 'Confirmed'` and `stage = Delivered`; `Reversed` when `Refunded`/`Failed`).
6. **Payout Records & Settlement:**
   - `[Proposed new object]` Payout table (`photo_payouts` vs `photo_ambassador_payouts` â€” `[Pending confirmation]`) + RPC for Ambassador payout request (`amount <= available_balance`, atomic lock) and Admin payout settlement.
7. **Ambassador Notifications & Showcase Posts:**
   - `[Proposed new object]` Campus posts + ambassador post notification targets (`[Pending confirmation]` on table names) + RLS allowing Ambassadors to read published posts targeting their `college` / `ambassador_id` and update their own `read`/`read_at`.

### 4.3 Manufacturer Portal Requirements
1. **Why Generic `staff()` Authorization Is Insufficient (`[Required modification]`):**
   - Today `photography_private.staff()` returns `true` for **any** row in `photo_staff`. That allows a Manufacturer account to read **all** orders across all manufacturers, read **all** customer photos in `photo-order-images`, and call Admin-only actions (`review_application`, `set_ambassador`, `set_customer`, `publish_review`) directly in PostgreSQL!
   - **Required fix:** Explicit `photo_staff.role = 'manufacturer'` check via `photography_private.has_staff_role('manufacturer')` + row-level assignment isolation.
2. **Manufacturer Profile Fields:** `[Required modification]` `name`, `email`, `phone`, `city`, `avatar_url`, `created_at` on `photo_staff` (no `photo_manufacturers` table should be invented unless DB team explicitly prefers a separate table).
3. **Order Assignment & Scoped Reads:** `[Required modification]` Add `photo_orders.manufacturer_id uuid references public.photo_staff(user_id)` + index; scope Manufacturer `SELECT` RLS on `photo_orders`, `photo_order_items`, and `photo_order_history` strictly to `manufacturer_id = auth.uid()`.
4. **Customer Fulfillment Info:** Manufacturer DTOs expose only `customerName`, `deliveryAddress`, `deliveryNotes` (stripping email/phone/customer_id at service/mapper layer; optionally consider a view or column projection in DB).
5. **Production Stage Transitions:** `[Required modification]` Add `'revert'` action to stage transition RPC requiring non-empty `reason`, enforcing `expected_stage` optimistic match, locking `Delivered` orders against revert/advance, verifying `manufacturer_id = auth.uid()`, and recording `reason`, `actor_role = 'manufacturer'`, `changed_by = auth.uid()` in `photo_order_history`.
6. **Order Photo Access:** `[Required modification]` Update `storage.objects` `photo_download_scoped` policy so Manufacturer (`has_staff_role('manufacturer')`) can sign/download **only** paths attached to orders where `o.manufacturer_id = auth.uid()`.
7. **Inventory, Stock History & Support:** `[Required modification]` Scope `pause` & `stock` RPCs to verified staff (`has_staff_role('manufacturer') OR has_staff_role('admin')`); add `actor`, `actor_id`, `variant_key` to `photo_stock_history`; add `'Resolved'` + `order_id` to `photo_support` if Manufacturer resolves tickets.

### 4.4 Admin Portal Requirements
| Admin Capability | Existing DB Support | Missing / Required DB Work |
|---|---|---|
| **Role & Profile** | `photo_staff (user_id, active)` `[Verified existing]` | `role = 'admin'`, profile columns (`name, email, phone, address, avatar_url, created_at`), `has_staff_role('admin')`, Admin RLS `[Required modification]` |
| **Dashboard Aggregates** | Partial counts from base tables | `payment_status`, `manufacturer_id`, payout & audit tables `[Required modification]` / `[Proposed new object]` |
| **Customer Mgmt** | `photo_profiles`, `set_customer` RPC `[Verified existing]` | Restrict `set_customer` to `has_staff_role('admin')` + prevent self-deactivation (`target <> auth.uid()`) `[Required modification]` |
| **Ambassador Mgmt & App Review** | `photo_applications`, `photo_ambassadors`, `review_application`, `set_ambassador` `[Verified existing]` | Restrict RPCs to `has_staff_role('admin')`, `college`/`pincode`/`reviewed_by`, nullable `application_id`, Auth provisioning RPC `[Required modification]` |
| **Manufacturer Mgmt** | None (`photo_staff` read own only) | Admin directory RLS on `photo_staff`, Auth provisioning/status RPC `[Required modification]` / `[Proposed new object]` |
| **Order Assignment & Stages** | `advance` RPC (`staff()`, `0..7`) | `manufacturer_id` assignment RPC (`role='manufacturer' AND active`), `'revert'` RPC, `has_staff_role('admin')` `[Required modification]` |
| **Payments & Refunds** | None (`payment_method` text only) | `payment_status`, `payment_confirmed_at`, `gateway_reference` + transactional confirm/refund RPC `[Required modification]` / `[Proposed new object]` |
| **Commissions & Payouts** | `photo_referral_orders` `[Verified existing]` | Payout table + transactional `FOR UPDATE` settlement RPC recomputing 2% earned balance `[Proposed new object]` |
| **Catalogue / Combos / Stock** | `pause`, `stock` (`staff()`) | Restrict to `has_staff_role`, Admin product/combo edit RPC, variant stock keys, `photo_stock_history` attribution `[Required modification]` |
| **Review Moderation** | `review_queue()`, `publish_review` (`staff()`) | **Must NOT stay generic `staff()`!** Restrict to `has_staff_role('admin')`, add reject review RPC with `reason` & `moderated_by` `[Required modification]` |
| **Campus Posts & Notifications** | None | Posts, post targets, and Admin notifications tables + RLS + RPCs `[Proposed new object]` `[Pending confirmation]` |
| **Admin Audit History** | None | Append-only audit log table + automatic RPC audit inserts + Admin-only `SELECT` RLS `[Proposed new object]` `[Pending confirmation]` |

---

## 5. Shared Security Architecture

1. **Verified Staff Role Model (`[Required modification]`):**
   - `photo_staff.role text not null default 'manufacturer' check (role in ('admin', 'manufacturer'))`
   - `photography_private.has_staff_role(required_role text)` checking `EXISTS (SELECT 1 FROM public.photo_staff WHERE user_id = auth.uid() AND active = true AND role = required_role)`.
   - Zero routes or mutations may rely on generic `photography_private.staff()` for Admin-only or unassigned Manufacturer data.
2. **Row-Level Isolation Matrix (`[Required modification]`):**
   - **Customer:** `customer_id = auth.uid() AND photography_private.active_customer()`.
   - **Ambassador:** `ambassador_id = auth.uid() AND photography_private.active_customer() AND EXISTS (photo_ambassadors active)`.
   - **Manufacturer:** `has_staff_role('manufacturer')` AND (for orders/items/history/Storage) `photo_orders.manufacturer_id = auth.uid()`.
   - **Admin:** `has_staff_role('admin')` across management views and Admin RPCs.
3. **Server-Derived Actor Identity (`[Required modification]`):**
   - Every RPC and trigger (`reviewed_by`, `assigned_by`, `changed_by`, `actor_id`, `processed_by`, `moderated_by`, `created_by`) must use `auth.uid()` inside PostgreSQL â€” **never** accept actor IDs from JSON payloads.
4. **Transactional Financial & State-Machine Safeguards (`[Proposed new object]`):**
   - Payout settlement RPC must `SELECT ... FOR UPDATE` on the payout row and ambassador's earned ledger inside a single transaction, verify `status = 'Requested'`, verify `amount <= (earned - paid)`, and update `WHERE status = 'Requested'`.
   - Payment confirm/refund RPC must `SELECT ... FOR UPDATE` on `photo_orders`, enforce `Pending -> Confirmed` and `Confirmed -> Refunded`, and log audit history atomically.
   - Stage transition RPC must lock `photo_orders` row, verify `stage = expected_stage`, enforce `Delivered` lock, and insert `photo_order_history` atomically.
   - Checkout RPC must preserve `UNIQUE (customer_id, request_id)` idempotency and compute all prices/discounts/GST exclusively from `photo_catalogue`.
5. **No `service_role` Shortcut (`Mandatory`):**
   - Backend uses `SUPABASE_PUBLISHABLE_KEY` + user JWT (`req.supabase`) exclusively. Do **not** introduce `service_role` or RLS-disabling workarounds in Express or Edge functions.

---

## 6. Existing Schema Gaps & Order Stage Compatibility

### Current Database Contract (`0â€“7`) vs Target Frontend Contract (`0â€“8`)
| Stage Index | Current DB (`0â€“7`) | Target Frontend (`0â€“8`) |
|---|---|---|
| `0..6` | `Order Placed` .. `Dispatch` | `Order Placed` .. `Dispatch` |
| `7` | **`Delivered`** *(review-eligible, locked)* | **`Delivery`** *(in transit)* |
| `8` | *(Not permitted by `check (stage between 0 and 7)`)* | **`Delivered`** *(review-eligible, locked)* |

- **Current DB Compatibility:** `orders.repository.ts`, `manufacturerDomain.ts`, `manufacturer.service.ts`, and `admin.service.ts` all default strictly to `'0-7'` mode (`stage 7 = Delivered`, advance past `7` and revert at `7` blocked).
- **Migration Path:** Because `photo_orders` and `photo_order_history` currently contain `0` rows in production (`DATABASE_GAP_ANALYSIS.md`), updating constraints to `between 0 and 8`, updating `photography_private.review` to `o.stage = 8`, and updating `operation()` to cap at `8` has zero legacy row-shift risk.
- **Activation Rule:** Backend `'0-8'` mode (`stage8ContractVerified: true`) **must remain disabled** until all 4 stage-7 constraints/RPCs in PostgreSQL are updated and verified.

---

## 7. Proposed Database Objects & Unresolved Naming Decisions

> **Unresolved Naming Conflicts (`[Pending confirmation]`):** Earlier backend docs (`STAFF_SECURITY_FOUNDATION.md`, `staff.ts`, `API_DATABASE_CONTRACT.md`) and readiness matrices (`ADMIN_READINESS_MATRIX.md`) use differing candidate names for uncreated tables. **The database teammate must confirm canonical names:**
> - **Payouts:** `public.photo_ambassador_payouts` vs `public.photo_payouts`
> - **Campus Posts:** `public.photo_posts` *(consistent, uncreated)*
> - **Post / Admin Notifications:** `public.photo_post_notifications` vs `public.photo_post_targets` (plus Admin notification store if separate)
> - **Admin Audit History:** `public.photo_admin_activity` vs `public.photo_admin_histories`
> - **Multi-Photo Order Items:** `public.photo_order_item_photos` vs JSONB array/child column on `photo_order_items`

| Object | Status | Purpose & Portal/Workflow | Backend Dependency | Security Requirements |
|---|---|---|---|---|
| `public.photo_staff` (`role`, profile cols) | `[Required modification]` | Distinguish `admin` vs `manufacturer`; staff profile & directory | `access.repository.ts`, `ManufacturerProfileRepository`, `AdminManufacturersRepository`, `AdminProfileRepository` | Self-read for manufacturer; Admin-read/manage via `has_staff_role('admin')` |
| `photography_private.has_staff_role(text)` | `[Proposed new object]` | Verify `active = true AND role = required_role` for `auth.uid()` | All Admin & Manufacturer RLS + RPCs | `SECURITY DEFINER`, `search_path=''`, `GRANT EXECUTE` to `authenticated` |
| `photography_private.rls_auto_enable()` | `[Required modification]` | Move to `photography_private` & revoke `PUBLIC` `EXECUTE` | Security Advisor compliance | Keep `ensure_rls` event trigger active |
| `public.photo_profiles` (`avatar_url`, grant) | `[Required modification]` | Optional avatar + `UPDATE` column grant | `customer.repository.ts` | Own active profile edit only; Admin status toggle via RPC |
| `public.photo_catalogue` + variants/combos | `[Required modification]` | Reconcile 7 products + 10 combos (31 tiers) + stock keys | `catalogue.repository.ts`, `AdminCatalogueRepository`, `ManufacturerInventory*` | Public `published = true` read; staff/admin-only mutations |
| `public.photo_orders` (`manufacturer_id`, `order_number`, `payment_status`, `payment_confirmed_at`, `gateway_reference`, `stage 0..8`) | `[Required modification]` | Assignment, payment tracking, 9-stage lifecycle | `orders.repository.ts`, `ManufacturerOrdersRepository`, `AdminOrdersRepository` | Customer own; Manufacturer assigned only; Admin all; FK index on `manufacturer_id` |
| `public.photo_order_items` (`google_drive_link`, `submission_type`, `monogram`, `is_combo`, `combo_slug`, `combo_option_id`, nullable `photo_path`) + multi-photo storage ref | `[Required modification]` / `[Pending confirmation]` | Drive links, combo metadata, multi-photo uploads (`1..6`+) | `orders.repository.ts`, future checkout, `ManufacturerOrdersRepository`, `AdminOrdersRepository` | Inherit order ownership; protect multi-photo paths in Storage `photo_unattached_remove` & `photo_download_scoped` |
| `public.photo_order_history` (`reason`, `actor_role`, `changed_by`, `stage 0..8`) | `[Required modification]` | Audit trail for advance & revert with mandatory reason | `orders.repository.ts`, `ManufacturerOrdersRepository`, `AdminOrdersRepository` | Read scoped to order visibility; write only inside RPC |
| `public.photo_applications` (`college`, `pincode`, `is_custom_college`, `avatar_url`, `reviewed_by`) | `[Required modification]` | Capture college/pincode & audit reviewer | `applications.repository.ts`, `AdminAmbassadorsRepository` | Customer own; Admin review only (`has_staff_role('admin')`) |
| `public.photo_ambassadors` (nullable `application_id`, `college`, `pincode`, `social`, `bio`, `tier`) | `[Required modification]` | Direct Admin creation + Ambassador profile/college | `ambassadors.repository.ts`, `AdminAmbassadorsRepository` | Ambassador own; Admin manage via RPC |
| `public.photo_support` (`'Resolved'`, `order_id`) | `[Required modification]` | Support ticket resolution & order linking | `support.repository.ts`, `ManufacturerSupportRepository` | Customer own; Staff/Admin scoped update RPC |
| `public.photo_stock_history` (`actor`, `actor_id`, `variant_key`) | `[Required modification]` | Track who adjusted stock & which variant | `ManufacturerInventoryRepository`, `AdminCatalogueRepository` | Staff/Admin read; RPC-only insert |
| Missing FK Indexes (`photo_order_items`, `photo_reviews`, `photo_stock_history`, `photo_orders`) | `[Proposed new object]` | Eliminate seq scans & Security Advisor warnings | All order/review/stock queries | N/A |
| Payouts table (`photo_ambassador_payouts` / `photo_payouts`) `[Pending confirmation]` | `[Proposed new object]` | Ambassador payout requests & Admin settlement | `AdminPayoutsRepository`, future Ambassador payout API | Ambassador own read/request; Admin `FOR UPDATE` settlement RPC |
| Campus Posts & Notification tables (`photo_posts`, `photo_post_notifications` / `photo_post_targets`, Admin notifications) `[Pending confirmation]` | `[Proposed new object]` | Admin campus posts, notifications & Ambassador read receipts | `AdminGovernanceRepository`, `AdminNotificationsRepository` | Admin create/read; Ambassador read/mark-read for own college/targets |
| Admin Activity Ledger (`photo_admin_activity` / `photo_admin_histories`) `[Pending confirmation]` | `[Proposed new object]` | Immutable cross-portal audit log | `AdminGovernanceRepository` (`listHistories`) | Append-only via RPC/triggers; Admin-only `SELECT` |
| Hardened & New RPCs (`checkout*`, `operation`, stage advance/revert, assign manufacturer, payment confirm/refund, payout request/settle, review moderate, post/notification create, Admin user provisioning) | `[Required modification]` / `[Proposed new object]` | Atomic, role-checked, server-actor-derived mutations | All Admin, Manufacturer & Checkout repositories | `SECURITY DEFINER`, `search_path=''`, `has_staff_role(...)`, `FOR UPDATE`, `auth.uid()` actor |

---

## 8. Dependency-Aware Implementation Plan

1. **Priority 1 â€” Staff Role Separation & Security Hardening (Prerequisite for ALL staff work):**
   - Covering FK indexes, `rls_auto_enable()` hardening, HIBP Auth setting, `photo_staff.role` + profile columns, `has_staff_role`, and restricting existing `photography_private.operation` & `review_queue()` to verified roles.
   - *Why first:* Every Manufacturer and Admin endpoint is unsafe to expose while `staff()` cannot distinguish `admin` from `manufacturer`.
2. **Priority 2 â€” Customer Checkout, Catalogue Reconciliation & Order Schema:**
   - Reconcile `photo_catalogue` (7 products + 10 combos + variants), extend `photo_orders` / `photo_order_items` / `photo_order_history` (including decision on `0..8` stage range), update `checkout` / `checkout_referred`, and update Storage policies for multi-photo items.
   - *Why second:* Manufacturer fulfillment, Admin order/payment management, and Ambassador referral commissions all depend on the finalized `photo_orders` and `photo_order_items` schema.
3. **Priority 3 â€” Manufacturer Assignment & Production Workflows:**
   - `photo_orders.manufacturer_id` + index, Manufacturer-scoped RLS on orders/items/history/Storage, stage advance/revert RPC, inventory/stock attribution, and support `'Resolved'`.
4. **Priority 4 â€” Ambassador Referrals, Commissions & Payouts:**
   - Extend `photo_applications` & `photo_ambassadors` (including nullable `application_id`), add referral order summary visibility, create canonical payouts table + atomic `FOR UPDATE` request/settlement RPCs.
5. **Priority 5 â€” Admin Management, Review Moderation, Notifications & Activity History:**
   - Create canonical posts, notifications, and audit activity tables; add Admin payment confirm/refund RPC, Admin review publish/reject RPCs, catalogue/combo edit RPCs, and Admin staff/ambassador provisioning flow.
6. **Priority 6 â€” End-to-End DB Verification & Backend Wiring:**
   - Verify RLS & RPCs across all roles in staging, then implement concrete backend repositories, controllers, routes, and Supertest integration suites.

---

## 9. Acceptance Criteria (Testable Per Portal)

- **Shared Auth & RBAC:**
  - Unauthenticated requests (`no token` / `invalid JWT`) return `401`; inactive staff/customer/ambassador return `403 ACCOUNT_INACTIVE`.
  - Customer/Ambassador calling Manufacturer or Admin RPC/RLS returns `403` / SQL permission error; Manufacturer calling Admin RPC (`review_application`, `set_customer`, `set_ambassador`, `publish_review`, `settlePayout`, `recordOrderPayment`, `assignOrderManufacturer`) is rejected by PostgreSQL `has_staff_role('admin')`.
  - Caller-supplied `actor_id` / `changed_by` / `moderated_by` / `processed_by` in RPC payloads are ignored or rejected; DB always writes `auth.uid()`.
- **Customer Portal:**
  - Checkout computes price/GST server-side from `photo_catalogue` (ignoring client-tampered prices), supports single/multi-photo Storage paths AND `drive.google.com` links, enforces `UNIQUE (customer_id, request_id)` idempotency, rejects insufficient stock atomically, and blocks deletion of any attached Storage photo.
  - Customer A cannot read/modify Customer B's orders, cart, profile, support tickets, or Storage paths (`RLS + filter`).
  - Reviews require a `Delivered` order (`stage = 7` in `0-7`, or `stage = 8` once `0-8` is deployed) and hide `published = false` from public reads.
- **Ambassador Portal:**
  - Ambassador A cannot view Ambassador B's referrals, commissions, or payouts.
  - Payout request RPC locks rows (`FOR UPDATE`), blocks requests exceeding verified `Confirmed + Delivered` 2% earned balance minus `Paid/Requested` payouts, and blocks concurrent double-requests.
  - Self-referral at checkout is rejected; inactive ambassador referral codes do not attribute commissions.
- **Manufacturer Portal:**
  - Manufacturer A can read/transition/download Storage photos **only** for orders where `manufacturer_id = Manufacturer A` (foreign-assigned or unassigned orders return `403`/`404`).
  - Stage transitions reject stale `expected_stage` (`409`), require `reason` on revert, lock `Delivered` orders against advance or revert, and never expose customer email/phone/customer_id unnecessarily.
  - Negative stock adjustments require `reason` and cannot reduce `stock < 0`.
- **Admin Portal:**
  - Admin cannot deactivate their own account; order assignment rejects inactive or non-`manufacturer` targets.
  - Payment RPC enforces `Pending -> Confirmed -> Refunded` atomically; Payout settlement RPC enforces `Requested -> Paid` atomically with `amount <= settleableBalance` and `transactionReference`.
  - Review moderation publish/reject enforces `has_staff_role('admin')` and logs `moderated_by = auth.uid()`.

---

## 10. Unresolved Questions for the Database Teammate

1. **Canonical Table Names:** Which exact names should be standardized for:
   - Ambassador payouts (`photo_ambassador_payouts` vs `photo_payouts`)?
   - Post/Admin notifications (`photo_post_notifications` vs `photo_post_targets`, plus Admin notification store)?
   - Admin audit log (`photo_admin_activity` vs `photo_admin_histories`)?
   - Multi-photo item storage (`photo_order_item_photos` vs column on `photo_order_items`)?
2. **Order Stage `0..7` -> `0..8` Timing:** Will stage `8` (`Delivery` = `7`, `Delivered` = `8`) be migrated in Priority 2 alongside checkout updates?
3. **Catalogue Variant & Combo Storage:** Should the 7 frontend products (`sizeOptions`, `photoCountPrices`) and 10 combos (31 tiers) live inside structured `photo_catalogue.details` JSONB or dedicated variant/combo tables with per-SKU `stock` & `paused`?
4. **Direct Ambassador Provisioning:** Should `photo_ambassadors.application_id` become nullable, or should Admin direct-creation create a linked approved `photo_applications` row inside the RPC?
5. **Auth Account Provisioning for Staff/Ambassadors:** Should Admin provisioning create Auth users via Supabase Admin Invite flow (Edge Function / Auth Admin API outside client-facing backend) or invite-by-email?
6. **Saved Cart Limit:** Should `photo_saved_cart` keep `jsonb_array_length(lines) <= 20` or increase to `50` to match frontend/backend `cart.schema.ts`?
7. **Ambassador Personal Shopping:** Should active Ambassadors also be permitted to place personal customer orders (`requireRole('customer', 'ambassador')` on shopping endpoints), or remain strictly separated from customer shopping routes?

---

## 11. Backend Integration Steps After Database Deployment

1. Lock canonical table/column/RPC names in `src/types/staff.ts`, `src/repositories/admin.repository.ts`, and `src/repositories/manufacturer.repository.ts`.
2. Implement concrete Supabase query/RPC repositories (`client.from(...)` / `client.rpc(...)` using `req.supabase`, zero `service_role`) and `POST /api/v1/orders` checkout.
3. Flip readiness gates (`verifiedAdminRpcAvailable`, `verifiedRpcAvailable`, `verifiedMutationContractEnabled`, `staffStorageAuthEnabled`) **only** for verified deployed contracts, and enable `stageConfig: { mode: '0-8', stage8ContractVerified: true }` **only** after DB `0..8` deployment.
4. Create Manufacturer & Admin controllers and routers with `authenticate`, `requireRole('manufacturer' | 'admin')`, and dedicated `signedUrl` / Admin mutation rate limiters, and mount them in [src/routes/index.ts](file:///D:/memories/photography/backend/src/routes/index.ts).
5. Add Supertest Express integration suites for every new endpoint, re-run `npm run typecheck`, `npm test`, `npm run build`, and `npm audit --omit=dev`, and proceed to frontend portal wiring.

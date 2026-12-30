> Historical reference from Karthi backend. Do not use any Ganesh project configuration here. Integrated Pavan runtime uses Mindful-Photography-Testing (Pavan account), with V2 gateway routes; Ganesh remains read-only. See PAVAN_INTEGRATION.md.

﻿# Mindful Photography â€” API & Database Contract (`API_DATABASE_CONTRACT.md`)

**Date:** 2026-12-17
**Repository:** `D:\memories\photography` (`branch: karthi`)
**Supabase Project Reference:** `mgdvudcaqrdccatienmn` (`API prefix: /api/v1`)
**Verification Legend:**
- `[VERIFIED LIVE DB]` â€” Confirmed via live Supabase inspection (`mgdvudcaqrdccatienmn`) or live `photo_catalogue` query.
- `[VERIFIED FRONTEND]` / `[VERIFIED BACKEND]` â€” Directly confirmed in inspected source files (`frontend/`, `backend/`).
- `[CONFIRMED GAP]` â€” Confirmed discrepancy or missing capability between frontend, backend, and live database.
- `[PROPOSED]` â€” Contract extension or schema change proposed for Phase 4+; not yet implemented.
- `[NEEDS VERIFICATION]` â€” Specific SQL expression/signature detail (e.g., nested RLS text, function signature) still requiring verification before DDL edits.

---

## 1. Cross-Cutting Standards & Client State Classification

### 1.1 Standard Backend Envelopes `[VERIFIED BACKEND]`
- **Success:** `{ success: true, code: string, message: string, data: T, meta?: { page, limit, total, totalPages } }`
- **Error:** `{ success: false, code: string, message: string, details?: Array<{ field, message }>, requestId?: string }`
- **Authentication:** `Authorization: Bearer <supabase_access_token>` verified via `supabaseClient.auth.getUser(token)` ([authenticate.ts](file:///D:/memories/photography/backend/src/middleware/authenticate.ts)); creates request-scoped RLS client (`req.supabase`).
- **Role Guard Foundation ([authorize.ts](file:///D:/memories/photography/backend/src/middleware/authorize.ts)):** `requireRole(...allowedRoles)` checks `req.user` (`401`) and `req.accessContext` (`403 FORBIDDEN`, `403 ACCOUNT_INACTIVE`, `403 INSUFFICIENT_PERMISSIONS` across `'customer' | 'ambassador' | 'manufacturer' | 'admin'`). Ready for DB-backed `AccessContextResolver` wiring in Phase 4.

### 1.2 Frontend `localStorage` & `sessionStorage` Classification `[VERIFIED FRONTEND]`
- **Legitimate Client Session / Transient UI State (Preserve):**
  - `mp_customer_auth_session_v1` â€” Supabase Auth customer `user` & token session (`customerAuth.ts`).
  - `mp_pending_referral_v1` â€” Transient `?ref=` query param captured before signup/checkout (`PortalShell.tsx`).
  - `mp_mfg_active_tab_v1` â€” UI tab selection preference (`ManufacturerShell.tsx`).
- **Simulated Auth / Business Records (Replace with Backend APIs):**
  - Auth/credentials: `mindful_admin_authenticated`, `mindful_admin_profile`, `mp_ambassador_session_v1`, `mp_ambassadors_v1`, `mp_approved_ambassadors_v1`, `mp_manufacturer_session_v1`, `mp_manufacturer_accounts_v1`, `mp_manufacturer_auth_digest_v1`, `mp_customer_session_v2`.
  - Business data: `mp_customers_v1`, `mp_customer_profile_v1:*`, `mp_customer_notifications_v1`, `mp_ambassador_applications_v1`, `mp_ambassador_payouts_v1`, `mp_admin_posts_v1`, `mp_ambassador_post_notifications_v1`, `mp_cart_v1:*` fallback, `mp_wishlist_v1:*`, `mp_addresses_v1:*`, `mp_orders_v1:*`, `mp_reviews_v1`, `mp_support_tickets_v1:*`, `mp_product_stock_v1`, `mp_stock_movements_v1`, `mp_paused_products_v1`, `mp_admin_activity_v1`.

---

## 2. Customer & Public Portal Contracts

| Frontend Route(s) & Components | HTTP Method & Path | Status | Auth / Role | Request Contract | Response Contract (`data`) | DB Dependencies |
|---|---|---|---|---|---|---|
| `/`, `/products`, `/products/[id]` (`CatalogueBrowser`, `IndividualProductsSection`) | `GET /api/v1/catalogue` | `[VERIFIED BACKEND]` / `[CONFIRMED GAP]` | Public | Query: `page`, `limit`, `category?`, `q?` | Paginated `{ id, details, price, stock, paused }[]`. Live DB has `10` older rows; frontend defines `7` products (`6` categories) with `sizeOptions` & `photoCountPrices` | `public.photo_catalogue` (`[VERIFIED LIVE DB]`) |
| `/products/[id]` | `GET /api/v1/catalogue/:id` | `[VERIFIED BACKEND]` / `[CONFIRMED GAP]` | Public | Params: `id` (`^[a-zA-Z0-9_-]+$`) | Single published product `{ id, details, price, stock, paused }` | `public.photo_catalogue` |
| `/combos/[slug]` (`ComboCollectionSection`) | `GET /api/v1/catalogue/combos` & `:slug` | `[PROPOSED]` | Public | Params: `slug` (`^[a-z0-9-]+$`) | Published `ComboCollection` (`10` collections / `31` option tiers in frontend; absent in DB) | `public.photo_catalogue` *(or variant/combo extension `[PROPOSED]`)* |
| `/customer/auth` (`/auth`) | `POST /api/v1/auth/register` | `[VERIFIED BACKEND]` / `[CONFIRMED GAP]` | Public | Currently `{ email, password }`; `[PROPOSED]` optional `name`, `phone`, `referralCode` passed cleanly with trigger compatibility | `{ user: SafeAuthUser, session: AuthSessionData \| null, requiresEmailConfirmation }` | Supabase Auth + `photo_profile_after_signup` -> `photography_private.create_profile()` -> `public.photo_profiles` (`[VERIFIED LIVE DB]`) |
| All Portals Login | `POST /api/v1/auth/login` | `[VERIFIED BACKEND]` / `[PROPOSED RBAC]` | Public | `{ email, password }` | `{ user, session }` + `[PROPOSED]` `access: VerifiedAccessContext` (`role`, `active`, `profileId`) | Supabase Auth + `photo_profiles` / `photo_staff` / `photo_ambassadors` |
| Session Identity Check | `GET /api/v1/auth/me` | `[VERIFIED BACKEND]` / `[PROPOSED RBAC]` | Bearer JWT | None | `{ user }` + `[PROPOSED]` `access` (`role`, `active`, `profileId`) | Supabase Auth + `photo_profiles` / `photo_staff` |
| Account Security | `POST /api/v1/auth/logout`, `/forgot-password`, `PATCH /api/v1/auth/password` | `[PROPOSED]` | Public / Bearer JWT | `{ email }` or `{ currentPassword?, newPassword }` | `{ ok: true, message }` | Supabase Auth (enable leaked-password protection `[CONFIRMED GAP]`) |
| `/profile` (Details read) | `GET /api/v1/customers/me` | `[VERIFIED BACKEND]` | `customer` | None | `photo_profiles` row (`select('*').limit(1).maybeSingle()`) | `public.photo_profiles` (RLS + `SELECT` grant `[VERIFIED LIVE DB]`) |
| `/profile` (Details update) | `PUT /api/v1/customers/me` | `[PROPOSED]` *(Blocked on table grant)* | `customer` | `{ name, phone?, city?, avatarUrl? }` | Safe updated profile | `public.photo_profiles` (has `UPDATE` RLS policy, **only `SELECT` table permission for `authenticated`** `[VERIFIED LIVE DB]`) |
| `/profile` (Addresses) & `/wishlist` | `GET` & `PUT /api/v1/customers/me/state` | `[VERIFIED BACKEND]` | `customer` | `PUT`: `{ addresses? (<=20), wishlist? (<=100), <=64 KB }` | `{ addresses, wishlist, updatedAt? }` | `public.photo_customer_state` (`[VERIFIED LIVE DB]`) |
| `Frames` (`1..6` files), `Calendars`, `CustomerPhotoUpload`, `MultiPhotoUploadField` | `POST /api/v1/uploads/photos` | `[VERIFIED BACKEND]` | `customer` | `multipart/form-data` (`file`/`photo`, `<= 5 MB`, JPEG/PNG/WebP magic-byte check) | `{ bucket: 'photo-order-images', storagePath: '<userId>/<uuid>.<ext>', fileName, fileSize, mimeType }` | Storage bucket `photo-order-images` (`[VERIFIED LIVE DB]`: private, `5 MB`, JPEG/PNG/WebP) |
| Signed Preview URLs | `POST /api/v1/uploads/photos/signed-urls` | `[VERIFIED BACKEND]` | `customer` | `{ paths: string[] (1..100 owned paths) }` | `{ urls: [{ path, signedUrl, expiresAt }], expiresInSeconds: 300 }` | Storage bucket `photo-order-images` |
| `/cart` | `GET` & `PUT /api/v1/cart` | `[VERIFIED BACKEND]` / `[CONFIRMED GAP]` | `customer` | `PUT`: `{ items }` (`<=50` items, `<=200` total qty, `<=64 KB`). `[PROPOSED]` Add `googleDriveLink` & `submissionType` (`upload\|drive`) to strict Zod schema | `{ items, itemCount, updatedAt? }` | `public.photo_saved_cart` (`[VERIFIED LIVE DB]`) |
| `/checkout` | `POST /api/v1/orders/checkout` | `[PROPOSED]` / `[CONFIRMED GAP]` | `customer` | `{ requestId, customerName, customerEmail, customerPhone, deliveryAddress, deliveryNotes?, paymentMethod, referralCode?, items[] }` (`storagePath` + `uploadedPhotos[]` + `googleDriveLink`) | Created order (`subtotal`, `gst`, `total = subtotal + gst`, `stage`, `items[]`) computed on server/DB | `photo_orders`, `photo_order_items` *(currently 1 `photo_path`/item checked for Storage existence)*, `photo_order_history`, `photo_referral_orders`, `photography_private.checkout` / `checkout_referred` & `public.photo_checkout` wrappers (`[VERIFIED LIVE DB]`) |
| `/profile` (Orders) | `GET /api/v1/orders`, `/:id`, `/:id/history` | `[VERIFIED BACKEND]` | `customer` | Pagination / UUID `id` | Owned orders (`total = subtotal + gst`), `items[]`, chronological `changed_at` history; defense-in-depth `customer_id = req.user.id` check | `photo_orders`, `photo_order_items`, `photo_order_history` (`[VERIFIED LIVE DB]`) |
| `/products/[id]/reviews` | `GET /api/v1/reviews`, `POST /api/v1/reviews` | `[PROPOSED]` | Public GET; `customer` POST | `{ productId, rating (1..5), comment, city? }` | Review list / created review | `public.photo_reviews` (`[VERIFIED LIVE DB]`; lacks index on `product_id`) |
| `/support` | `GET /api/v1/support/tickets`, `POST /api/v1/support/tickets` | `[PROPOSED]` | `customer` | `{ name, email, subject, orderId?, message }` | Tickets / created ticket (`Received \| In Review \| Resolved`) | `public.photo_support` (`[VERIFIED LIVE DB]`) |
| `/apply-ambassador`, `/profile` (Ambassador tab) | `GET /api/v1/ambassadors/applications/me`, `POST /api/v1/ambassadors/applications` | `[PROPOSED]` / `[CONFIRMED GAP]` | `customer` | `{ fullName, email, phone, college, pincode (6 digits), isCustomCollege?, avatarUrl?, socialLinks, reason, experience? }` | Application history + status | `public.photo_applications` (`[VERIFIED LIVE DB]`: **missing `college` and `pincode` columns**) |

---

## 3. Admin Portal Contracts (`/api/v1/admin/*`, `requireRole('admin')`)

| Frontend Route & Components | HTTP Method & Path | Status | Auth | Key Request / Response Fields | DB Dependencies & Gaps |
|---|---|---|---|---|---|
| `/admin/login`, `/admin/dashboard/layout` | Shared `POST /api/v1/auth/login`, `GET /api/v1/auth/me` | `[PROPOSED]` | `admin` | Verifies `role === 'admin'` & `active === true` | `photo_staff` / `photo_profiles` (`[NEEDS VERIFICATION]`) |
| `/admin/dashboard` | `GET /api/v1/admin/dashboard` | `[PROPOSED]` | `admin` | KPIs across customers, orders, ambassadors, pending apps, manufacturers, revenue, payments to confirm, payouts, stock, activity | `photo_orders`, `photo_profiles`, `photo_ambassadors`, `photo_applications`, `photo_staff`, `photo_catalogue`, payout/activity tables |
| `/admin/dashboard/profile` | `GET / PATCH /api/v1/admin/me`, `POST /api/v1/admin/me/avatar` | `[PROPOSED]` | `admin` | `{ name, email?, phone?, address? }` / photo upload | `photo_staff` / `photo_profiles` |
| `/admin/dashboard/products` | `GET / PUT / PATCH /api/v1/admin/catalogue*` | `[PROPOSED]` | `admin` | Edit product/combo JSON metadata, publish/pause toggle | `public.photo_catalogue` (`[CONFIRMED GAP]`: schema & combo mapping) |
| `/admin/dashboard/stock` | `GET /api/v1/admin/stock`, `/stock/movements` | `[PROPOSED]` | `admin` | Stock levels & audit ledger (`page`, `limit`, `q?`) | `photo_catalogue`, `photo_stock_history` (`[CONFIRMED GAP]`: lacks index on `product_id`) |
| `/admin/dashboard/orders` & `[id]` | `GET /api/v1/admin/orders*`, `PATCH /orders/:id/stage`, `PATCH /orders/:id/manufacturer` | `[PROPOSED]` | `admin` | Advance/revert single step (`reason` required on revert, `"Delivered"` locked); assign manufacturer | `photo_orders` (`[CONFIRMED GAP]`: **no `manufacturer_id` column**), `photo_order_items`, `photo_order_history` |
| `/admin/dashboard/payments-alerts`, `orders/[id]` | `GET /api/v1/admin/payments`, `PATCH /orders/:id/payment`, `PATCH /payouts/:id/pay` | `[PROPOSED]` | `admin` | Confirm payment / refund (`Confirmed \| Refunded`); mark ambassador payout paid (`transactionReference`, server balance guard) | `photo_orders` (`[CONFIRMED GAP]`: **no `payment_status` column**), `photo_ambassador_payouts` (`[CONFIRMED GAP]`: table absent) |
| `/admin/dashboard/customers` & `[id]` | `GET /api/v1/admin/customers*`, `PATCH /customers/:id/status` | `[PROPOSED]` | `admin` | Toggle customer `{ active: boolean }` | `photo_profiles`, `photo_orders` |
| `/admin/dashboard/ambassadors` & `[id]` | `GET / POST /api/v1/admin/ambassadors*`, `PATCH /:id/status`, `PATCH /:id/college`, `GET / POST .../applications/:id/review` | `[PROPOSED]` | `admin` | Create/manage ambassadors (invite flow instead of plaintext password); approve/reject apps; view 2% commission + payouts | `photo_ambassadors`, `photo_applications` (`[CONFIRMED GAP]`: missing `college`, `pincode`), `photo_referral_orders`, `photo_ambassador_payouts` |
| `/admin/dashboard/manufacturers` & `[id]` | `GET / POST /api/v1/admin/manufacturers*`, `PATCH /:id/status` | `[PROPOSED]` | `admin` | Create/activate/deactivate manufacturer accounts; view assigned orders & stock movements | `photo_staff`, `photo_orders`, `photo_stock_history` |
| `/admin/dashboard/posts`, `AdminPostComposerModal` | `GET /api/v1/admin/colleges`, `GET / POST /api/v1/admin/posts*` | `[PROPOSED]` | `admin` | `{ title, postType: 'text'\|'gallery', college, message?, images[] }`; targets active ambassadors at `college` | `photo_posts`, `photo_ambassador_post_notifications` (`[CONFIRMED GAP]`: tables absent) |
| `/admin/dashboard/histories` | `GET /api/v1/admin/histories` | `[PROPOSED]` | `admin` | Filterable by `Customers\|Ambassadors\|Manufacturers\|Orders\|Payments\|Admin\|Posts` | `photo_admin_activity` (`[CONFIRMED GAP]`: table absent), `photo_posts` |
| Order Photo ZIP Download | `POST /api/v1/staff/uploads/signed-urls` | `[PROPOSED]` | `admin` or `manufacturer` | `{ orderId: uuid, paths: string[] }` | Storage `photo-order-images` (`[CONFIRMED GAP]`: staff read policy needed) |

---

## 4. Ambassador Portal Contracts (`/api/v1/ambassador/*`, `requireRole('ambassador')`)

| Frontend Route & Components | HTTP Method & Path | Status | Auth | Request / Response Contract | DB Dependencies & Gaps |
|---|---|---|---|---|---|
| `/ambassador` | â€” (Static marketing) | `[VERIFIED FRONTEND]` | Public | None | None |
| `/ambassador/auth` | Shared `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `/forgot-password` | `[PROPOSED]` | `ambassador` | `{ email, password }` -> checks `role === 'ambassador'` & `active === true` | `photo_ambassadors`, `photo_profiles` |
| `/ambassador/dashboard` (`dashboard`, `customers`, `orders`, `commissions`, `payouts`) | `GET /api/v1/ambassador/dashboard`, `/customers`, `/orders`, `/commissions`, `GET / POST /api/v1/ambassador/payouts` | `[PROPOSED]` | `ambassador` | `GET` KPIs + referral URL + attributed orders/customers + `2%` commissions; `POST /payouts` (`amount <= availableBalance`) | `photo_ambassadors`, `photo_referral_orders`, `photo_orders`, `photo_ambassador_payouts` (`[CONFIRMED GAP]`: table absent) |
| `/ambassador/dashboard` (`profile`) | `GET / PATCH /api/v1/ambassador/me` | `[PROPOSED]` | `ambassador` | Editable `{ name, phone, city, social, bio }`; read-only `referralCode`, `college`, `status` | `photo_ambassadors` |
| `/ambassador/dashboard` (`notifications`), `/ambassador/posts/[id]` | `GET / PATCH /api/v1/ambassador/notifications*`, `GET /api/v1/ambassador/posts`, `/posts/:id` | `[PROPOSED]` | `ambassador` | Published posts matching ambassador's `college` / recipient list; mark notifications read | `photo_posts`, `photo_ambassador_post_notifications` (`[CONFIRMED GAP]`: tables absent) |
| `/ambassador/showcase*` | `GET /api/v1/ambassador/catalogue*` | `[PROPOSED]` | `ambassador` | Published products & combos with stock/paused flags + server referral code | `photo_catalogue` |

---

## 5. Manufacturer Portal Contracts (`/api/v1/manufacturer/*`, `requireRole('manufacturer')`)

| Frontend Route & Components | HTTP Method & Path | Status | Auth | Request / Response Contract | DB Dependencies & Gaps |
|---|---|---|---|---|---|
| `/manufacturer/login` *(retire `/api/manufacturer/*`, `cryptoAuth.ts`)* | Shared `POST /api/v1/auth/login`, `GET /api/v1/auth/me` | `[PROPOSED]` | `manufacturer` | `{ email, password }` -> checks `role === 'manufacturer'` & `active === true` | `photo_staff` |
| `/manufacturer/dashboard`, `/manufacturer/orders/[id]` | `GET /api/v1/manufacturer/dashboard`, `/me`, `/orders`, `/orders/:id`, `PATCH /orders/:id/stage` | `[PROPOSED]` | `manufacturer` | Assigned/studio orders + `items[]` + `googleDriveLink` + `photo_path`; single-step stage advance/revert (`reason` required on revert, `"Delivered"` locked; payment read-only) | `photo_staff`, `photo_orders` (`[CONFIRMED GAP]`: lacks `manufacturer_id`), `photo_order_items`, `photo_order_history` |
| `orderPhotoZip.ts` (`orders/[id]`) | `POST /api/v1/staff/uploads/signed-urls` | `[PROPOSED]` | `manufacturer` / `admin` | `{ orderId, paths[] }` -> short-lived signed URLs for ZIP archival | `photo-order-images` (`[CONFIRMED GAP]`: staff read policy needed) |
| `/manufacturer/products*`, `ManufacturerInventoryModal` | `GET /api/v1/manufacturer/catalogue*`, `PATCH .../pause`, `PATCH /api/v1/manufacturer/inventory`, `GET /stock-movements` | `[PROPOSED]` | `manufacturer` | `{ stockKey, delta != 0, reason? }` (`reason` required if `delta < 0`, rejects `< 0`), pause toggle, movement ledger | `photo_catalogue`, `photo_stock_history` (`[CONFIRMED GAP]`: lacks index on `product_id`) |
| `/manufacturer/dashboard` (`Support` tab) | `GET /api/v1/manufacturer/support`, `PATCH /api/v1/manufacturer/support/:id` | `[PROPOSED]` | `manufacturer` | `{ status: 'Received' \| 'In Review' \| 'Resolved' }` | `photo_support` |

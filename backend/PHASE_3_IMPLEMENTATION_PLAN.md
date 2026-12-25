> Historical reference from Karthi backend. Do not use any Ganesh project configuration here. Integrated Pavan runtime uses Mindful-Photography-Testing (Pavan account), with V2 gateway routes; Ganesh remains read-only. See PAVAN_INTEGRATION.md.

﻿# Mindful Photography â€” Complete Portal Implementation Plan (`PHASE_3_IMPLEMENTATION_PLAN.md`)

**Date:** 2026-12-17
**Repository:** `D:\memories\photography` (`branch: karthi`)
**Supabase Project:** `mgdvudcaqrdccatienmn` (baseline migrations pulled & synced in `backend/supabase/migrations/`)

---

## 1. Portal-Wise Workflow & Validation Matrix

| Portal | Workflow / Page(s) | Current Source | Required Endpoint | Existing DB Object(s) | Missing DB / Backend Work | Role | Validation & Tests Required |
|---|---|---|---|---|---|---|---|
| **Customer / Public** | Home, Catalogue, Product Details (`/`, `/products`, `/products/[id]`) | Static `PRODUCTS` + LS stock/pause | `GET /api/v1/catalogue`, `/:id` | `photo_catalogue` | Reconcile `7` live products (`sizeOptions`, `photoCountPrices`, variant stocks); unpublish/keep `10` legacy rows cleanly | Public | Zod query/params, published-only filter, search/category unit + integration tests |
| **Customer / Public** | Combo Details (`/combos/[slug]`) | Static `COMBO_COLLECTIONS` + LS | `GET /api/v1/catalogue/combos*` | `photo_catalogue` *(gap)* | Persist 10 combos / 31 tiers + option stock/paused flags; allow hyphenated slugs cleanly | Public | Integration tests for combo tier pricing & pause filtering |
| **Customer** | Auth (`/customer/auth`, `/auth`) | `/auth/login`, `/register` + LS fallback | `/auth/login`, `/register`, `/me`, `/logout`, `/forgot-password`, `PATCH /auth/password` | `photo_profile_after_signup` -> `create_profile()`, `photo_profiles` | Pass safe `name`/`phone` metadata cleanly; return DB `access` (`role`, `active`); remove `mp_customer_session_v2` fallback; enable HIBP | `customer` | Deactivated user rejected (`403`), network/error mapping, token redaction tests |
| **Customer** | Photo Uploads (`Frames` 1..6, `Calendars`, Combos) | Canvas Base64 in `photoUpload.ts` | `POST /uploads/photos`, `/signed-urls` | Bucket `photo-order-images` | Wire `CustomerPhotoUpload` & `MultiPhotoUploadField` to multipart upload (`storagePath`) + signed URL previews | `customer` | MIME/extension/magic-byte, 5 MB limit, path ownership unit/integration tests |
| **Customer** | Google Drive Links (`Albums`, `Polaroids`, `Journal Books`, `Mini Albums`) | `driveLink.ts` + LS | `PUT /cart`, `POST /orders/checkout` | `photo_saved_cart`, `photo_order_items` | Add `googleDriveLink` & `submissionType` to strict `cart.schema.ts` & DB `photo_order_items` | `customer` | Reject non-`drive.google.com` URLs (`422`), reject missing photo & Drive link |
| **Customer** | Cart Sync (`/cart`) | `/cart` + `cart.repository.ts` (`items` bug!) | `GET / PUT /api/v1/cart` | `photo_saved_cart.lines` | Fix **`items` -> `lines`** column mismatch & item limit (`20` vs `50`); sync `clearCart()` after checkout | `customer` | DB column mapping test, concurrency version guard, payload limit tests |
| **Customer** | Wishlist & Addresses (`/wishlist`, `/profile`) | LS only | `GET / PUT /customers/me/state` | `photo_customer_state` | Wire `StoreContext` wishlist & address CRUD to `/customers/me/state` (already implemented in backend!) | `customer` | Ownership RLS, single default address, max 20/100 limits |
| **Customer** | Profile Details (`/profile?tab=details`) | `GET /customers/me` + LS edit | `PUT /api/v1/customers/me` | `photo_profiles` | Add `avatar_url`, ensure column-scoped `UPDATE (name,phone,city,avatar_url)` grant, implement `PUT /customers/me` | `customer` | Cannot escalate `active`/`role`/`email`; unauthorized/error handling tests |
| **Customer** | Checkout (`/checkout`) | LS `placeOrder` + fake timeout | `POST /api/v1/orders/checkout` | `photo_orders`, `photo_order_items`, `photo_order_history`, `photo_referral_orders`, `checkout*` | Extend `photo_order_items` + `checkout*` for Drive links, multi-photo paths, variant pricing, `payment_method`, idempotent `request_id` + server cart clear | `customer` | Tampered price/GST ignored, duplicate `request_id` idempotency, insufficient stock `409`/`422`, self-referral blocked |
| **Customer** | Order History & Tracking (`/profile?tab=orders`) | LS `mp_orders_v1:*` | `GET /api/v1/orders`, `/:id`, `/:id/history` | `photo_orders`, `photo_order_items`, `photo_order_history` | Map `smallint` stage `0..8` (`ORDER_STAGES`), return `orderNumber`, `paymentStatus`, item previews (`signed-urls`), `reason` | `customer` | Cross-customer & staff isolation via `/orders*`, chronological history, pagination |
| **Customer** | Reviews (`/products/[id]/reviews`) & Support (`/support`) | LS only | `GET/POST /reviews`, `GET/POST /support/tickets` | `photo_reviews`, `photo_support` | Expose `/reviews` (`photo_submit_review` delivered-order check!) & `/support/tickets` (`order_id`, `Resolved` status) | Public GET / `customer` POST | Delivered-order enforcement (`403`/`422`), unpublished review hiding, ticket ownership |
| **Customer** | Ambassador Application (`/apply-ambassador`) | LS `mp_ambassador_applications_v1` | `GET/POST /ambassadors/applications` | `photo_applications` | Add `college`, 6-digit `pincode`, `is_custom_college`; remove broken `loginDemo` in `/apply-ambassador`; derive alert from `photo_applications` | `customer` | Duplicate pending/approved check (`photo_one_open_application`), 6-digit pincode regex |
| **Admin** | Login & Session (`/admin/login`, `layout`, `/profile`) | Hardcoded `admin@test.com` + `sessionStorage` | `POST /auth/login`, `GET /auth/me`, `GET/PATCH /admin/me` | `photo_staff` *(needs `role` & meta)* | Add `role='admin'` + profile fields on `photo_staff`; add portal-scoped token provider in `apiClient.ts`; remove hardcoded login & `?record=` PII | `admin` | Customer/Ambassador/Manufacturer rejected (`403`), inactive admin rejected |
| **Admin** | Dashboard, Customers, Manufacturers (`/admin/dashboard*`) | LS aggregation | `GET /admin/dashboard`, `/customers*`, `/manufacturers*` | `photo_profiles`, `photo_orders`, `photo_staff` | DB-backed counts/KPIs; activate/deactivate customers via `set_customer` (blocking staff IDs); create/manage `manufacturer` staff | `admin` | RBAC tests, non-escalation guard on staff deactivation |
| **Admin** | Ambassadors, Applications & Payouts (`/ambassadors*`, `/payments-alerts`) | LS + plaintext passwords | `GET/POST/PATCH /admin/ambassadors*`, `/applications*`, `/payments`, `/payouts/:id/pay` | `photo_ambassadors`, `photo_applications`, `photo_referral_orders`, **`photo_ambassador_payouts` (missing)** | Create `photo_ambassador_payouts`; extend `photo_orders` (`payment_status`, `manufacturer_id`); enforce earned-commission balance guard on payout | `admin` | Balance over-draw rejected (`422`), atomic payment confirmation/refund, invite onboarding |
| **Admin** | Campus Outreach Posts & Histories (`/posts`, composer, `/histories`) | LS `mp_admin_posts_v1`, `mp_admin_activity_v1` | `GET /admin/colleges`, `GET/POST /admin/posts*`, `GET /admin/histories` | **`photo_posts` (missing)**, **`photo_post_notifications` (missing)**, **`photo_admin_activity` (missing)** | Create missing post/notification/activity tables; server-side post image upload & college fan-out; immutable audit queries | `admin` | Target college fan-out accuracy, pagination, log immutability |
| **Admin** | Products & Stock (`/products`, `/stock`) | In-memory mutation + LS | `GET/PUT/PATCH /admin/catalogue*`, `GET /admin/stock*` | `photo_catalogue`, `photo_stock_history` | Staff catalogue/combo CRUD + movement audit log | `admin` | Price >= 0 validation, published/paused toggle |
| **Ambassador** | Auth, Dashboard, Referrals, Payouts, Posts, Showcase (`/ambassador/*`) | LS + plaintext passwords (`ambassador-demo.ts`) | `/auth/login`, `/api/v1/ambassador/*` (`dashboard`, `customers`, `orders`, `commissions`, `payouts`, `me`, `notifications`, `posts`, `catalogue`) | `photo_ambassadors`, `photo_referral_orders`, `photo_orders`, missing `photo_ambassador_payouts`, `photo_posts`, `photo_post_notifications` | Enforce `ambassador` role + active check; scope queries strictly to `ambassador_id = req.user.id`; derive order alerts from `photo_referral_orders` | `ambassador` | Cross-ambassador IDOR blocked, payout request `<=` available balance, college-scoped posts only |
| **Manufacturer** | Login, Dashboard, Orders, ZIPs, Stock, Support (`/manufacturer/*`) | Hardcoded `DEMO_MANUFACTURER_ACCOUNTS`, `/api/manufacturer/*`, `cryptoAuth.ts` | `/auth/login`, `/api/v1/manufacturer/*`, `POST /staff/uploads/signed-urls` | `photo_staff` *(needs `role='manufacturer'`)*, `photo_orders`, `photo_order_items`, `photo_catalogue`, `photo_stock_history`, `photo_support`, `photo-order-images` | Retire `/api/manufacturer/*` + `cryptoAuth.ts`; extend stage transitions (`advance`/`revert` with required reason, `"Delivered"` locked), stock +/- audit, `'Resolved'` support status, staff Storage signed URLs | `manufacturer` (plus shared `/staff/uploads/signed-urls` for `admin`/`manufacturer`) | Revert without reason rejected (`422`), stage > max rejected, stock < 0 rejected, cross-role isolation |

---

## 2. Exact API & Implementation Sequence (Phase 4 onward)

1. **Step 1 â€” Migration Creation & Immediate Critical Fixes:**
   - Generate versioned SQL migrations via `npx supabase migration new` (Security Advisor fixes + 3 FK indexes, `photo_staff.role` + staff helpers, `photo_profiles` grant/avatar, `photo_applications` college/pincode, `photo_support` `Resolved` + `order_id`, `photo_orders` `0..8`/payment/manufacturer, `photo_order_items` Drive link + multi-photo + `photo_order_item_photos` + Storage policies, `photo_saved_cart` limit, and missing payout/post/notification/activity tables).
   - Fix `backend/src/repositories/cart.repository.ts` column mismatch (`lines` vs `items`) and align `cart.schema.ts` with `googleDriveLink` / `submissionType` + `50`-item limit.
   - Fix `backend/src/repositories/orders.repository.ts` mapping of `smallint` `stage` (`0..8`) into `stage` / `stageIndex`.
2. **Step 2 â€” Shared Auth, RBAC & Portal Token Isolation:**
   - Wire DB-backed `AccessContextResolver` into `authorize.ts` + extend `/api/v1/auth/register`, `/login`, `/me` + add `/logout`, `/forgot-password`, `PATCH /auth/password`.
   - Upgrade `frontend/src/lib/apiClient.ts` for portal-scoped tokens (`customer`, `ambassador`, `manufacturer`, `admin`).
3. **Step 3 â€” Customer APIs & Customer Portal Integration:**
   - Reconcile `photo_catalogue` + combos; implement `PUT /customers/me`, `POST /orders/checkout`, `/reviews`, `/support/tickets`, `/ambassadors/applications`.
   - Wire Customer UI (`CatalogueBrowser`, product/combo detail pages, `photoUpload.ts` -> `/uploads/photos` + `signed-urls`, `/wishlist`, `/cart`, `/checkout`, `/profile`, `/support`, `/apply-ambassador`) preserving UI/UX.
4. **Step 4 â€” Admin APIs & Admin Portal Integration:**
   - Implement `/api/v1/admin/*` + `POST /staff/uploads/signed-urls`; connect all 16 Admin pages; remove `admin@test.com`/`Test@123`, `sessionStorage` auth flag, and `?record=` query PII leaks.
5. **Step 5 â€” Ambassador & Manufacturer APIs & Integrations:**
   - Implement `/api/v1/ambassador/*` and `/api/v1/manufacturer/*`; connect `orderPhotoZip.ts` to `/staff/uploads/signed-urls`; remove `/api/manufacturer/*`, `cryptoAuth.ts`, `ambassador-demo.ts` credentials, and demo fixtures.

---

## 3. Testing & Validation Strategy

1. **Database & Migration Verification:** Test fresh migration application and RLS policies across `anon`, active/inactive `customer`, `ambassador`, `manufacturer`, and `admin` roles; inspect `EXPLAIN` plans on foreign-key lookups and paginated order queries.
2. **Backend Automated Suite (`vitest`):**
   - Unit + Supertest integration coverage for every new route, Zod validation failure (`422`), RBAC rejection (`401`/`403 ACCOUNT_INACTIVE`/`403 INSUFFICIENT_PERMISSIONS`), cross-customer & cross-ambassador isolation, checkout price tampering / duplicate `request_id` / stock underflow, Drive-link + multi-photo Storage path verification, stage revert reason enforcement, and payout over-draw guard.
   - Run `npm run typecheck`, `npm test`, `npm run build`, `npm audit --omit=dev`.
3. **Frontend & E2E Verification:** Run `npx tsc --noEmit`, `npm run lint`, `npm run build`, plus browser verification across Customer/Admin/Ambassador/Manufacturer flows including `"Unable to connect to server. Please try again."` connectivity banner behavior.

---

## 4. Dependencies & Risks Requiring Decision Before Migration Execution
1. **Checkout Stage Indexing (`0..7` vs `0..8`) & Existing `photo_orders` Rows:** Confirm whether any existing test/prod rows exist in `photo_orders` at `stage = 7` before shifting `"Delivered"` from `7` to `8` (`ORDER_STAGES`).
2. **Catalogue Reconciliation (`photo_catalogue`):** Approve unpublishing (`published = false`) the 10 legacy demo items while keeping rows intact for FK integrity, and seeding the 7 frontend products + 10 combos (plus deciding single `photo_catalogue` JSONB variants vs separate variant SKU rows).
3. **`ManufacturerAmbassadorApplications.tsx` Component Scope:** Confirm whether it remains an unmounted legacy component (with application review exclusive to Admin) or should share access with Manufacturer.
4. **Supabase Dashboard Auth Settings:** Enable Leaked-Password Protection (HIBP) alongside Phase 4 auth changes.

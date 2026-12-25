> Historical reference from Karthi backend. Do not use any Ganesh project configuration here. Integrated Pavan runtime uses Mindful-Photography-Testing (Pavan account), with V2 gateway routes; Ganesh remains read-only. See PAVAN_INTEGRATION.md.

﻿# Mindful Photography â€” Complete Project & API Audit (`PROJECT_API_AUDIT.md`)

**Date:** 2026-12-17
**Project Root:** `D:\memories\photography` (`frontend/` + `backend/`)
**Current Git Branch:** `karthi` (post merge commit `5149d72` from `subha`)
**Phase:** Phase 1 â€” Complete Project Audit & API Mapping (Read-Only Assessment)

> **Important Git State Notice:** `git status` shows **11 unmerged (`UU`) files** in `frontend/` containing active Git conflict markers (`<<<<<<<`, `=======`, `>>>>>>>`) from merging `subha` into `karthi`. These must be resolved first in **Phase 2** before frontend compilation, linting, or integration edits proceed.

---

## 1. Frontend Workflow Inventory

All frontend source files under `frontend/src/app`, `frontend/src/components`, `frontend/src/context`, `frontend/src/data`, `frontend/src/lib`, and `frontend/src/types` were inspected.

### 1.1 Cross-Cutting Infrastructure
- **Global Shell & Connectivity Monitor** (`frontend/src/components/PortalShell.tsx`, `frontend/src/lib/backendConnectivity.ts`):
  - Polls `GET /api/v1/health` every 30s (`5s` timeout) via `apiClient`; displays `"Unable to connect to server. Please try again."` when network/5xx errors occur, hiding it automatically on recovery without rejecting on 4xx API errors.
  - Captures `?ref=` URL query parameter into `localStorage["mp_pending_referral_v1"]` on route changes.
  - Suppresses customer `Navbar`, `Footer`, and `ToastBanner` on `/admin/*`; `Navbar` and `Footer` also return `null` on `/manufacturer/*` and `/ambassador/*`.
- **API Client** (`frontend/src/lib/apiClient.ts`):
  - Uses `NEXT_PUBLIC_API_BASE_URL` (default `http://localhost:4000/api/v1`), JSON and `FormData` upload handling, envelope unwrapping, and a **single module-level** `setApiAccessTokenProvider` registered by `StoreContext` for the Customer session (`mp_customer_auth_session_v1`).
- **Demo Seed Shim** (`frontend/src/lib/demo-seed.ts`):
  - `seedDemoDataset()` is an intentionally empty no-op compatibility shim; legacy demo fixtures in `catalogue.ts` (`DEMO_CUSTOMER_PROFILE`, `DEFAULT_AMBASSADOR_PROFILE`, `DEFAULT_CUSTOMERS`, `DEFAULT_AMBASSADORS`, `DEFAULT_AMBASSADOR_APPLICATIONS`, `DEFAULT_REVIEWS`) are empty, except `DEMO_MANUFACTURER_ACCOUNTS` in `portal-data.ts`, hardcoded Admin credentials in `admin/login/page.tsx`, and hardcoded digest/secret in `cryptoAuth.ts` / `manufacturer-auth.ts`.

### 1.2 Customer & Public Portal (`20` routes)
| Workflow | Routes & Components | Current Persistence / Data Source | Backend Connected? |
|---|---|---|---|
| **Home Showcase** | `/` (`src/app/page.tsx`), `IndividualProductsSection`, `ComboCollectionSection`, `CompanyAchievementsSection` | Static `CATEGORIES`, `PRODUCTS`, `COMBO_COLLECTIONS` + `localStorage` stock/paused (`mp_product_stock_v1`, `mp_paused_products_v1`) | No |
| **Public Catalogue & Category Filter** | `/products` (`src/app/products/page.tsx`), `CatalogueBrowser`, `ProductCard` | Static `PRODUCTS` + `localStorage` paused/stock (`filter` + `searchParams` `category`, `q`) | No (`GET /api/v1/catalogue` unused) |
| **Global Search** | `Navbar.tsx` -> `/products?q=...` | Static `PRODUCTS` client filter (excludes combos & doesn't hide paused items in dropdown) | No |
| **Product Details, Photo Upload & Drive Link** | `/products/[id]` (`src/app/products/[id]/page.tsx`), `CustomerPhotoUpload`, `GoogleDriveLinkInput`, `PhotoUploadOrderModal`, `driveLink.ts`, `photoUpload.ts` | Static `PRODUCTS`; client `<canvas>` Base64 compression for `Frames`/`Calendars` (`1..6` photos); `drive.google.com` URL validation for `Albums`, `Polaroids`, `Journal Books`, `Mini Albums` | No (`POST /uploads/photos` unused) |
| **Combo Collections & Multi-Group Uploads** | `/combos/[slug]` (`src/app/combos/[slug]/page.tsx`), `MultiPhotoUploadField`, `GoogleDriveLinkInput` | Static `COMBO_COLLECTIONS` (10 collections) + per-tier `localStorage` stock/pause (`combo-<slug>-<optionId>`); mixes Drive links (albums/polaroids/journals) and direct uploads (frames/calendars) | No |
| **Customer Auth** | `/customer/auth`, `/auth` (redirect), `customerAuth.ts`, `StoreContext.tsx` | `POST /api/v1/auth/login` & `/register` â†’ `mp_customer_auth_session_v1`; `name`/`phone`/`referralCode` saved only in `localStorage`; Forgot Password is a stub toast | **Partial** (no `name`/`phone`/`referral`, no logout/recovery endpoint, legacy `mp_customer_session_v2` fallback) |
| **Wishlist** | `/wishlist` (`src/app/wishlist/page.tsx`), `StoreContext` | `localStorage["mp_wishlist_v1:<email>"]` (stores product IDs and `combo:<slug>`) | No (`GET/PUT /customers/me/state` unused) |
| **Shopping Cart** | `/cart` (`src/app/cart/page.tsx`), `customerCart.ts`, `StoreContext` | `GET /api/v1/cart` + `PUT /api/v1/cart` + `localStorage["mp_cart_v1:<email>"]` | **Partial** (fails on large Base64 `dataUrl` >32 KB & `googleDriveLink` rejected by `.strict()` Zod schema; `placeOrder` does not call `clearCart` sync) |
| **Checkout** | `/checkout` (`src/app/checkout/page.tsx`), `StoreContext.placeOrder` | `localStorage` only (`mp_orders_v1:<email>`, `mp_product_stock_v1`, `mp_addresses_v1:<email>`); simulated 500ms timeout; client-calculated `12%` GST | No (`POST /api/v1/orders` absent) |
| **Customer Profile, Addresses & Order Tracking** | `/profile` (`src/app/profile/page.tsx`), `customerProfile.ts`, `StoreContext` | Profile **Read**: `GET /api/v1/customers/me` merged with `localStorage`. **Profile Edit, Addresses CRUD, 9-Stage Order History & Ambassador Tab**: `localStorage` only | **Partial** (`/orders*` & `/customers/me/state` unused; `photo_profiles` lacks `UPDATE` grant) |
| **Product Reviews & Support / FAQ** | `/products/[id]/reviews`, `/support` (`src/app/support/page.tsx`) | `localStorage` `mp_reviews_v1` & `mp_support_tickets_v1:<email>` + static `FAQS` | No |
| **Ambassador Application** | `/apply-ambassador` (`src/app/apply-ambassador/page.tsx`) | `localStorage["mp_ambassador_applications_v1"]` (`fullName`, `email`, `phone`, `college`, `pincode`, `isCustomCollege`, `avatarUrl`, `socialLinks`, `reason`, `experience`); broken `loginDemo` guard | No |

### 1.3 Ambassador Portal (`7` routes + shell)
| Route / Component | Current Data Source & Actions | Current Auth & Gaps |
|---|---|---|
| `/ambassador` (`ambassador/page.tsx`) | Static landing page (`Learn More`, link to `/ambassador/auth`) | Public; no auth needed |
| `/ambassador/auth` (`ambassador/auth/page.tsx`) | Plaintext `password` check against `localStorage["mp_approved_ambassadors_v1"]` via `ambassador-demo.ts`; dev-mode quick-fill cards | No backend auth, Forgot Password stub; collides with `StoreContext.loginAmbassador` boolean on `mp_ambassador_session_v1` |
| `/ambassador/dashboard` (`ambassador/dashboard/page.tsx` **UU**), `AmbassadorShell` | Sections: `dashboard` (KPIs, referral link), `customers`, `orders`, `commissions` (2% commission ledger + `requestAmbassadorPayout` -> `mp_ambassador_payouts_v1`), `profile` (update name/phone/city/social/bio -> `mp_ambassadors_v1`), `notifications` (workspace order alerts + **admin campus post notifications** from `mp_ambassador_post_notifications_v1`), `showcase` link | Reads `mp_ambassador_session_v1`; strictly localStorage; `portal-data.ts` uses `===` vs case-insensitive referral matching in `StoreContext` |
| `/ambassador/posts/[id]` (`ambassador/posts/[id]/page.tsx`) | Displays **Admin Campus Outreach Posts** (`listPublishedPostsForAmbassador` / `getPublishedPostForAmbassador` filtered by `post.status === "Published"`, `post.ambassadorIds`, and matching `college`), lightbox preview, and image download | Gated only by `localStorage` `getAmbassadorSession()` |
| `/ambassador/showcase`, `/ambassador/showcase/[id]`, `/ambassador/showcase/combos/[slug]` | Static `PRODUCTS` / `COMBO_COLLECTIONS` + `localStorage` stock/paused; copies/shares `${origin}/products/...?ref=<code>` or `/combos/...?ref=<code>` | Auth checked on mount only (missing live deactivation listener on `mp-portal-data-updated`) |

### 1.4 Manufacturer Portal (`6` UI pages + `3` layouts + `2` unused API routes + `5` components)
| Route / Component | Current Data Source & Actions | Current Auth & Gaps |
|---|---|---|
| `/manufacturer/login` (`manufacturer/login/page.tsx`), `/api/manufacturer/login`, `/api/manufacturer/logout` | Active UI checks plaintext `DEMO_MANUFACTURER_ACCOUNTS` (`manufacturer@test.com`/`Test@123`) + `mp_manufacturer_accounts_v1`, writes `{ manufacturerId, signedInAt }` to `localStorage["mp_manufacturer_session_v1"]`, renders click-to-fill password buttons. Unused Next API routes + `manufacturer-auth.ts` + `cryptoAuth.ts` | Client-only auth bypassable in DevTools; unused server cookie secret & client SHA-256 digest collision on `mp_manufacturer_session_v1` |
| `/manufacturer/dashboard` (`manufacturer/dashboard/page.tsx`), `ManufacturerAuthGate` (**UU**), `ManufacturerShell`, `ManufacturerSupportTickets` | Tabs: `dashboard` (7 KPIs, recent orders), `orders` (queue + bulk photo ZIP download), `support` (`listManufacturerSupportTickets`, transition to `"In Review"`/`"Resolved"`), `profile` (read-only session info). Unmounted `ManufacturerAmbassadorApplications.tsx` exists in components | `ManufacturerAuthGate` checks `localStorage` only; all orders across all customers are read from `mp_orders_v1:*` |
| `/manufacturer/orders/[id]` (`manufacturer/orders/[id]/page.tsx`), `orderPhotoZip.ts` | Order details, itemized options, photo counts, Google Drive links (`extractOrderDriveLinks`), ZIP download (`downloadOrderPhotosZip`), 9-stage timeline, single-step advance/revert (`updateManufacturerOrderStage` with required revert reason; `"Delivered"` locked); payment status read-only (`Admin-managed`) | `orderPhotoZip.ts` reads Base64 `dataUrl` or unauthenticated `fetch()`; private Storage bucket `photo-order-images` blocks staff without Storage RLS/staff endpoint |
| `/manufacturer/products`, `/manufacturer/products/[id]` (**UU**), `/manufacturer/products/combos/[slug]` (**UU**), `ManufacturerInventoryModal` (**UU**) | Static `PRODUCTS` & `COMBO_COLLECTIONS` + `localStorage` stock/movements/paused (`mp_product_stock_v1`, `mp_stock_movements_v1`, `mp_paused_products_v1`); adjust stock (+/- integer + reason on reduce), pause/activate products/variants/combo tiers | Entirely localStorage; `photo_catalogue` has single `stock` & `paused` rather than variant keys |

### 1.5 Admin Portal (`16` pages + `layout.tsx` + `5` admin components)
| Route / Component | Current Data Source & Actions | Current Auth & Gaps |
|---|---|---|
| `/admin/login`, `/admin/dashboard/layout.tsx` (**UU**) | Hardcoded `admin@test.com` / `Test@123` â†’ `sessionStorage["mindful_admin_authenticated"] = "true"`; layout reads `mindful_admin_profile` avatar, has **`Post (+)`** button opening `AdminPostComposerModal` | Zero backend auth; anyone can set `sessionStorage` flag in DevTools |
| `/admin/dashboard` (`admin/dashboard/page.tsx`) | Aggregates `localStorage` metrics across customers, orders, ambassadors, pending apps, active manufacturers, confirmed revenue, payments/payouts to review, stock units, recent activity, plus static `PRODUCTS.length` / `COMBO_COLLECTIONS.length` | Client-only aggregation |
| `/admin/dashboard/products` (`AdminCataloguePage.tsx`) | Mutates **in-memory** `PRODUCTS` & `COMBO_COLLECTIONS` via raw JSON editor (`updateProductCatalogue` / `updateComboCatalogue`) | Lost on reload; no URL/input sanitization; no pause/publish toggle |
| `/admin/dashboard/orders` & `[id]` (`AdminModulePage` **UU**, `orders/[id]/page.tsx`) | Cross-customer orders list, stage advance/revert (`OrderStageActions`), confirm payment (`Confirmed`), ZIP download of customer photos | `?record=` serializes PII in URLs; backend `photo_orders` lacks confirmed `payment_status` column |
| `/admin/dashboard/stock` (`AdminStockPage.tsx`) | Read-only view of variant/combo stock levels & `mp_stock_movements_v1` | Strictly localStorage |
| `/admin/dashboard/customers` & `[id]` (`AdminModulePage` **UU**, `customers/[id]/page.tsx`) | Customer list/detail & `setCustomerAccountStatus` (`Active`/`Inactive`, clears `mp_customer_session_v2`) | No server directory or user deactivation endpoint; `?record=` URL spoofing risk |
| `/admin/dashboard/ambassadors` & `[id]` (`AdminModulePage` **UU**, `ambassadors/[id]/page.tsx`) | List/approve/reject applications (`approveAmbassadorApplication`, `rejectAmbassadorApplication`), `createAdminAmbassadorAccount`, `setAmbassadorAccountStatus`, `updateAmbassadorCollege`, view 2% commission summary, `markAmbassadorPayoutPaid` (`transactionReference`) | Plaintext temp passwords in `localStorage`; `approveAmbassadorApplication` logs `actor: "Manufacturer"` on new applicants even when Admin approves |
| `/admin/dashboard/manufacturers` & `[id]` (`AdminModulePage` **UU**, `manufacturers/[id]/page.tsx` **UU**) | List/create accounts (`createManufacturerAccount`), `setManufacturerAccountStatus`, assigned orders (none currently store `manufacturerId`), attributed stock movements & audit history | Plaintext temp passwords in `localStorage`; orders lack `manufacturerId`; manufacturer settlements unmodeled |
| `/admin/dashboard/payments-alerts` (`AdminPaymentsPage.tsx` **UU**) | Incoming order payments (`Confirm received` / `Record refund`), outgoing ambassador payout requests (`Mark as paid` with reference + earned-commission validation) | No backend endpoints or `payment_status` / payouts table verified |
| `/admin/dashboard/posts` (`posts/page.tsx`) + `AdminPostComposerModal.tsx` | **Campus Outreach**: Admin creates text or gallery posts (max 5 MB JPG/PNG/WebP images stored via `processCustomerPhotoUpload` Base64!), picks a **college** (`DEFAULT_COLLEGES` + custom colleges from approved applications/directory), targets all active ambassadors at that college, writes `mp_admin_posts_v1` & `mp_ambassador_post_notifications_v1`, links to `histories?tab=Posts` | No `photo_posts` or notifications table exists in Supabase (`PGRST205`) |
| `/admin/dashboard/histories` (`AdminModulePage` **UU**) | Audit trail tabs (`Customers`, `Ambassadors`, `Manufacturers`, `Orders`, `Payments`, `Admin`, `Posts`) from `mp_admin_activity_v1` (capped 500) & `listAdminPosts()` | Client-mutable localStorage |
| `/admin/dashboard/profile` (`profile/page.tsx` **UU**) | Reads/writes `mindful_admin_profile` (`name`, `email`, `phone`, `address`, Base64 `photo`); password reset validates length/match only and displays static notice | No backend admin profile or password update |

---

## 2. Existing Backend API Inventory (`D:\memories\photography\backend`)

Architecture: Express 5 + TypeScript (`strict`), Pino structured logging with redaction, Helmet CSP/security headers, CORS allowlist, Zod request validation, rate limiters (`api`, `health`, `upload`, `signedUrl`), `@supabase/supabase-js` `2.120.0` (publishable key only; request-scoped JWT client enforces RLS). Existing validation baseline: **23 test files / 160 tests passing**.

| Method & Path | Middleware & Auth | Service / Repository | Status & Contract Summary |
|---|---|---|---|
| `GET /`, `GET /api/v1/health` | `rateLimiters.health` | `health.service` / `health.repository` | Reads `photo_catalogue` (`select('id').limit(1)`) â†’ returns process + DB `connected \| not_configured \| disconnected` |
| `POST /api/v1/auth/register` | `rateLimiters.api`, Zod `registerBodySchema` | `auth.service` (`signUp`) | Accepts `{ email, password (>=8) }` only; delegates profile creation to DB trigger; handles email confirmation |
| `POST /api/v1/auth/login` | `rateLimiters.api`, Zod `loginBodySchema` | `auth.service` (`signInWithPassword`) | Returns `{ user: SafeAuthUser, session: AuthSessionData }`; no role/active verification yet |
| `GET /api/v1/auth/me` | `rateLimiters.api`, `authenticate` | `auth.service` | Verifies Bearer JWT via `supabaseClient.auth.getUser`, returns `{ user: SafeAuthUser }` |
| `GET /api/v1/catalogue` | `rateLimiters.api`, Zod `catalogueQuerySchema` | `catalogue.service` / `catalogue.repository` | Public read on `photo_catalogue` (`published = true`), supports `category`, `q`, `page`, `limit` |
| `GET /api/v1/catalogue/:id` | `rateLimiters.api`, Zod `catalogueParamsSchema` | `catalogue.service` / `catalogue.repository` | Public single published product (`[a-zA-Z0-9_-]+`); `404` if missing/unpublished |
| `GET /api/v1/customers/me` | `rateLimiters.api`, `authenticate` | `customer.service` / `customer.repository` | Reads `photo_profiles` under RLS (`select('*').limit(1).maybeSingle()`) |
| `GET /api/v1/customers/me/state` | `rateLimiters.api`, `authenticate` | `customer.service` / `customer.repository` | Reads `addresses` & `wishlist` from `photo_customer_state` under RLS |
| `PUT /api/v1/customers/me/state` | `rateLimiters.api`, `authenticate`, Zod `updateCustomerStateBodySchema` | `customer.service` / `customer.repository` | Upserts `addresses` (max 20) & `wishlist` (max 100) preserving omitted section (`64 KB` cap) |
| `GET /api/v1/cart` | `rateLimiters.api`, `authenticate` | `cart.service` / `cart.repository` | Reads `photo_saved_cart` (`items`, `itemCount`, `updatedAt`) under RLS |
| `PUT /api/v1/cart` | `rateLimiters.api`, `authenticate`, Zod `updateSavedCartBodySchema` | `cart.service` / `cart.repository` | Upserts `photo_saved_cart` (max `50` items, `200` total qty, `64 KB` JSON, `32 KB` `dataUrl`, max `50` photos/group; `.strict()`) |
| `GET /api/v1/orders` | `rateLimiters.api`, `authenticate`, Zod `ordersQuerySchema` | `orders.service` / `orders.repository` | Lists `photo_orders` filtered by `customer_id = req.user.id` + RLS (`created_at DESC`, paginated summary without `items`) |
| `GET /api/v1/orders/:id` | `rateLimiters.api`, `authenticate`, Zod `orderParamsSchema` (`uuid`) | `orders.service` / `orders.repository` | Fetches single owned order (`photo_orders` + `photo_order_items`); `total = subtotal + gst` |
| `GET /api/v1/orders/:id/history` | `rateLimiters.api`, `authenticate`, Zod `orderParamsSchema` (`uuid`) | `orders.service` / `orders.repository` | Fetches chronological `photo_order_history` (`changed_at ASC`) for owned order |
| `POST /api/v1/uploads/photos` | `rateLimiters.upload` (`120/15m`), `authenticate`, `uploadSinglePhotoMiddleware` | `uploads.service` / `uploads.repository` | Accepts single multipart image (`file` or `photo`, max `5 MB`), validates MIME + ext + magic bytes (`JPEG`/`PNG`/`WebP`), uploads to private `photo-order-images` `<userId>/<uuid>.<ext>` |
| `POST /api/v1/uploads/photos/signed-urls` | `rateLimiters.signedUrl` (`300/15m`), `authenticate`, `signedUrlsBodySchema` | `uploads.service` / `uploads.repository` | Accepts `1..100` user-owned paths matching generated `<userId>/<uuid>.<ext>`; returns short-lived signed URLs (`300s` TTL) |
| **Phase 2A Foundation (middleware only, unmounted)** | `authorize.ts`, `types/auth.ts`, `types/express.d.ts` | Injectable `AccessContextResolver` | Exports `PortalRole`, `VerifiedAccessContext`, `requireRole`, `createRoleGuard` returning `401`, `403 FORBIDDEN`, `403 ACCOUNT_INACTIVE`, `403 INSUFFICIENT_PERMISSIONS` |

---

## 3. Missing API Inventory & Existing Contract Mismatches

### 3.1 Contract Mismatches on Existing Endpoints
1. **Cart (`PUT /api/v1/cart` vs updated frontend `CartItem`)**:
   - Frontend `types/store.ts` added `googleDriveLink?: string` on `CartItem` and `submissionType?: "upload" | "drive"` + `googleDriveLink?: string` on `UploadedPhotoGroup`. Because `cart.schema.ts` uses `.strict()`, syncing any item using a Google Drive link fails Zod validation (`422`).
   - Direct upload photos from `photoUpload.ts` still emit Base64 `dataUrl` (>32 KB) rather than `storagePath` from `POST /uploads/photos`, failing `customerCart.ts` / backend `64 KB` limits until frontend uploads real `File` bytes on auth.
   - `StoreContext.placeOrder()` clears local `cart` without syncing `PUT /api/v1/cart` (`[]`).
2. **Catalogue (`GET /api/v1/catalogue` vs frontend `catalogue.ts` / `combos.ts`)**:
   - Live Supabase `photo_catalogue` contains **10 legacy rows** (`mp-wa-01`, `mp-pf-01`, `mp-pp-01`, `mp-pa-01`, `mp-pc-01`, `mp-pf-02`, `mp-wa-02`, `mp-pa-02`, `mp-pp-02`, `mp-pc-02`), while frontend `catalogue.ts` defines **6 category products** (`mp-albums-01`, `mp-frames-01`, `mp-calendars-01`, `mp-polaroids-01`, `mp-mini-01`, `mp-journal-01`) with `sizeOptions` + `photoCountPrices` + variant stock keys, plus **10 `COMBO_COLLECTIONS`** in `combos.ts` that are absent from `photo_catalogue`.
   - `catalogueParamsSchema` only allows `[a-zA-Z0-9_-]+` (blocks combo slugs unless mapped/allowed).
3. **Auth (`POST /api/v1/auth/register` & `/login`)**:
   - `/auth/register` ignores `name`, `phone`, and `referralCode`.
   - `/auth/login` and `/auth/me` do not yet resolve `role` (`customer`, `ambassador`, `manufacturer`, `admin`) or enforce `active = true`.
   - No `POST /api/v1/auth/logout`, `/auth/forgot-password`, or `/auth/change-password` endpoints.
4. **Orders Read (`GET /api/v1/orders*` vs `/profile`)**:
   - `GET /api/v1/orders` omits `items[]` (only `GET /orders/:id` returns items), and backend returns UUID `id` + `requestId` + `stage: string | null` + `OrderHistoryEntry[]` (`changedAt`), whereas frontend `CustomerOrder` renders `orderNumber`, `date`, `stageIndex (0..8)`, `estimatedDispatch`, and item thumbnails (`dataUrl` -> needs signed URLs).

### 3.2 Missing Backend API Endpoints by Portal
- **Customer Portal**:
  - `PUT / PATCH /api/v1/customers/me` (profile update â€” currently blocked by missing `UPDATE` grant on `photo_profiles`)
  - `POST /api/v1/orders/checkout` (server-side price/GST/stock validation, Drive links + uploaded `storagePath` validation, `request_id` idempotency, calling `photography_private.checkout` / `checkout_referred`)
  - `GET /api/v1/reviews` & `POST /api/v1/reviews` (`photo_reviews` exists!)
  - `GET /api/v1/support/tickets` & `POST /api/v1/support/tickets` (`photo_support` exists!)
  - `GET /api/v1/ambassadors/applications/me` & `POST /api/v1/ambassadors/applications` (`photo_applications` exists! Must include `college` & `pincode` fields)
- **Auth & RBAC (Shared)**:
  - `GET /api/v1/auth/me` extended with verified `{ role, active, profileId }` (from DB under RLS)
  - `POST /api/v1/auth/forgot-password`, `POST /api/v1/auth/reset-password` (or `PATCH /auth/password`), `POST /api/v1/auth/logout`
- **Ambassador Portal (`/api/v1/ambassador/*`, `requireRole('ambassador')`)**:
  - `GET / PATCH /api/v1/ambassador/me` (profile details & college)
  - `GET /api/v1/ambassador/dashboard` (KPIs, referral code/link metadata, commission totals)
  - `GET /api/v1/ambassador/customers` & `GET /api/v1/ambassador/orders` (strictly attributed to ambassador's referral code)
  - `GET /api/v1/ambassador/commissions` & `GET / POST /api/v1/ambassador/payouts` (server-computed `2%` commissions & payout requests)
  - `GET /api/v1/ambassador/posts`, `GET /api/v1/ambassador/posts/:id` (college-targeted published admin posts)
  - `GET / PATCH /api/v1/ambassador/notifications` (order/customer + post notifications)
  - `GET /api/v1/ambassador/catalogue` & `:id` / `combos/:slug` (published products/combos with live stock & paused flags)
- **Manufacturer Portal (`/api/v1/manufacturer/*`, `requireRole('manufacturer')`)**:
  - `GET /api/v1/manufacturer/me` (staff profile)
  - `GET /api/v1/manufacturer/dashboard` (production KPIs & recent orders)
  - `GET /api/v1/manufacturer/orders`, `GET /api/v1/manufacturer/orders/:id`, `PATCH /api/v1/manufacturer/orders/:id/stage` (1-step advance/revert with required revert reason, `"Delivered"` locked)
  - `POST /api/v1/manufacturer/uploads/signed-urls` (or `/api/v1/staff/uploads/signed-urls` for order ZIP photo export under Storage RLS)
  - `GET /api/v1/manufacturer/catalogue`, `GET /api/v1/manufacturer/catalogue/:id`, `PATCH /api/v1/manufacturer/catalogue/:id/pause`, `PATCH /api/v1/manufacturer/inventory` + `GET /api/v1/manufacturer/stock-movements` (`photo_stock_history` exists!)
  - `GET /api/v1/manufacturer/support`, `PATCH /api/v1/manufacturer/support/:id` (`In Review` / `Resolved`)
  - *(Note: Verify whether `ManufacturerAmbassadorApplications` component is dead code or kept inactive, since UI & specs assign application review to Admin/Manufacturer.)*
- **Admin Portal (`/api/v1/admin/*`, `requireRole('admin')`)**:
  - `GET / PATCH /api/v1/admin/me` & admin avatar upload
  - `GET /api/v1/admin/dashboard` (KPIs & recent audit activity)
  - `GET / PUT / PATCH /api/v1/admin/catalogue` & `/catalogue/:id` (products/combos edits + pause/publish)
  - `GET /api/v1/admin/stock` & `/admin/stock/movements`
  - `GET /api/v1/admin/orders`, `GET /api/v1/admin/orders/:id`, `PATCH /api/v1/admin/orders/:id/stage`, `PATCH /api/v1/admin/orders/:id/payment` (`Confirmed` / `Refunded`), `POST /api/v1/admin/orders/signed-urls` (or shared staff ZIP endpoint)
  - `GET /api/v1/admin/customers`, `GET /api/v1/admin/customers/:id`, `PATCH /api/v1/admin/customers/:id/status`
  - `GET / POST /api/v1/admin/ambassadors`, `GET /api/v1/admin/ambassadors/:id`, `PATCH /api/v1/admin/ambassadors/:id/status`, `PATCH /api/v1/admin/ambassadors/:id/college`, `GET /api/v1/admin/ambassadors/applications`, `POST / PATCH .../applications/:id/approve` & `/reject`
  - `GET /api/v1/admin/payments/overview`, `GET /api/v1/admin/payouts`, `PATCH /api/v1/admin/payouts/:id/pay` (bank/UPI reference + server commission guard)
  - `GET / POST /api/v1/admin/manufacturers`, `GET /api/v1/admin/manufacturers/:id`, `PATCH /api/v1/admin/manufacturers/:id/status`, order manufacturer assignment
  - `GET / POST /api/v1/admin/posts`, `POST /api/v1/admin/posts/images`, `GET /api/v1/admin/colleges` (Campus Outreach composer + notifications fan-out)
  - `GET /api/v1/admin/histories` (filterable by category: `Customers`, `Ambassadors`, `Manufacturers`, `Orders`, `Payments`, `Admin`, `Posts`)

---

## 4. Complete Frontend-to-Backend Mapping

| Portal | Frontend Route(s) | Target Backend Endpoint(s) | Auth / Role |
|---|---|---|---|
| Public | `/`, `/products`, `/products/[id]`, `/combos/[slug]` | `GET /api/v1/catalogue`, `GET /api/v1/catalogue/:id` (+ combos) | Public |
| Public / Cust | `/products/[id]/reviews`, `/support` | `GET / POST /api/v1/reviews`, `GET / POST /api/v1/support/tickets` | Public GET; Auth/Rate-Limited POST |
| Customer | `/customer/auth` (`/auth`) | `POST /api/v1/auth/login`, `/register`, `/logout`, `/forgot-password` | Public -> `customer` |
| Customer | `/wishlist`, `/profile` (Details & Addresses) | `GET/PUT /api/v1/customers/me`, `GET/PUT /api/v1/customers/me/state` | `customer` |
| Customer | `/cart`, `CustomerPhotoUpload`, `MultiPhotoUploadField`, `PhotoUploadOrderModal` | `GET/PUT /api/v1/cart`, `POST /api/v1/uploads/photos`, `/signed-urls` | `customer` |
| Customer | `/checkout`, `/profile` (Orders tab) | `POST /api/v1/orders/checkout`, `GET /api/v1/orders`, `/:id`, `/:id/history` | `customer` |
| Customer | `/apply-ambassador` | `GET/POST /api/v1/ambassadors/applications` | `customer` |
| Ambassador | `/ambassador` | Public marketing page (no API required) | Public |
| Ambassador | `/ambassador/auth` | `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `/forgot-password` | `ambassador` |
| Ambassador | `/ambassador/dashboard`, `/ambassador/posts/[id]` | `GET /api/v1/ambassador/dashboard`, `/customers`, `/orders`, `/commissions`, `POST /payouts`, `GET/PATCH /me`, `/posts*`, `/notifications*` | `ambassador` |
| Ambassador | `/ambassador/showcase*` | `GET /api/v1/ambassador/catalogue*` + `/auth/me` session verification | `ambassador` |
| Manufacturer | `/manufacturer/login` | `POST /api/v1/auth/login`, `GET /api/v1/auth/me` *(retire `/api/manufacturer/*`)* | `manufacturer` |
| Manufacturer | `/manufacturer/dashboard`, `/manufacturer/orders/[id]` | `GET /api/v1/manufacturer/dashboard`, `/me`, `/orders*`, `PATCH /orders/:id/stage`, `/support*`, `POST /staff/uploads/signed-urls` | `manufacturer` |
| Manufacturer | `/manufacturer/products*`, `ManufacturerInventoryModal` | `GET /api/v1/manufacturer/catalogue*`, `PATCH .../pause`, `PATCH /inventory`, `GET /stock-movements` | `manufacturer` |
| Admin | `/admin/login`, `/admin/dashboard/layout`, `/admin/dashboard/profile` | `POST /api/v1/auth/login`, `GET /api/v1/auth/me`, `GET/PATCH /api/v1/admin/me`, `/auth/change-password` | `admin` |
| Admin | `/admin/dashboard`, `/histories` | `GET /api/v1/admin/dashboard`, `GET /api/v1/admin/histories` | `admin` |
| Admin | `/admin/dashboard/products`, `/stock` | `GET/PUT/PATCH /api/v1/admin/catalogue*`, `GET /api/v1/admin/stock*` | `admin` |
| Admin | `/admin/dashboard/orders*`, `/payments-alerts` | `GET/PATCH /api/v1/admin/orders*`, `GET/PATCH /api/v1/admin/payments*`, `PATCH /payouts/:id/pay`, `POST /staff/uploads/signed-urls` | `admin` |
| Admin | `/admin/dashboard/customers*`, `/ambassadors*`, `/manufacturers*` | `/api/v1/admin/customers*`, `/api/v1/admin/ambassadors*`, `/api/v1/admin/manufacturers*` | `admin` |
| Admin | `/admin/dashboard/posts` + `AdminPostComposerModal` | `GET /api/v1/admin/colleges`, `GET/POST /api/v1/admin/posts*` | `admin` |

---

## 5. Database Table, Function & Storage Mapping (Read-Only Verified)

### 5.1 Verified Existing Supabase Objects
All **14 existing `public` tables** in project `mgdvudcaqrdccatienmn` were confirmed via read-only publishable-key probes (`42501` = table exists under RLS/grants; `PGRST205` = absent):

| Existing Object | Observed Access (`anon` key) | Mapped Workflows | Verified Notes / Gaps |
|---|---|---|---|
| `public.photo_catalogue` | `OK` (`10` published rows) | Catalogue, Search, Stock, Pause, Admin Catalogue | Columns verified: `id`, `details` (JSONB), `price`, `stock`, `published`, `paused`. Contains 10 legacy items (`mp-wa-*`, `mp-pf-*`, etc.); lacks variant stock keys & frontend's 10 `COMBO_COLLECTIONS` |
| `public.photo_profiles` | `42501` (exists, auth RLS) | Customer & User Profiles, Auth Roles | Readable under user JWT RLS; **lacks `UPDATE` grant**; columns/signup trigger need SQL Editor inspection; check role/status column alignment with `photo_staff` |
| `public.photo_customer_state` | `42501` (exists, auth RLS) | Saved Addresses & Wishlist | Actively used by `GET/PUT /api/v1/customers/me/state` (`addresses`, `wishlist`) |
| `public.photo_saved_cart` | `42501` (exists, auth RLS) | Saved Shopping Cart | Actively used by `GET/PUT /api/v1/cart` (`items` JSONB) |
| `public.photo_orders` | `42501` (exists, auth RLS) | Checkout, Order Read, Stage Tracking, Admin/Mfg Orders | Verified columns: `id`, `customer_id`, `request_id`, `created_at`, `customer_name`, `customer_email`, `customer_phone`, `delivery_address`, `delivery_notes`, `stage`, `subtotal`, `gst`, `payment_method`. **Missing** verified columns for `payment_status`, `payment_confirmed_at`, `manufacturer_id`, `order_number` (check if stored or if `request_id`/derived ID is used) |
| `public.photo_order_items` | `42501` (exists, auth RLS) | Order Items, Photo Refs, Drive Links | Verified columns: `id`, `order_id`, `product_id`, `snapshot`, `qty`, `price`, `options`, `photo_path`. **Gap:** Single `photo_path` vs multi-photo arrays / `googleDriveLink` |
| `public.photo_order_history` | `42501` (exists, auth RLS) | 9-Stage Production Timeline & Revert Reasons | Verified columns: `id`, `order_id`, `stage`, `changed_at`. **Check:** whether a `reason`/`actor` column exists for revert reasons |
| `public.photo_referral_orders` | `42501` (exists, auth RLS) | Ambassador Referral Attribution & Commissions | Schema & RLS unverified; needed by `checkout_referred` & ambassador commission ledger |
| `public.photo_ambassadors` | `42501` (exists, auth RLS) | Ambassador Directory, Profiles, Referral Code, College | Schema & RLS unverified (`college`, `pincode`, `active`, `social`, `bio`, `referral_code`) |
| `public.photo_applications` | `42501` (exists, auth RLS) | Customer -> Ambassador Applications & Admin Review | Schema & RLS unverified (`college`, `pincode`, `is_custom_college`, `social_links`, `reason`, `experience`, `status`, `review_notes`) |
| `public.photo_reviews` | `42501` (exists, auth RLS) | Product Reviews & Ratings (`/support`, `/products/[id]/reviews`) | Schema & RLS unverified |
| `public.photo_support` | `42501` (exists, auth RLS) | Customer Support Tickets & Manufacturer Ticket Triage | Schema & RLS unverified |
| `public.photo_staff` | `42501` (exists, auth RLS) | Manufacturer & Admin Role / Account Mapping | Schema & RLS unverified (likely maps `auth.users` / profiles to `admin`/`manufacturer` staff records!) |
| `public.photo_stock_history` | `42501` (exists, auth RLS) | Manufacturer Stock Adjustments & Admin Stock Audit | Schema & RLS unverified (existing table matching frontend `StockMovement`) |
| `photography_private.checkout` & `.checkout_referred` | `401` OpenAPI (private) | Atomic Checkout, Tax/Total Calc, Stock Decrement, Idempotency | Exact argument signatures & return shapes must be verified in Supabase SQL Editor |
| Bucket `photo-order-images` | Private Storage | Customer Frame/Calendar Photo Uploads & Staff ZIPs | Allows `<userId>/<uuid>.<ext>` owner access; **lacks staff (`manufacturer`/`admin`) read RLS policy** |

### 5.2 Missing Database Objects (`PGRST205` â€” Confirmed Absent from `public`)
The following frontend workflows have **no matching table detected** among the 14 existing public tables (must be approved before migration):
1. **Ambassador Payout Requests & Settlements** (`photo_ambassador_payouts` or similar â€” `requestAmbassadorPayout`, `markAmbassadorPayoutPaid`, `transaction_reference`, `Requested`/`Paid`/`Rejected`).
2. **Campus Outreach Posts & Post Notifications** (`photo_posts`, `photo_ambassador_post_notifications` or `photo_notifications` â€” supporting text/gallery posts, college targeting, ambassador recipient list, images in private/public Storage).
3. **Global Admin Audit Activity Log** (`photo_admin_activity` â€” audit trail across `Customers`, `Ambassadors`, `Manufacturers`, `Orders`, `Payments`, `Admin`, `Posts`, unless derivable or stored alongside existing logs).
4. **Missing Columns / Grants on Existing Tables** (pending read-only schema inspection): `payment_status`/`payment_confirmed_at`/`manufacturer_id` on `photo_orders`; `college`/`pincode` on `photo_ambassadors`/`photo_applications`; `reason`/`actor` on `photo_order_history`; `UPDATE` grant on safe customer profile fields in `photo_profiles`.

---

## 6. Security Requirements

1. **Zero Trust on Client Identity or Prices:** Ignore client-sent `user_id`, `role`, `status`, `subtotal`, `gst`, `total`, `commission`, or `stock`; compute all financials, stock decrements, and 2% commissions server/DB-side.
2. **RBAC + Active-Status Enforcement:** Use Supabase Auth JWTs + PostgreSQL-authoritative roles (`photo_profiles` / `photo_staff`) via `requireRole(...allowedRoles)` middleware, verifying `active === true` on every request (`403 ACCOUNT_INACTIVE`) and strict non-hierarchical isolation (`403 INSUFFICIENT_PERMISSIONS`).
3. **No Secret / Service-Role Leakage:** Continue operating strictly with `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY` + user-scoped RLS clients (`req.supabase`), zero secrets in logs or API responses, and no hardcoded demo passwords or `localStorage` credential stores.
4. **Cross-Portal Token Isolation on Frontend:** Pass role-scoped Bearer tokens explicitly per portal client in `apiClient.ts` so signing into multiple portals in the same browser never attaches a Customer token to a Staff request.
5. **Upload & Link Safety:** Enforce magic-byte verification on direct image uploads (`Frames`, `Calendars`, Admin post gallery, avatars), enforce `https://drive.google.com/...` URL validation for Drive links, and add Storage RLS policies so only the owning customer and authorized staff (`manufacturer`/`admin`) can read `photo-order-images`.
6. **Eliminate URL PII Leaks:** Remove `?record=` serialized JSON query strings in Admin list/detail navigation and always load details by verified ID from backend APIs.
7. **Audit Logging:** Record privileged mutations (stage changes, revert reasons, payment confirmations, refunds, payout settlements, status toggles, stock updates, post publishing) in an immutable server-side audit table.

---

## 7. Phased Implementation Plan

1. **Phase 1 (Complete):** Project audit & API mapping (`backend/PROJECT_API_AUDIT.md`).
2. **Phase 2:** Resolve the **11 `UU` Git merge conflict files** cleanly in `frontend/`, preserving both `subha` UI/feature updates (Drive links, Campus Posts, College/Pincode, ESLint config) and `karthi` fixes/backend integration; verify `frontend` `tsc`, `lint`, `build`.
3. **Phase 3 (Database Inspection + Auth & RBAC):** Inspect exact Supabase schemas/triggers/policies via approved SQL Editor output; wire DB-backed `AccessContextResolver` into `authorize.ts` + `/auth/login` + `/auth/me`; add password recovery/change & portal-scoped frontend session management; remove hardcoded Admin/Manufacturer/Ambassador credentials.
4. **Phase 4 (Customer APIs Completion):** Update `cart.schema.ts` for `googleDriveLink`/`submissionType`, reconcile `photo_catalogue` + combos, implement `PUT /customers/me` (pending grant), `POST /orders/checkout` (via `checkout`/`checkout_referred` RPC + `request_id` idempotency), `/reviews`, `/support/tickets`, `/ambassadors/applications`, and wire Customer photo uploads (`photoUpload.ts` -> `/uploads/photos` + signed URLs) & `clearCart()` after checkout.
5. **Phase 5 (Admin APIs):** Implement `/api/v1/admin/*` endpoints for dashboard KPIs, customer/ambassador/manufacturer management, orders/payment confirmation/refunds, payout settlements, catalogue/stock views, campus outreach posts, audit histories, and staff ZIP signed URLs.
6. **Phase 6 (Ambassador APIs):** Implement `/api/v1/ambassador/*` endpoints for scoped referred customers, attributed orders, 2% commission ledger, payout requests, campus outreach posts & notifications, profile updates, and showcase.
7. **Phase 7 (Manufacturer APIs):** Implement `/api/v1/manufacturer/*` endpoints for assigned/studio orders, stage progression/reversion, photo ZIP signed URLs, product/combo pause & stock movements, support ticket triage, and staff profile.
8. **Phase 8 (Frontend Demo Removal & Full Integration):** Remove `DEMO_MANUFACTURER_ACCOUNTS`, `manufacturer-auth.ts`, `cryptoAuth.ts`, `/api/manufacturer/*`, plaintext `localStorage` business records, `?record=` PII links, and connect all 4 portals cleanly to `apiClient` while preserving UI/UX and `"Unable to connect to server. Please try again."` handling.
9. **Phase 9 (Approved Database Migrations):** Present exact migration SQL (missing payout/post/activity tables, missing columns, `photo_profiles` UPDATE grants, staff RLS, Storage policies), wait for explicit approval, and verify RLS under every role.
10. **Phase 10 (Testing):** Full unit, integration, RBAC isolation, cross-tenant security, duplicate-checkout idempotency, performance/pagination checks (`5,000` DAU scale), backend `typecheck`/`test`/`build`, and frontend `tsc`/`lint`/`build`.
11. **Phase 11 (Documentation):** Update `README.md`, `backend/README.md`, and API documentation to reflect the final implementation.

---

## 8. Immediate Dependencies & Unresolved Items Requiring Input

1. **Git Conflicts (11 `UU` files â€” Phase 2):** Awaiting confirmation to resolve the 11 conflicted frontend files first (`admin/dashboard/layout.tsx`, `admin/dashboard/manufacturers/[id]/page.tsx`, `admin/dashboard/profile/page.tsx`, `ambassador/dashboard/page.tsx`, `manufacturer/products/page.tsx`, `manufacturer/products/[id]/page.tsx`, `manufacturer/products/combos/[slug]/page.tsx`, `ManufacturerAuthGate.tsx`, `ManufacturerInventoryModal.tsx`, `AdminModulePage.tsx`, `AdminPaymentsPage.tsx`).
2. **Unobservable Supabase Internal Schemas:** Because `anon`/publishable keys return `42501`/`401` on `information_schema` and non-public tables, please run a **read-only** schema inspection in the **Supabase Dashboard SQL Editor** for:
   - Exact columns & constraints of all **14 existing `public` tables** (`photo_catalogue`, `photo_profiles`, `photo_customer_state`, `photo_saved_cart`, `photo_orders`, `photo_order_items`, `photo_order_history`, `photo_referral_orders`, `photo_ambassadors`, `photo_reviews`, `photo_applications`, `photo_support`, `photo_staff`, `photo_stock_history`),
   - Definitions of `photography_private.checkout` and `photography_private.checkout_referred` (and signup triggers on `auth.users`),
   - All `pg_policies` on those 14 tables and `storage.objects` (`photo-order-images`).
3. **Catalogue Alignment:** Decide whether `photo_catalogue` should be updated/seeded with the 6 current frontend product categories (`Albums`, `Frames`, `Calendars`, `Polaroids`, `Mini Albums`, `Journal Books`) + 10 `COMBO_COLLECTIONS` + variant stock structure, or kept aligned via an explicit schema migration.
4. **Missing Database Tables Approval:** Confirm creation/grants (in Phase 9) for Ambassador Payouts, Campus Outreach Posts + Notifications, Admin Audit Activity Log, `payment_status`/`manufacturer_id` on `photo_orders`, and Staff read policies on `photo-order-images`.

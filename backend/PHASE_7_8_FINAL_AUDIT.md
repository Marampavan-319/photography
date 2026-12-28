# Phase 7.8 â€” Final Backend Security and Regression Audit

**Project:** `D:\memories\photography\backend`
**Audit Type:** Read-Only Final Security & Regression Audit (Phases 7.1 â€“ 7.7)
**Validation Baseline:** `npm run typecheck` (exit `0`), `npm test` (exit `0`, **38 test files / 313 tests passed**), `npm run build` (exit `0`), `npm audit --omit=dev` (exit `0`, `0` vulnerabilities).

---

## 1. Overall Backend Readiness Assessment

- **Authentication, Customer APIs, and Ambassador Read/Profile APIs:** Production-ready for currently deployed database tables. JWT verification (`auth.getUser`), request-scoped RLS Supabase clients (`createRequestScopedSupabaseClient`), strict Zod validation, rate limiting, PII redaction (`REDACTED_FIELDS`), and fail-closed RBAC (`resolveVerifiedAccessContext`, `createRequireRoleMiddleware`) are implemented and integration-tested.
- **Manufacturer and Admin Portals:** **Safe, fail-closed internal preparation complete â€” NOT ready for HTTP route exposure.** All domain logic, DTOs, `.strict()` Zod schemas, pure mappers, and guard-enforced services are implemented and unit-tested, with every privileged capability gated behind `DEFAULT_STAFF_DATABASE_GATES` (`false`) and `DEFAULT_ORDER_STAGE_RUNTIME_CONFIG` (`'0-7'`, `stage8ContractVerified: false`). Zero `/api/v1/manufacturer/*` or `/api/v1/admin/*` controllers or routes exist or are mounted in [src/routes/index.ts](file:///D:/memories/photography/backend/src/routes/index.ts).
- **RLS & Secrets Posture:** Zero `SUPABASE_SERVICE_ROLE_KEY` or `service_role` client usage exists anywhere in `src/` (only listed in `REDACTED_FIELDS` in [src/config/logger.ts](file:///D:/memories/photography/backend/src/config/logger.ts#L36)). All tests run exclusively against mocks with zero live database mutations.

---

## 2. Audit Findings by Severity

### Critical

*None identified in the backend application codebase.* Fail-closed RBAC (`resolveVerifiedAccessContext` returning `null` for unseparated `photo_staff`), `DEFAULT_STAFF_DATABASE_GATES` (`false`), and unmounted Admin/Manufacturer routes prevent privilege escalation in the current deployment.

*(Database-side critical prerequisite: in [20261214044209_mindful_photography.sql](file:///D:/memories/photography/backend/supabase/migrations/20261214044209_mindful_photography.sql#L174-L214), `photography_private.operation()` checks generic `photography_private.staff()` rather than an Admin vs Manufacturer role, and `photo_orders` / `photo_download_scoped` grant read/download access to generic `staff()`. This is neutralized by backend routes remaining unmounted and RPC gates defaulting to `false`, and is tracked under High DB-dependency findings below.)*

---

### High

#### H1. Generic `staff()` Authorization in Live Database Blocks Safe Admin/Manufacturer Exposure
- **File & Functions:** [src/services/access.service.ts](file:///D:/memories/photography/backend/src/services/access.service.ts) (`resolveVerifiedAccessContext`), [src/repositories/access.repository.ts](file:///D:/memories/photography/backend/src/repositories/access.repository.ts) (`fetchAccessContextRows`), and SQL baseline [20261214044209_mindful_photography.sql](file:///D:/memories/photography/backend/supabase/migrations/20261214044209_mindful_photography.sql#L11-L13,L94-L133,L174-L220).
- **What is wrong or missing:** `public.photo_staff` only has `(user_id, active)` with no `role` column, and PostgreSQL RLS/RPCs (`orders_read`, `photo_download_scoped`, `photography_private.operation`, `review_queue()`) grant unrestricted access to any active `photo_staff` member.
- **Security / functional impact:** Exposing Admin or Manufacturer routes before DB role separation would allow a Manufacturer user to invoke Admin SQL mutations (`review_application`, `set_ambassador`, `set_customer`, `publish_review`) or read unassigned orders/photos. Currently prevented because `resolveVerifiedAccessContext` returns `null` (`403`) for active `photo_staff` and no staff routes are mounted.
- **Fixable without DB changes?** **No.**
- **Database dependency:** Add `photo_staff.role` (`admin` \| `manufacturer`), `photography_private.has_staff_role(text)`, Manufacturer-scoped RLS (`photo_orders.manufacturer_id = auth.uid()`), and Admin-only guards on all Admin RPCs.

#### H2. Financial & Stage Optimistic Guards Need Transactional Atomicity in PostgreSQL
- **File & Functions:** [src/services/admin.service.ts](file:///D:/memories/photography/backend/src/services/admin.service.ts) (`settleAmbassadorPayout`, `recordAdminOrderPayment`, `transitionAdminOrderStage`) and [src/services/manufacturer.service.ts](file:///D:/memories/photography/backend/src/services/manufacturer.service.ts) (`transitionManufacturerOrderStage`).
- **What is wrong or missing:** Balance verification (`payout.amount <= balance.settleableBalance`), payment state transitions (`Pending -> Confirmed -> Refunded`), and optimistic stage concurrency (`orderAccess.stageIndex === expectedStage`) are currently validated in TypeScript services before calling repository interfaces.
- **Security / functional impact:** When concrete SQL repositories are implemented, non-atomic read-then-write checks in Node.js alone would be vulnerable to concurrent payout double-settlement or refund-before-settlement races.
- **Fixable without DB changes?** **No.**
- **Database dependency:** Concrete `settlePayout`, `recordOrderPayment`, and `executeStageTransition` PostgreSQL `SECURITY DEFINER` RPCs must execute `SELECT ... FOR UPDATE` row locks, re-verify balance/status/stage inside the same transaction, and update conditionally (`WHERE status = 'Requested'`, `WHERE stage = expectedStage`).

#### H3. Customer Checkout Endpoint (`POST /api/v1/orders` / Checkout) Not Yet Implemented in Backend
- **File & Functions:** [src/routes/orders.routes.ts](file:///D:/memories/photography/backend/src/routes/orders.routes.ts), [src/routes/index.ts](file:///D:/memories/photography/backend/src/routes/index.ts).
- **What is wrong or missing:** Customer order read endpoints (`GET /api/v1/orders`, `/:id`, `/:id/history`) exist, but no `POST /api/v1/orders` checkout endpoint calling `photo_checkout` / `photo_checkout_referred` exists yet in Express routes/services.
- **Security / functional impact:** Frontend checkout and end-to-end Customer -> Ambassador referral -> Manufacturer/Admin order flows cannot be completed through the backend API yet.
- **Fixable without DB changes?** **Partially** â€” single-photo checkout is supported by `photo_checkout` / `photo_checkout_referred` in existing DB, while multi-photo, Google Drive links, combo pricing, and `0..8` stages require DB teammate extensions.
- **Database dependency:** `photo_orders` / `photo_order_items` extensions for multi-photo, Drive links, combo tiers, and payment status tracking.

---

### Medium

#### M1. Concrete Supabase Repositories, Controllers, and Express Integration Suites Pending for Manufacturer & Admin
- **File & Functions:** [src/repositories/manufacturer.repository.ts](file:///D:/memories/photography/backend/src/repositories/manufacturer.repository.ts), [src/repositories/admin.repository.ts](file:///D:/memories/photography/backend/src/repositories/admin.repository.ts), [src/routes/index.ts](file:///D:/memories/photography/backend/src/routes/index.ts).
- **What is wrong or missing:** All Manufacturer and Admin repositories are typed interfaces + pure row mappers; zero concrete `client.from(...)` / `client.rpc(...)` repository implementations, controllers, routes, or Supertest route integration tests exist yet.
- **Security / functional impact:** Admin and Manufacturer portals cannot consume backend APIs until concrete repositories and routes are wired, and HTTP-level middleware behavior (rate limiters, `validateRequest`, status codes) is only verified for Customer/Ambassador routes and ephemeral test routes in [tests/integration/staff-security.integration.test.ts](file:///D:/memories/photography/backend/tests/integration/staff-security.integration.test.ts).
- **Fixable without DB changes?** **No** (for live queries/route exposure, since DB role/schema contracts are required first).
- **Database dependency:** Completed Staff RBAC, order assignment, payout, post, notification, and activity schema contracts.

#### M2. Uncreated Future Table Names & Constraint Incompatibilities (Including `photo_ambassadors.application_id NOT NULL`)
- **File & Functions:** [src/types/staff.ts](file:///D:/memories/photography/backend/src/types/staff.ts) (`STAFF_ACTIVATION_BLOCKERS`), [src/services/admin.service.ts](file:///D:/memories/photography/backend/src/services/admin.service.ts) (`createAdminAmbassador`, `listAdminPayouts`, `createAdminPost`, `listAdminNotifications`, `listAdminHistories`), and [20261214044209_mindful_photography.sql](file:///D:/memories/photography/backend/supabase/migrations/20261214044209_mindful_photography.sql#L57).
- **What is wrong or missing:** `photo_ambassadors.application_id` is `NOT NULL UNIQUE` in PostgreSQL (blocking direct `createAdminAmbassador` without an application), and tables for payouts, campus posts, post notification targets, multi-photo attachments, and admin activity history do not exist in migrations yet.
- **Security / functional impact:** Attempting direct ambassador provisioning or post/payout/notification persistence will fail at PostgreSQL constraint/table level until migrated.
- **Fixable without DB changes?** **No.**
- **Database dependency:** Database teammate must make `photo_ambassadors.application_id` nullable (or link a synthetic application in RPC) and finalize canonical table names for payouts, posts, notifications, item photos, and activity logs.

#### M3. Duplicate Status-Update Wrapper Boilerplate & Unimplemented Positive-Path Unit Tests in Admin Services
- **File & Functions:** [src/services/admin.service.ts](file:///D:/memories/photography/backend/src/services/admin.service.ts) (`updateCustomerAccountStatus`, `updateAmbassadorAccountStatus`, `updateManufacturerAccountStatus`) and [tests/unit/admin.foundation.test.ts](file:///D:/memories/photography/backend/tests/unit/admin.foundation.test.ts).
- **What is wrong or missing:** While `parseTargetIdAndStatus` shares parameter parsing and self-deactivation checks, the three status-update functions repeat the gate-check + repository call pattern. Additionally, several positive service paths (`getAdminDashboardSummary`, `updateAdminProfile`, `listAdminCustomers`, `listAdminAmbassadors`, `getAdminAmbassadorDetail`, `listAdminManufacturers`, `getAdminManufacturerDetail`, `listAdminOrders`, `getAdminOrderDetail`, `getAdminPaymentsOverview`, `listAdminPayouts`, `settleAmbassadorPayout` happy path, `listAdminCatalogue`, `toggleAdminProductPause`, `adjustAdminProductStock`, `listAdminStockHistory`, `listAdminPosts`) do not yet have dedicated unit assertions in [admin.foundation.test.ts](file:///D:/memories/photography/backend/tests/unit/admin.foundation.test.ts).
- **Security / functional impact:** Low security risk (gates and `.strict()` schemas are shared), moderate regression risk when concrete repositories are plugged in.
- **Fixable without DB changes?** **Yes** (pure backend refactoring & unit tests).

---

### Low

#### L1. Ambassador Accounts Cannot Access Customer Shopping Endpoints Under Current `requireRole('customer')`
- **File & Functions:** [src/routes/customer.routes.ts](file:///D:/memories/photography/backend/src/routes/customer.routes.ts#L32), [src/routes/orders.routes.ts](file:///D:/memories/photography/backend/src/routes/orders.routes.ts#L29), [src/routes/uploads.routes.ts](file:///D:/memories/photography/backend/src/routes/uploads.routes.ts#L34).
- **What is wrong or missing:** `resolveVerifiedAccessContext` assigns `'ambassador'` (never `'customer'`) to users present in `photo_ambassadors`, and Customer shopping/upload/order routes enforce `requireRole('customer')` strictly.
- **Security / functional impact:** Prevents unintended customer-route access for Ambassadors today, but means an Ambassador cannot place personal orders or upload customer photos unless shopping endpoints intentionally allow `requireRole('customer', 'ambassador')`.
- **Fixable without DB changes?** **Yes** (product policy decision + route role list update if personal ambassador shopping is desired).

#### L2. Minor Duplication in Customer Row Normalizers (`orders.repository.ts`)
- **File & Functions:** [src/repositories/orders.repository.ts](file:///D:/memories/photography/backend/src/repositories/orders.repository.ts#L36-L70) (`asStringOrNull`, `asNumber`).
- **What is wrong or missing:** `orders.repository.ts` now shares stage-label mapping (`mapRawOrderStageLabel`), while keeping small local helpers `asStringOrNull` and `asNumber` instead of importing from [src/utils/rowNormalization.ts](file:///D:/memories/photography/backend/src/utils/rowNormalization.ts).
- **Security / functional impact:** None; `orders.repository.ts` behavior is preserved and verified by 8 integration tests and 6 unit tests.
- **Fixable without DB changes?** **Yes.**

#### L3. Dedicated Admin Write / Signed-URL Rate Limiters Needed Upon Route Mounting
- **File & Functions:** [src/config/rateLimit.ts](file:///D:/memories/photography/backend/src/config/rateLimit.ts), [src/routes/index.ts](file:///D:/memories/photography/backend/src/routes/index.ts).
- **What is wrong or missing:** `rateLimiters` provides `api`, `auth`, `passwordReset`, `health`, `upload`, and `signedUrl`. When future Admin/Manufacturer photo signed-URL endpoints and sensitive Admin mutation routes are mounted, they must be attached to `rateLimiters.signedUrl` (or dedicated staff mutation limiters) rather than relying solely on the general `rateLimiters.api` limiter.
- **Security / functional impact:** Prevents signed-URL brute/burst abuse when staff routes go live.
- **Fixable without DB changes?** **Yes** (at future controller/route wiring time).

---

### Informational

1. **Order Stage Mode (`0-7` vs `0-8`) Safety Confirmed:** [src/utils/rowNormalization.ts](file:///D:/memories/photography/backend/src/utils/rowNormalization.ts) and [src/utils/manufacturerDomain.ts](file:///D:/memories/photography/backend/src/utils/manufacturerDomain.ts) default strictly to DB mode `'0-7'` (`stage 7 = Delivered`, advance/revert blocked at 7). Explicit `'0-8'` mode (`stage 7 = Delivery`, `stage 8 = Delivered`) throws `ServiceUnavailableError` unless `stage8ContractVerified: true` is supplied.
2. **Readiness Gates Safety Confirmed:** `DEFAULT_STAFF_DATABASE_GATES` in [src/types/staff.ts](file:///D:/memories/photography/backend/src/types/staff.ts) freezes `verifiedAdminRpcAvailable`, `verifiedRpcAvailable`, `verifiedMutationContractEnabled`, `staffStorageAuthEnabled`, and `stage8ContractVerified` to `false`. `assertVerifiedDatabaseGate` enforces strict `=== true` equality.
3. **Auth & Logging Hardening Confirmed:** `createSupabaseClient` and `createRequestScopedSupabaseClient` in [src/config/supabase.ts](file:///D:/memories/photography/backend/src/config/supabase.ts) use publishable key + `persistSession: false` and attach `Authorization: Bearer <token>` only after `auth.getUser` succeeds. [src/config/logger.ts](file:///D:/memories/photography/backend/src/config/logger.ts) redacts `password`, `currentPassword`, `newPassword`, `token`, `accessToken`, `refreshToken`, `file.buffer`, and Supabase keys.
4. **Pending DB Migration Drafts Directory:** `backend/supabase/` remains untracked/unpushed per project boundary rules; existing production baseline migrations in `backend/supabase/migrations/` were inspected read-only and unmodified.

---

## 3. Completed Backend Capabilities

- **Core Platform & Security:** Env config validation (`env.ts`), Helmet/CORS/body-limit middleware, centralized Pino logger with redaction (`logger.ts`), centralized safe error mapping (`AppError.ts`, `errorHandler.ts`, `supabaseError.ts`), granular rate limiters (`rateLimit.ts`), health endpoints (`GET /`, `GET /api/v1/health`).
- **Authentication & RBAC:** Register (with `name`/`phone` metadata), Login, `GET /me`, Logout, Forgot Password (with safe redirect URL validation and anti-enumeration), Password Update (with current-password / recovery checks), JWT verification (`authenticate.ts`), DB-backed `resolveVerifiedAccessContext`, `requireRole` (`authorize.ts`), `assertVerifiedManufacturer`, `assertVerifiedAdmin`, `assertVerifiedDatabaseGate`.
- **Customer & Ambassador APIs:** Public catalogue (`GET /catalogue`, `/:id`), Customer profile (`GET`/`PATCH /customers/me`, `GET`/`PUT /customers/me/state`), Cart (`GET`/`PUT /cart` with `lines` <-> `items`, Google Drive & submissionType support), Orders read (`GET /orders`, `/:id`, `/:id/history`), Photo Uploads (`POST /uploads/photos` magic-byte/MIME/size checks, `POST /uploads/photos/signed-urls`, `DELETE /uploads/photos` unattached-only), Reviews (`GET`/`POST /reviews` via `photo_submit_review`), Support (`GET`/`POST /support`), Ambassador applications & notifications (`GET /ambassador-applications/me`, `POST /ambassador-applications`, `GET /notifications`), Ambassador profile & referrals (`GET`/`PATCH /ambassadors/me`, `GET /ambassadors/me/referrals`).
- **Manufacturer & Admin Preparation:** Complete DTOs, `.strict()` Zod schemas, shared row normalizers (`rowNormalization.ts`), explicit `'0-7'` / `'0-8'` stage safety, fail-closed repository interfaces, PII-minimizing mappers, 2% commission & payout balance guards, Manufacturer services (including `fetchManufacturerProfile`), and Admin services (including `listAdminPendingReviews`, `moderateAdminReview`, `listAdminNotifications`, `createAdminNotification`).

---

## 4. Remaining Backend-Only Tasks (Before & Alongside DB Delivery)

1. Expand unit test coverage in [tests/unit/admin.foundation.test.ts](file:///D:/memories/photography/backend/tests/unit/admin.foundation.test.ts) for remaining positive Admin read/list/mutation service paths.
2. *(Optional cleanup)* Deduplicate `updateCustomerAccountStatus` / `updateAmbassadorAccountStatus` / `updateManufacturerAccountStatus` repository-call boilerplate in [src/services/admin.service.ts](file:///D:/memories/photography/backend/src/services/admin.service.ts).
3. *(After DB readiness)* Implement Customer `POST /api/v1/orders` checkout service/controller/route, concrete Manufacturer & Admin Supabase repositories, controllers, routers with dedicated rate limiters, and Express Supertest integration suites.

---

## 5. Database Teammate Requirements

1. **`photo_staff` & RBAC:** Add `role` (`'admin' | 'manufacturer'`), staff profile columns (`name`, `email`, `phone`, `city`, `address`, `avatar_url`, `created_at`), `photography_private.has_staff_role(text)`, and Admin-scoped `photo_staff` RLS.
2. **Hardened `photography_private.operation` & Reviews:** Restrict Admin-only actions (`review_application`, `set_ambassador`, `set_customer`, `publish_review`, `review_queue()`, reject review, payment confirm/refund, manufacturer assignment, payout settlement, catalogue edits) to `has_staff_role('admin')`.
3. **Orders, Items & Storage:** Add `photo_orders.manufacturer_id` (+ index), `order_number`, `payment_status`, `payment_confirmed_at`, `gateway_reference`; expand `stage` (`0..8`) if target 9-stage UI is adopted; add `photo_order_history` (`reason`, `actor_role`, `changed_by`) and `'revert'` SQL action; extend `photo_order_items` for Drive links, combo metadata, and multi-photo attachments; scope Manufacturer `orders_read` and `photo_download_scoped` RLS strictly to `manufacturer_id = auth.uid()`.
4. **Ambassadors, Catalogue, Support & New Tables:** Make `photo_ambassadors.application_id` nullable (or support Admin provisioning RPC); add `college`/`pincode`/`social`/`bio`/`tier`; reconcile 7 products + 10 combos in `photo_catalogue` + variant stock keys; add `'Resolved'` & `order_id` to `photo_support`; finalize canonical tables and atomic `FOR UPDATE` RPCs for payouts, campus posts, post/admin notifications, and admin audit histories.

---

## 6. Frontend Integration Blockers

- **Customer Checkout:** Blocked on `POST /api/v1/orders` backend checkout endpoint + DB multi-photo/Drive/combo support.
- **Manufacturer Portal:** All Manufacturer pages remain on local/demo data until DB role/assignment migrations + concrete repositories/routes are enabled (`GET/PATCH` endpoints currently unmounted).
- **Admin Portal:** All Admin pages remain unmounted/blocked until DB role separation, canonical payout/post/notification/activity tables, and atomic Admin RPCs are deployed.
- **Ambassador Personal Shopping:** Blocked if Ambassadors are expected to check out or upload photos via `/customers/*`, `/orders/*`, `/uploads/*` while those routes enforce `requireRole('customer')`.

---

## 7. Recommended Implementation Order

1. **Database Teammate Migrations:** Deploy staff role separation (`photo_staff.role`, `has_staff_role`), order assignment & `0..8`/revert/payment columns, nullable `photo_ambassadors.application_id`, canonical payout/post/notification/activity tables, Storage RLS, and atomic `FOR UPDATE` RPCs.
2. **Backend Concrete Repositories:** Implement live Supabase repositories for Manufacturer and Admin (plus `POST /api/v1/orders` checkout) and toggle only verified readiness flags + `stage8ContractVerified` (if `0..8` deployed).
3. **Controllers, Rate Limiters & Route Mounting:** Add Manufacturer and Admin controllers/routers (`authenticate` + `requireRole('manufacturer' | 'admin')` + `signedUrl`/mutation rate limiters) and mount them in [src/routes/index.ts](file:///D:/memories/photography/backend/src/routes/index.ts).
4. **Backend Integration & Positive Unit Tests:** Add Supertest integration suites for every new Manufacturer, Admin, and Checkout endpoint plus missing positive unit assertions.
5. **Frontend Portal Integration:** Wire Customer checkout and Manufacturer/Admin portals to live `/api/v1/*` endpoints.

---

## 8. Exact Test and Build Status

Executed in `D:\memories\photography\backend` during Phase 7.8:

| Check | Command | Exit Code | Result |
| :--- | :--- | :---: | :--- |
| Typecheck | `npm run typecheck` (`tsc --noEmit -p tsconfig.test.json`) | `0` | Pass (0 errors) |
| Test Suite | `npm test` (`vitest run`) | `0` | **38 test files passed, 313 tests passed** (`0` failed, `0` skipped) |
| Build | `npm run build` (`tsc -p tsconfig.json`) | `0` | Pass |
| Dependency Audit | `npm audit --omit=dev` | `0` | `0 vulnerabilities` |

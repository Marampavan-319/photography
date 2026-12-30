# Mindful Photography — Backend Integration Review

**Reference:** Pavan branch application baseline `9699b29` (27 December 2026). Express integration baseline: `2186a29` (25 December 2026). This is a development/test review, not a production certification. The previous December 22 review remains available in Git history.

## 1. Current architecture

Next.js frontend (port 3000) → server-side Next.js portal gateway → Express/TypeScript backend (port 4000) → Pavan Testing Supabase (PostgreSQL, Auth, Storage and role-aware database functions).

The imported Express backend is integrated with the Pavan application contracts. In `PAVAN_GATEWAY_ONLY=true` mode, the runtime exposes the verified gateway endpoints and health API, rather than the imported legacy API route surface.

| Active Express gateway contract | Purpose |
| --- | --- |
| `/api/v1/health` | Backend health/connectivity |
| `/api/v1/portal-session` | Sign-in, session restore and logout |
| `/api/v1/portal-data` | Authorized portal business operations |
| `/api/v1/pavan-staff` | Authorized staff/account management |

The frontend bridges these contracts through its same-origin server routes. Authentication and authorization are not delegated to UI appearance. Ambassador uses an admin-issued separate username; Manufacturer uses an authorized email account. Sessions are role-specific, server-managed and HttpOnly; browser session handles are not Supabase access tokens.

### Login resilience (29 December 2026)

The session gateway returns the role and profile already verified by Supabase on successful login or restore. The frontend uses this response rather than making another role-verification call; Ambassador username resolution uses one joined profile lookup. A failed login does not delete an existing role cookie. A temporary upstream failure (timeout, network error, rate limit or 5xx) denies the current request with a retryable response without invalidating other sessions. If a refresh succeeds but subsequent role verification is temporarily unavailable, the gateway preserves the rotated credential in the same HttpOnly cookie without reporting an authenticated success. Only definitive authentication or authorization rejection invalidates that role. Browser storage signals are scoped to the role; navigation/cache resets are not logout events.

Regression coverage: `backend/tests/integration/portal-session-resilience.integration.test.ts` and `frontend/tests/backend-adapter.test.cjs`. Authentication still requires a working connection; this is not an offline sign-in mechanism.

## 2. Local setup (Windows)

Use Pavan branch and the independent Pavan Testing project only. Refer to `frontend/.env.example` and `backend/.env.example` for the current variable names. Copy them to local environment files as appropriate; do not overwrite working local configuration.

- Frontend: public Supabase URL and publishable key; server-only `BACKEND_API_URL` and `PORTAL_GATEWAY_KEY`.
- Backend: Supabase URL/publishable key, required private service-role key for privileged operations, `PORTAL_GATEWAY_KEY` matching the frontend server, port 4000 and Pavan gateway mode. Keep private credentials outside version control; never expose them to browsers.
- Run the two services in separate terminals. Use `npm.cmd` in PowerShell if script execution policy blocks npm.ps1.

```powershell
# Terminal 1
cd backend
npm.cmd ci
npm.cmd run build
npm.cmd run start
# Alternative for backend development: npm.cmd run dev
```

```powershell
# Terminal 2
cd frontend
npm.cmd ci
npm.cmd run dev
```

Open http://localhost:3000. Both services must run; a stopped Express process can produce a 503 through the frontend gateway. Do not blindly reapply migrations to the existing Pavan test project. Review the contents of `supabase/legacy_migrations` and `supabase/staged` before applying any SQL to any new environment.

## 3. Integrated workflows and data ownership

- Customer: catalogue/SKU metadata, server-side pricing and stock, profile, addresses, cart, wishlist, reviews, photo upload, idempotent test checkout, order tracking, referral applications and support.
- Ambassador: separate approved identity, validated referrals, own orders, 2% test commission, payout requests, notifications and showcase access.
- Manufacturer: assigned orders only, private photo ZIP download, production/delivery stage controls, stock and support history, account profile.
- Admin: order assignment, catalogue/stock/customer management, Ambassador application approval and separate account provisioning, Manufacturer management, payment/payout recording, notifications and audit history.
- Private uploads and profile avatars remain protected. Customer prices, stock, persistent business records and authorization decisions remain database/backend-owned. Demo/test payment workflows do not charge money.

## 4. Verification evidence and scope

The December 25 integration review reported successful local Pavan development verification: 147/147 end-to-end checks in the initial A-to-Z review, 357 backend tests and frontend regression tests. The December 21–25 weekly report recorded 161 live integration checks and eight frontend regression suites. These are historical results from their respective test passes, not fresh results from this documentation revision.

Relevant verified scenarios included role-isolated login/restore/logout; wrong-role rejection; server-side price tampering rejection; invalid image rejection; valid photo upload and checkout; idempotency; authorized Manufacturer download/order transitions; stock and support synchronization; referral attribution and test payout; Admin directory access restrictions. Temporary test data was removed after the relevant tests; no live payment or payout was processed.

The earlier controlled local load baseline was 108 requests with no HTTP errors; 20 concurrent requests had p95 latency of 728 ms. This does not establish production-scale capacity.

On December 27, the approved responsive customer hero, highlights and combo-card refinements were implemented and checked at mobile/desktop sizes. The hero is a CSS/JS coverflow with real HTML content, not an embedded MP4. TypeScript and targeted lint checks passed during that UI work. The latest documentation update does not alter application logic or rerun the full integration suite.

## 5. Known follow-up and production readiness

- Ambassador sign-in performs a second role verification during frontend session hydration. Dashboard data loads after authentication and currently shows question-mark KPI placeholders while fetching. User deferred optimization; measure actual endpoint/render timings before changing the session logic. Preserve all security checks.
- Re-test real browser flows for all four portals on the final deployment candidate. Verify production environment configuration and access boundaries.
- Implement and test actual payment gateway, refunds, payout execution, email credential delivery, shipment/invoicing and operational monitoring separately. Test-only records do not represent live money movement.
- Establish realistic load targets and independently verify database, API and storage capacity. Do not treat local tests as a launch approval.

## 6. Repeatable validation

```powershell
# backend
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
# frontend (in a separate terminal)
npm.cmd exec -- tsc --noEmit
npm.cmd run lint
npm.cmd run test:backend
npm.cmd run build
```

The frontend adapter command is a mock regression test; the other `frontend/tests/*.test.cjs` suites should also be run as applicable. Mock/unit tests, live Supabase integration checks and browser verification are distinct. Do not claim fresh passing results unless the tests were run on the current checkout.

See [Project requirements](PROJECT_REQUIREMENTS.md) and [root README](../README.md).

### Pricing policy (29 December 2026)
New quotes and checkout orders have no additional GST. The Pavan Supabase pricing function returns a zero rate, and the customer cart, checkout and portal order screens no longer show GST/tax rows. The historical order GST fields and recorded totals remain unchanged for audit, commission and financial history integrity. Deploy the staged SQL portal_v2_gst_removed_20261229.sql after the earlier pricing scripts when initializing a new database. A live Pavan rollback-only checkout verified a subtotal and total of INR 99 with zero GST, with existing order count and stock unchanged.

### Admin customer summary (29 December 2026)
Customer Management and the dashboard count Customer-only accounts, excluding all staff and Ambassadors regardless of their application history. The later staged SQL `portal_v2_admin_role_separation_20261229.sql` supersedes the earlier overlapping customer-count migration. Existing Ambassador role records remain intact.

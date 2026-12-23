# Mindful Photography — Historical backend review (December 22)

> Historical verification record, not a current production certification. See the root README for current setup.

**Exact updated source:** Marampavan-319/photography (December 21 updated UI). Existing layout, CSS styling and catalogue artwork retained. Source prepared for the approved main branch update; no hosting change is included.

## Run on Windows
1. Clone this repository or extract the review ZIP into a new folder.
2. Open terminal in frontend. Run `npm ci`, then `npm run dev`.
3. Open http://localhost:3000. Customer sign-in: /customer/auth; Admin: /admin/login; Manufacturer: /manufacturer/login; Ambassador: /ambassador/auth.
4. For a Git checkout, copy frontend/.env.example to frontend/.env.local and fill the public publishable key from Supabase Studio. The review ZIP already includes those two public connection settings. Do not commit .env.local, service-role keys, Auth passwords or private tokens. The four user-approved demo accounts are provisioned in Supabase Auth; enter the credentials supplied separately by the project owner.
5. Do not run the SQL migrations again against the linked project: they were applied and verified. For another database, apply legacy migrations, then v2 order schema/seed, stock controls, support controls, in order. Activate and update actual inventory after approval.
6. The optional server-side manufacturer creation/list API needs SUPABASE_SERVICE_ROLE_KEY in a private server environment. Never put it in a NEXT_PUBLIC variable, ZIP, browser, or Git. Existing manufacturer login works without it. Owner can manage staff via Supabase Studio.
7. This is a review/demo environment using deliberately approved test accounts and stock. Rotate/remove test credentials before going live; configure real stock, identity and payments, verify all flows. No payment integration/real charges are claimed.

## Backend verification completed
- 4 real Supabase Auth identities created and confirmed. All four exact supplied credentials tested via Auth REST (200 responses); passwords not persisted to files.
- Actual 62 updated UI catalogue SKUs activated with 10 units each; legacy 10 rows preserved. Inventory, checkout quantity validation, 9 stages and role-specific status enforcement in Supabase.
- Real API test: customer upload of synthetic PNG to private storage, order saved, repeat request idempotent, customer/admin/manufacturer separately retrieved same persisted order, ambassador denied unrelated order, manufacturer received signed photo access, customer forbidden from updating order, manufacturer advanced stage, customer/admin independently saw updated status, anonymous denied read. Removed exact test order and synthetic photo; all 62 SKUs restored to 10.
- Real transaction rollback test: customer support creation, manufacturer ticket update, customer sees resolved status, stock adjustment + pause, unauthorized customer stock mutation denied, saved cart storage, admin deactivation, disabled manufacturer denied mutation. All rolled back; final counts confirmed 62 stock=10, 0 QA orders, 0 QA photos, 0 QA support, 0 QA cart, 2 active staff.
- Live database schema and grants checked. Prior Next.js build passed; source typecheck rerun after modifications.
- Customer orders, private photo access, cart, support tickets; manufacturer order stage and stock adjustments, support updates, pause; admin role login/order/payment status controls and manufacturer status controls; ambassador authenticates with approved DB identity. Cross-session order data verified through real API, rather than claiming visual browser acceptance.

## Production readiness limitations
- Real payments/real payment gateway, shipment, tax/invoice/legal policy and email integration are **not** implemented or verified. Payment status is manual/demo only; no charge processed.
- Ambassador referral attribution/commission, admin posts, review/wishlist/address and some profile/customer directory workflows still include frontend prototype logic and require further secure backend implementation. Ambassador login is real but unrelated order access is denied; do not promise referral payouts. Staff create/list requires private server key as above; password reset delivery has not been configured.
- Browser-based end-to-end review across every page, security audit, actual inventory confirmation, real production credentials and launch approval are still needed before customer-facing deployment. No production deployment performed.
- User-provided test passwords must not be published or treated as actual production account credentials.

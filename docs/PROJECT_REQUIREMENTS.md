# Mindful Photography — Project Requirements

**Current reference:** Pavan branch, application baseline `9699b29` (27 December 2026). This replaces the earlier three-portal specification. Original requirements remain in Git history (before this documentation revision).

## 1. Scope and architecture

Mindful Photography is a photography-commerce platform with four independently authorized portals. It supports catalogue browsing, photo-based orders, production fulfilment, referral commissions and administration. The current system is a development/testing integration, not a production launch.

| Layer | Responsibility |
| --- | --- |
| Next.js 16.5.1 / React 19 / TypeScript | Responsive pages, forms, UI state and server-side API gateway |
| Express 5 / TypeScript | Authentication, request validation, role authorization, business logic and Supabase access |
| Supabase | PostgreSQL records, Auth, storage, database functions and access policies |

Browser → Next.js API gateway → Express backend → Supabase → response. The same backend and database serve every viewport; mobile is a responsive frontend layout, not a separate backend.

## 2. Portal requirements

| Portal | Entry | Responsibilities |
| --- | --- | --- |
| Customer | `/`, `/customer/auth` | Browse products and combos, register/sign in, select SKU/options, favourites, cart, upload photographs, test checkout, track orders, addresses/profile, reviews, support and ambassador applications |
| Ambassador | `/ambassador/auth` | Admin-issued separate username/password, own referrals and orders, commission/payout history and request, notifications, restricted product showcase and referral sharing |
| Manufacturer | `/manufacturer/login` | Admin-provisioned account, assigned production orders, authorized photo ZIP downloads, delivery-stage progression/reversion, stock adjustments and history, support and profile |
| Admin | `/admin/login` | Dashboard, catalogue and stock, order assignment/status, customer management, approve/reject ambassadors and provision separate login, manufacturer management, payment/payout records, notifications, audit history and profile |

A customer's original account remains independent when an ambassador application is approved. The administrator issues separate Ambassador credentials and referral code. Customers cannot access privileged portals; Ambassador must not access unrelated customers/orders or private photos; Manufacturer sees assigned work only. Admin has the authorized management workflows.

## 3. Customer experience and responsive design

- Catalogue: individual products and 10 combo collections. Product options, availability and pricing are obtained from validated server/database data. New orders have no additional GST.
- Individual and combo selections can require product-specific photo groups; accept supported image formats and validate actual file content and size. Keep uploaded personal photos private.
- Checkout: validate customer details and delivery address, stock, SKU selections, totals and upload requirements server-side. Prevent duplicate order creation. Test payment is explicitly non-charging; no live gateway.
- Customer homepage: the approved Stitch hero is now composed of separate frontend layers, not an MP4. CSS gradients/SVG curves, transparent corner artwork, actual HTML headline and two CTA links, and five separate gold-bordered images animated in a 3D coverflow. Headline reveals letter by letter. Proportions adapt to screen width and height; responsive layout retains the approved visual composition.
- Three highlights directly below the hero remain in one row across screen sizes, compact on mobile. Desktop combo collection uses five cards per row; remove option badges from homepage cards only, retain titles, images, favourites and product links. Desktop descriptions are compact single-line with ellipsis; mobile retains compact layout.
- Existing order, profile, product detail and mobile navigation workflows remain intact. UI changes must not alter authorization, catalogue options or backend data.

## 4. Cross-portal business workflow

1. Admin maintains catalogue and valid stock.
2. Customer selects a product/variant, supplies required photos and places a test order. Database owns prices, stock and order record. Historical financial totals are retained.
3. Admin assigns the order to a Manufacturer; Manufacturer retrieves only assigned orders and permitted private photos.
4. Manufacturer advances through production and fulfilment stages; valid reversals require reasons and delivered orders cannot be reverted. Customer and Admin read authoritative status.
5. Referral attribution is validated on the server. The current test commission rule is 2%; payout follows verified eligible orders and Admin review. Simulated payment/payout records do not transfer funds.
6. Support, reviews, notifications and audit events follow authorized account boundaries.

## 5. Security and data ownership

- Use independent role-specific server-managed HttpOnly session cookies. Actual authentication tokens and privileged credentials remain on the server; enforce role/account checks at API/database boundaries.
- Public Supabase URL/publishable key may be exposed only as intended. Service-role credentials and portal gateway secret are server-only, never committed or placed in NEXT_PUBLIC variables. Do not add production secrets to examples.
- Use backend validation and database constraints/RLS for prices, stock, orders, sessions, identity, referral ownership and private records. Local browser state is for guest/UI experience or explicitly non-authoritative cache, not trusted financial/business data.
- Private photos/profile avatars must use authorized storage access rather than public URLs; public catalogue media lives in Supabase Storage, with shared image selections persisted in the database and delivered through direct public URLs.
- Use the Pavan Testing project only for the Pavan development branch. Do not modify Ganesh, main, subha or karthi without explicit authorization.

## 6. Verification and release requirements

See [Backend review](BACKEND_REVIEW.md) for the implemented gateway, setup, previous integration evidence, and pending validation. See [root README](../README.md) for development commands.

Before production: verify live payment gateway separately, real inventory/fulfilment, tax/invoicing and business/legal requirements, email/credential delivery, company-owned deployment and secrets, monitoring, security review and realistic concurrency. Run current regression, build and end-to-end browser tests on the deployment candidate; prior local test evidence is not a production capacity or availability guarantee.

> Historical reference from Karthi backend. Do not use any Ganesh project configuration here. Integrated Pavan runtime uses Mindful-Photography-Testing (Pavan account), with V2 gateway routes; Ganesh remains read-only. See PAVAN_INTEGRATION.md.

﻿# Mindful Photography â€” Complete Database & Frontend Gap Analysis (`DATABASE_GAP_ANALYSIS.md`)

**Date:** 2026-12-17
**Project Reference:** `mgdvudcaqrdccatienmn`
**Branch:** `karthi`
**Verification Sources:**
- Live read-only SQL verification (`npx supabase db query --remote --read-only`) on project `mgdvudcaqrdccatienmn`.
- Live REST inspection of `public.photo_catalogue`.
- Full inspection of pulled production migrations (`20261214044209`, `20261214044421`, `20261214044517`) and `frontend/src/**` + `backend/src/**`.

---

## 1. Live Production Verification Results (Phase 3 â€“ Step 4)

### 1.1 Part A â€” Live `photo_catalogue` Verification (`10` Existing Rows)
All 10 live rows (`published = true`, `paused = false`, total `243` stock units) were inspected read-only:

| DB `id` | `details->>'name'` | `details->>'category'` | `price` / `details->>'price'` | `stock` | `published` / `paused` | Variant Pricing (`sizeOptions` / `photoCountPrices`) |
|---|---|---|---|---|---|---|
| `mp-pa-01` | Heirloom Linen Layflat Album | Photo Albums | `2899` / `2899` | `24` | `true` / `false` | None (`allowMonogram: true`, `optionGroups` only) |
| `mp-pa-02` | Blush Linen Studio Memory Book | Photo Albums | `2199` / `2199` | `20` | `true` / `false` | None (`allowMonogram: true`, `optionGroups` only) |
| `mp-pc-01` | Brass Easel Desk Photo Calendar | Photo Calendars | `1199` / `1199` | `18` | `true` / `false` | None (`allowMonogram: true`, `optionGroups` only) |
| `mp-pc-02` | Wall-Mounted Linen Photo Calendar | Photo Calendars | `1399` / `1399` | `15` | `true` / `false` | None (`allowMonogram: true`, `optionGroups` only) |
| `mp-pf-01` | Heritage Brass & Walnut Frame | Photo Frames | `1499` / `1499` | `32` | `true` / `false` | None (`allowMonogram: true`, `optionGroups` only) |
| `mp-pf-02` | Gallery Trio Brass Frame Set | Photo Frames | `3499` / `3499` | `12` | `true` / `false` | None (`allowMonogram: false`, `optionGroups` only) |
| `mp-pp-01` | Archival Cotton Matte Print Set | Photo Prints | `799` / `799` | `60` | `true` / `false` | None (`allowMonogram: true`, `optionGroups` only) |
| `mp-pp-02` | Panoramic Archival Fine Art Print | Photo Prints | `1299` / `1299` | `40` | `true` / `false` | None (`allowMonogram: false`, `optionGroups` only) |
| `mp-wa-01` | Royal Ivory Silk Wedding Album | Wedding Albums | `4899` / `4899` | `14` | `true` / `false` | None (`allowMonogram: true`, `optionGroups` only) |
| `mp-wa-02` | Velvet Burgundy Bridal Keepsake | Wedding Albums | `5499` / `5499` | `8` | `true` / `false` | None (`allowMonogram: true`, `optionGroups` only) |

**Comparison vs Frontend (`catalogue.ts` & `combos.ts`):**
- Frontend defines **`7` catalogue products** across `6` categories (`Albums`: `mp-albums-01` `2199..4799`; `Frames`: `mp-frames-01` `399/599`; `Calendars`: `mp-calendars-01` `349/649`; `Polaroids`: `mp-polaroids-01` `99`; `Mini Albums`: `mp-mini-01` `749`, `mp-mini-02` `3599`; `Journal Books`: `mp-journal-01` `799/999`) + **`10` combo collections (`31` tier options, `â‚¹449..â‚¹5,199`)**.
- **Result:** `0` of the `7` frontend products and `0` of the `10` combo collections exist in live `photo_catalogue`. Existing DB rows also lack `sizeOptions`, `photoCountPrices`, and per-variant/per-tier stock tracking.

### 1.2 Part B â€” Live Order-Stage & Constraints Verification
- `SELECT stage, count(*) FROM public.photo_orders GROUP BY stage`: **`0` rows (`[]`)**.
- `SELECT ... FROM public.photo_orders WHERE stage = 7`: **`0` rows (`[]`)**.
- `SELECT stage, count(*) FROM public.photo_order_history GROUP BY stage`: **`0` rows (`[]`)**.
- **Live Stage `7` Dependencies Verified (`pg_constraint` & `pg_proc`):**
  1. `photo_orders_stage_check`: `CHECK (((stage >= 0) AND (stage <= 7)))`
  2. `photo_order_history_stage_check`: `CHECK (((stage >= 0) AND (stage <= 7)))`
  3. `photography_private.operation(action, target, payload)`: `advance` action updates `stage = stage + 1` where `stage < 7`.
  4. `photography_private.review(p_product, p_rating, p_comment)`: enforces `o.stage = 7` (`'A delivered order is required'`).
- **Comparison vs Frontend `ORDER_STAGES`:** Frontend uses **9 stages (`0..8`)** (`"Order Placed"` `0` ... `"Delivery"` `7`, `"Delivered"` `8`). Because **zero production orders or history rows exist**, migrating `0..7` -> `0..8` causes **zero existing order stage shift issues**.

### 1.3 Part C â€” `ManufacturerAmbassadorApplications.tsx` Usage Verification
- Cross-repository search of `frontend/src/**` and `backend/src/**`:
  - **Only match:** Export declaration at `frontend/src/components/ManufacturerAmbassadorApplications.tsx:12`.
  - **Zero imports** anywhere in `app/manufacturer/**`, `app/admin/**`, or any active route.
  - All ambassador application approvals/rejections actively execute in [AdminModulePage.tsx](file:///D:/memories/photography/frontend/src/components/admin/AdminModulePage.tsx) (`approveAmbassadorApplication`, `rejectAmbassadorApplication`).
  - **Conclusion:** `ManufacturerAmbassadorApplications.tsx` is **genuinely unused** legacy code (left untouched in Phase 3; remove only during Phase 8 cleanup if confirmed not wanted in Manufacturer Portal).

### 1.4 Part D â€” Live Security & Permissions Verification
- **`public.photo_staff` live records:** **`0` rows (`[]`)**; schema has only `(user_id, active)` with **no `role` column (`admin` vs `manufacturer`)**. Frontend `/admin/login` and `/manufacturer/login` currently validate client-only hardcoded/demo credentials (`admin@test.com`/`Test@123`, `DEMO_MANUFACTURER_ACCOUNTS`) without Supabase Auth.
- **`public.rls_auto_enable()` & `ensure_rls` Event Trigger:**
  - Confirmed bound to event trigger `ensure_rls` (`evtevent: ddl_command_end`, `evtenabled: 'O'`, `owner: postgres`, `func: rls_auto_enable()`).
  - Live function metadata: `prosecdef: true`, `proconfig: ["search_path=pg_catalog"]`, `acl: "{=X/postgres,postgres=X/postgres,anon=X/postgres,authenticated=X/postgres,service_role=X/postgres}"`, `information_schema.routine_privileges` confirms **`PUBLIC` holds `EXECUTE`**. Even though event-trigger functions cannot be directly executed via standard SQL calls, exposing an event trigger in `public` with `PUBLIC`/`anon`/`authenticated` `EXECUTE` ACL fails Supabase Security Advisor hardening.
- **Verified Live Policies on `photo_orders`, `photo_order_items`, `photo_order_history`, `photo_staff`, `storage.objects`:**
  - `orders_read`: `((customer_id = auth.uid() AND active_customer()) OR staff())` (`SELECT`, `authenticated`).
  - `items_read` & `order_history_read`: nested `EXISTS (SELECT 1 FROM photo_orders WHERE id = order_id)` (`SELECT`, `authenticated`). Evaluation under Postgres invoker context correctly restricts customers to their own active orders while allowing active staff read access for fulfillment; customer-facing routes (`/api/v1/orders*`) keep explicit `.eq('customer_id', req.user.id)` + `isOwnedOrderRow` checks in [orders.repository.ts](file:///D:/memories/photography/backend/src/repositories/orders.repository.ts).
  - `photo_download_scoped` (`storage.objects`): owner active customer (`foldername[1] = auth.uid()`) OR `staff()` with `EXISTS (SELECT 1 FROM photo_order_items i WHERE i.photo_path = objects.name)`.
- **Payment & Function Privileges:**
  - All `photography_private` functions (`checkout`, `checkout_referred`, `operation`, `review`, `review_queue`) are `SECURITY DEFINER`, `search_path=""`, and `EXECUTE` granted only to `authenticated` (`create_profile` has `postgres` only).
  - All `public` wrappers (`photo_checkout` 6-arg & 7-arg, `photo_staff_operation`, `photo_submit_review`, `photo_review_queue`) grant `EXECUTE` to `authenticated` and `service_role` (revoked from `PUBLIC` and `anon`).
  - **Gap:** No database columns or functions exist yet for `payment_status`, `payment_confirmed_at`, payment confirmation/refund updates, manufacturer order assignment, or ambassador payouts.

---

## 2. Verified Objects vs Confirmed Gaps Summary

### 2.1 Existing Objects Confirmed
- **Public Tables (`14`):** `photo_profiles`, `photo_staff`, `photo_catalogue`, `photo_customer_state`, `photo_saved_cart` (column `lines`, check `<= 20`), `photo_orders` (`stage 0..7`), `photo_order_items` (`photo_path not null unique`), `photo_order_history` (`stage 0..7`), `photo_applications`, `photo_ambassadors`, `photo_referral_orders`, `photo_support` (`status in ('Received','In Review')`), `photo_reviews`, `photo_stock_history`.
- **Storage:** Private bucket `photo-order-images` (`5 MB`, `image/jpeg`, `image/png`, `image/webp`).
- **Notifications Reuse Finding:** Customer application alerts can reuse `photo_applications` (`status`, `reviewed_at`, `review_notes`, + optional `customer_notified_read_at`), and Ambassador referral order alerts can reuse `photo_referral_orders` joined with `photo_orders`. Only **Campus Outreach posts + ambassador read receipts** (`photo_posts`, `photo_post_notifications`), **Ambassador payouts** (`photo_ambassador_payouts`), and **Admin audit history** (`photo_admin_activity`) require new tables.

### 2.2 Confirmed Backend Bugs & Schema Gaps
1. **Live Cart Column Bug ([cart.repository.ts](file:///D:/memories/photography/backend/src/repositories/cart.repository.ts)):** Backend queries `items` while DB table `photo_saved_cart` uses column **`lines`** (`<= 20` check vs backend `50`), and `.strict()` in [cart.schema.ts](file:///D:/memories/photography/backend/src/schemas/cart.schema.ts) rejects `googleDriveLink` / `submissionType`.
2. **Orders DTO Stage Mapping Bug ([orders.repository.ts](file:///D:/memories/photography/backend/src/repositories/orders.repository.ts)):** `asStringOrNull(row.stage)` drops Postgres `smallint` values (`0..7`) to `null`.
3. **Security Advisor Findings:** Missing covering FK indexes on `photo_order_items.product_id`, `photo_reviews.product_id`, `photo_stock_history.product_id`; `PUBLIC` `EXECUTE` ACL on `public.rls_auto_enable()`; Leaked-Password Protection disabled in Auth.
4. **Missing Staff Role Isolation:** `photo_staff` cannot differentiate `admin` from `manufacturer`.
5. **Checkout Compatibility for Drive Links, Combos & Variant Pricing:** Current `checkout()` requires `storage.objects` existence on single `photo_path` and bills flat `product.price`.

---

## 3. Proposed Database Changes (Detailed Impact, Security & Rollback Analysis)

### Change 1 â€” Covering Foreign-Key Indexes & High-Traffic Query Indexes
- **Exact SQL Operation:**
  ```sql
  create index if not exists idx_photo_order_items_product_id on public.photo_order_items (product_id);
  create index if not exists idx_photo_reviews_product_id on public.photo_reviews (product_id);
  create index if not exists idx_photo_stock_history_product_id on public.photo_stock_history (product_id);
  create index if not exists idx_photo_orders_stage_created on public.photo_orders (stage, created_at desc);
  create index if not exists idx_photo_order_history_order_changed on public.photo_order_history (order_id, changed_at asc);
  ```
- **Existing Data Impact:** Zero row or schema mutation; fast index creation (tables currently have `0â€“10` rows).
- **Backward Compatibility:** 100% transparent to all queries, functions, and RLS policies.
- **Security Implications:** Resolves 3 Supabase Security/Performance Advisor FK index warnings and prevents full sequential scans at 5,000 DAU.
- **Rollback Considerations:** `drop index if exists public.idx_photo_order_items_product_id, public.idx_photo_reviews_product_id, public.idx_photo_stock_history_product_id, public.idx_photo_orders_stage_created, public.idx_photo_order_history_order_changed;` (zero data loss).

### Change 2 â€” Harden `public.rls_auto_enable()` & Auth Leaked-Password Protection
- **Exact SQL Operation:**
  ```sql
  revoke all on function public.rls_auto_enable() from public, anon, authenticated;
  alter function public.rls_auto_enable() set schema photography_private;
  ```
  *(Plus Dashboard/CLI Auth config setting: enable HaveIBeenPwned / Leaked-Password Protection).*
- **Existing Data Impact:** Zero table data touched; Postgres updates `pg_event_trigger` (`ensure_rls`) function OID reference automatically when moving schema (`set schema photography_private`).
- **Backward Compatibility:** Existing migrations and DDL event trigger `ensure_rls` continue firing on `CREATE TABLE`. *(Verify `pg_event_trigger` remains `evtenabled = 'O'` right after running in staging/branch).*
- **Security Implications:** Eliminates `PUBLIC`/`anon`/`authenticated` `EXECUTE` ACL and removes the exposed `SECURITY DEFINER` function from `public` schema, resolving both Supabase Security Advisor findings.
- **Rollback Considerations:** `alter function photography_private.rls_auto_enable() set schema public;` (and `grant execute` if ever required by Supabase internal tooling).

### Change 3 â€” Scoped `photo_staff` Roles (`admin` vs `manufacturer`) & RLS Helpers
- **Exact SQL Operation:**
  ```sql
  alter table public.photo_staff
    add column if not exists role text not null default 'manufacturer' check (role in ('admin', 'manufacturer')),
    add column if not exists name text not null default '',
    add column if not exists email text not null default '',
    add column if not exists phone text not null default '',
    add column if not exists city text not null default '',
    add column if not exists avatar_url text not null default '',
    add column if not exists created_at timestamptz not null default now();

  create or replace function photography_private.has_staff_role(required_role text) returns boolean
  language sql stable set search_path='' as $$
    select exists(
      select 1 from public.photo_staff
      where user_id = (select auth.uid()) and active and role = required_role
    )
  $$;
  revoke all on function photography_private.has_staff_role(text) from public;
  grant execute on function photography_private.has_staff_role(text) to authenticated;
  ```
- **Existing Data Impact:** Zero existing rows (`photo_staff` currently has `0` rows). Any future staff inserted get explicit `'admin'` or `'manufacturer'` role.
- **Backward Compatibility:** Keeps `photography_private.staff()` intact so existing `orders_read`, `applications_read`, `photo_download_scoped`, etc., continue functioning seamlessly.
- **Security Implications:** Prevents Manufacturer accounts from invoking Admin-only operations (payments, payouts, ambassador approvals, staff creation, campus posts, audit logs) inside both DB functions and backend `requireRole()`. Update `own_staff` / admin policies so only `admin` can read/manage all `photo_staff` rows while staff read only their own row.
- **Rollback Considerations:** Drop added helper function and columns (`alter table public.photo_staff drop column ...`) if needed.

### Change 4 â€” `photo_profiles` Scoped Update Alignment & `avatar_url`
- **Exact SQL Operation:**
  ```sql
  alter table public.photo_profiles
    add column if not exists avatar_url text not null default '';
  revoke update on public.photo_profiles from public, anon, authenticated;
  grant update (name, phone, city, avatar_url) on public.photo_profiles to authenticated;
  ```
- **Existing Data Impact:** Adds empty string `avatar_url` default to existing profile rows without altering `id`, `email`, `active`, `name`, `phone`, `city`.
- **Backward Compatibility:** Existing `profile_edit` RLS (`using (id = auth.uid() and active) with check (id = auth.uid() and active)`) stays intact.
- **Security Implications:** Explicitly prevents `authenticated` from modifying `id`, `email`, `active`, or `created_at` while enabling customer profile self-updates (`PUT /api/v1/customers/me`).
- **Rollback Considerations:** Restore `grant update (name, phone, city)` and drop `avatar_url` if unused.

### Change 5 â€” `photo_applications` (`college`, `pincode`) & `photo_ambassadors` Profile Extensions
- **Exact SQL Operation:**
  ```sql
  alter table public.photo_applications
    add column if not exists college text not null default '',
    add column if not exists pincode text not null default '',
    add column if not exists is_custom_college boolean not null default false,
    add column if not exists avatar_url text not null default '',
    add column if not exists customer_notified_read_at timestamptz;
  alter table public.photo_applications
    drop constraint if exists photo_applications_pincode_check,
    add constraint photo_applications_pincode_check check (pincode = '' or pincode ~ '^[0-9]{6}$');
  grant insert (customer_id, full_name, phone, social, reason, experience, college, pincode, is_custom_college, avatar_url)
    on public.photo_applications to authenticated;
  grant update (customer_notified_read_at) on public.photo_applications to authenticated;

  alter table public.photo_ambassadors
    alter column application_id drop not null,
    add column if not exists college text not null default '',
    add column if not exists pincode text not null default '',
    add column if not exists social text not null default '',
    add column if not exists bio text not null default '',
    add column if not exists tier text not null default '2% Commission';
  ```
- **Existing Data Impact:** Defaults preserve existing applications/ambassadors cleanly; `pincode` check permits `''` for any historical pre-college rows while new submissions enforce 6 digits in Zod + RPC.
- **Backward Compatibility:** Existing `photo_one_open_application` unique index and `applications_create` RLS remain valid.
- **Security Implications:** Scoped `update(customer_notified_read_at)` prevents customers from changing `status` or `review_notes`; `review_application` copies `college`/`pincode`/`social` securely onto `photo_ambassadors`.
- **Rollback Considerations:** Revert column grant and drop added columns (restore `set not null` on `application_id` only if no Admin-created rows lack an application).

### Change 6 â€” `photo_support` (`'Resolved'` Status & Optional `order_id`)
- **Exact SQL Operation:**
  ```sql
  alter table public.photo_support
    add column if not exists order_id uuid references public.photo_orders(id) on delete set null;
  alter table public.photo_support drop constraint if exists photo_support_status_check;
  alter table public.photo_support
    add constraint photo_support_status_check check (status in ('Received', 'In Review', 'Resolved'));
  grant insert (user_id, subject, message, order_id) on public.photo_support to authenticated;
  ```
  *(Plus extend `photography_private.operation` so `support_review` or `support_status` sets `'In Review'` or `'Resolved'`.)*
- **Existing Data Impact:** Zero conflict (`'Received'` and `'In Review'` remain valid).
- **Backward Compatibility:** Existing support insert/read RLS policies keep working unchanged.
- **Security Implications:** Enforce in `support_create` RLS/check or RPC that if `order_id IS NOT NULL`, that order belongs to `auth.uid()` (prevents linking arbitrary foreign order UUIDs).
- **Rollback Considerations:** Map `'Resolved'` back to `'In Review'` before restoring original `CHECK` constraint.

### Change 7 â€” `photo_orders` (`0..8`, Payment & Manufacturer), `photo_order_history`, `photo_order_items` (Drive Links + Multi-Photo + Storage RLS) & Checkout Functions
- **Exact SQL Operation:**
  ```sql
  alter table public.photo_orders
    add column if not exists order_number text unique,
    add column if not exists payment_status text not null default 'Pending'
      check (payment_status in ('Pending', 'Confirmed', 'Failed', 'Refunded')),
    add column if not exists payment_confirmed_at timestamptz,
    add column if not exists manufacturer_id uuid references public.photo_staff(user_id);
  alter table public.photo_orders drop constraint if exists photo_orders_stage_check;
  alter table public.photo_orders
    add constraint photo_orders_stage_check check (stage between 0 and 8);

  alter table public.photo_order_history
    add column if not exists reason text,
    add column if not exists actor_role text,
    add column if not exists changed_by uuid references auth.users(id);
  alter table public.photo_order_history drop constraint if exists photo_order_history_stage_check;
  alter table public.photo_order_history
    add constraint photo_order_history_stage_check check (stage between 0 and 8);

  alter table public.photo_order_items
    alter column photo_path drop not null,
    add column if not exists google_drive_link text,
    add column if not exists uploaded_photos jsonb not null default '[]'::jsonb,
    add column if not exists monogram text,
    add column if not exists is_combo boolean not null default false,
    add column if not exists combo_slug text,
    add column if not exists combo_option_id text,
    add column if not exists price_note text;
  alter table public.photo_order_items drop constraint if exists photo_order_items_photo_path_key;
  alter table public.photo_order_items
    drop constraint if exists photo_order_items_submission_check,
    add constraint photo_order_items_submission_check check (
      photo_path is not null
      or (google_drive_link is not null and google_drive_link ~ '^https://drive\.google\.com/')
      or jsonb_array_length(uploaded_photos) > 0
    );

  create table if not exists public.photo_order_item_photos (
    id uuid primary key default gen_random_uuid(),
    order_item_id uuid not null references public.photo_order_items(id) on delete cascade,
    group_id text not null default 'primary',
    storage_path text not null,
    file_name text not null default '',
    created_at timestamptz not null default now()
  );
  create index if not exists idx_photo_order_item_photos_path on public.photo_order_item_photos (storage_path);
  create index if not exists idx_photo_order_item_photos_item on public.photo_order_item_photos (order_item_id);
  -- Enable RLS + revoke all + SELECT policy matching photo_order_items nested RLS,
  -- and update storage.objects policies photo_download_scoped / photo_unattached_remove
  -- to check (i.photo_path = name or exists photo_order_item_photos p where p.storage_path = name).
  ```
- **Existing Data Impact:** Zero existing orders or order items exist in live `photo_orders`/`photo_order_items`/`photo_order_history`, so constraint and schema adjustments affect zero rows cleanly.
- **Backward Compatibility:** Retain existing 6-arg and 7-arg `photography_private.checkout` / `checkout_referred` / `public.photo_checkout` signatures while extending implementation (and optionally adding `p_payment_method text default 'UPI / Card / NetBanking'` overload) so Drive-link items validate `https://drive.google.com/...`, uploaded photos validate Storage object ownership + insert into `photo_order_item_photos`, variant/combo pricing resolves server-side from `photo_catalogue` (never client prices), and `review()` checks `o.stage = 8` (`Delivered`). Also extend `photography_private.operation` with `revert` (single step `stage - 1`, blocked when `stage = 8`, non-empty `reason`), `confirm_payment` / `refund_payment` (`admin` only via `has_staff_role('admin')`), and `assign_manufacturer` (`admin` only).
- **Security Implications:** Staff cannot confirm payments (`admin` only), customers cannot delete any Storage object attached in `photo_order_item_photos`, only Drive links on `drive.google.com` pass DB check, and idempotent `unique(customer_id, request_id)` remains protected.
- **Rollback Considerations:** Revert `photo_checkout` / `operation` definitions, drop `photo_order_item_photos` and added columns (safe while no multi-photo/stage-8 rows exist, or downgrade stage 8 -> 7 before restoring `between 0 and 7`).

### Change 8 â€” `photo_saved_cart` Capacity Alignment
- **Exact SQL Operation:**
  ```sql
  alter table public.photo_saved_cart drop constraint if exists photo_saved_cart_lines_check;
  alter table public.photo_saved_cart
    add constraint photo_saved_cart_lines_check
    check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) <= 50 and octet_length(lines::text) <= 110000);
  ```
- **Existing Data Impact:** Strictly relaxes max length from `20` to `50` matching frontend `MAX_SERVER_CART_ITEMS` & backend `MAX_CART_ITEMS = 50`. Existing rows (`<= 20`) remain valid.
- **Backward Compatibility:** Pair with updating `backend/src/repositories/cart.repository.ts` to read/write DB column **`lines`** instead of `items` while preserving the HTTP API JSON contract (`{ items, itemCount, updatedAt }`).
- **Security Implications:** Byte cap (`110000` bytes) and customer-only RLS (`saved_cart_own`) stay strictly enforced.
- **Rollback Considerations:** Restore `<= 20` check if cart size > 20 items are trimmed first.

### Change 9 â€” Missing Portal Tables (`photo_ambassador_payouts`, `photo_posts`, `photo_post_notifications`, `photo_admin_activity`)
- **Exact SQL Operation:** Add the 4 tables (DDL specified in Section 3.4 of prior version + preserved here conceptually: `photo_ambassador_payouts` with positive `amount`, `status in ('Requested','Paid','Rejected')`, `transaction_reference`, `processed_by`; `photo_posts` with `title`, `post_type`, `college`, `message`, `images jsonb`, `status`; `photo_post_notifications` with `unique(post_id, ambassador_id)` & `read_at`; `photo_admin_activity` with `category`, `actor`, `actor_id`, `portal`, `action`, `record_id`, `details`, `created_at`), each with `enable row level security`, `revoke all from public, anon, authenticated`, least-privilege `SELECT` grants + strict RLS (`admin` full read; `ambassador` own payouts + published targeted posts/notifications), and `SECURITY DEFINER` RPCs for payout request/settlement (with `FOR UPDATE` balance check against earned `2%` commissions), post creation + recipient fan-out, and server-side audit logging.
- **Existing Data Impact:** Net-new tables; zero existing rows impacted.
- **Backward Compatibility:** No conflict with existing 14 tables; eliminates duplicate localStorage stores while keeping Customer & Referral order notifications on existing tables (`photo_applications`, `photo_referral_orders`).
- **Security Implications:** Atomic DB-level payout balance lock eliminates race-condition double payouts; ambassadors can only mark their own `photo_post_notifications.read_at` and read posts targeted to them/their college.
- **Rollback Considerations:** `drop table if exists public.photo_post_notifications, public.photo_posts, public.photo_ambassador_payouts, public.photo_admin_activity;` (clean drop if empty).

### Change 10 â€” `photo_catalogue` Reconciliation (Requires Data Decision Before Applying)
- **Exact SQL Operation (Planned â€” Non-Destructive):** Upsert the `7` frontend products + `10` combo collections (`31` tier options with `variant_prices` / `variant_stocks` in `details` JSONB or normalized catalogue rows) and set `published = false` on the `10` older demo rows (`mp-pa-01..02`, `mp-pc-01..02`, `mp-pf-01..02`, `mp-pp-01..02`, `mp-wa-01..02`) rather than deleting them.
- **Existing Data Impact:** Preserves FK integrity on `photo_order_items`, `photo_reviews`, `photo_stock_history` because legacy rows remain stored cleanly (`published = false`).
- **Backward Compatibility:** Old IDs remain valid FK targets if referenced historically while public storefront shows only the current `7` products & `10` combos.
- **Security Implications:** Only active `admin`/`manufacturer` staff can pause/adjust inventory or update catalogue items via RPC/RLS.
- **Rollback Considerations:** Set `published = true` back on legacy `10` IDs and `published = false` on newly seeded IDs.

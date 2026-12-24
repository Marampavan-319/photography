# Ambassador V2 API contract

Applied migration: 20261224111027 / ambassador_v2_referral_commission_payout. Pavan Supabase only.

Use existing Supabase password login and photo_verify_portal_v3. All RPCs use the current portal bearer token; the server determines identity. Never pass an ambassador ID for ambassador reads. Public RPC wrappers are security invoker; guarded implementation lives in photography_private.

## Registration and checkout
Pass referral_code in Supabase signup data (raw_user_meta_data at account creation only), using exact trimmed assigned code. Invalid/inactive nonempty code rejects signup. No code = regular registration. Remove existing frontend rejection of referral registration and present meaningful errors. The signup trigger saves a write-once customer mapping. The V2 order insert trigger saves the referral automatically; existing checkout RPC parameters are unchanged. No retroactive assignments. The legacy photo_referral_orders table remains untouched.

## RPCs (POST /rest/v1/rpc/<name>)
- photo_ambassador_data_v2({p_resource: "summary" | "customers" | "orders" | "commissions" | "payouts"}): returns JSON object for summary/commissions, JSON array for others. Matches ambassador-api.ts types; commissions adds availableBalance and balanceDeficit. Orders also return paymentStatus and customerId. totalReferralRevenue and totalSpent include confirmed orders only. Commission amounts in whole INR, rate 0.02, earned after stage 8 and payment Confirmed, refunded = reversed/zero. Paid/requested are aggregate payout amounts, not per-order allocation.
- photo_ambassador_request_payout_v2({p_request: UUID, p_amount: positive integer INR}): returns payout record, request UUID is idempotent; reuse on retry. Amount cannot exceed available balance. Only records an internal request, no fund transfer.
- photo_ambassador_admin_payouts_v2({}): admin only, array of payout records including ambassadorId, ambassadorName, referralCode.
- photo_ambassador_admin_resolve_payout_v2({p_id: UUID,p_status: "processing" | "paid" | "rejected",p_reference: string|null}): admin only. Paid requires a unique reference and sufficient earned balance. No money transfer. Terminal records cannot be changed. Returns id,status,amount,reference.

## Security and operational notes
Existing profile and order RLS untouched. No direct client grants on new tables. Referral-linked customer name/email/city only; no private photos, phones, addresses or order items. Authenticated RPCs enforce active ambassador/admin role from JWT subject and database. New referred order and ambassador deletion is restricted to preserve financial history; plan archival/deletion policy separately. No legacy payouts imported. Refund after payment can create a deficit; balance clamps to zero. Review reconciliation before enabling real payouts. Current UI adapters are placeholders until Stage 3.

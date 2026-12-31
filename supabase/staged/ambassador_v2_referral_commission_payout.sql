-- Ambassador V2 referral attribution, commission read model and payout ledger.
-- No historical orders are attributed automatically. All currency is INR, whole rupees.
create table photography_private.ambassador_customer_referrals_v2 (
 customer_id uuid primary key references public.photo_profiles(id) on delete cascade,
 ambassador_id uuid not null references public.photo_ambassadors(user_id) on delete restrict,
 created_at timestamptz not null default now(),
 check(customer_id<>ambassador_id)
);
create index ambassador_customer_referrals_v2_owner on photography_private.ambassador_customer_referrals_v2(ambassador_id);
create table photography_private.ambassador_order_referrals_v2 (
 order_id uuid primary key references public.photo_v2_orders(id) on delete restrict,
 ambassador_id uuid not null references public.photo_ambassadors(user_id) on delete restrict,
 commission_rate numeric(5,4) not null default .02 check(commission_rate between 0 and 1),
 created_at timestamptz not null default now()
);
create index ambassador_order_referrals_v2_owner on photography_private.ambassador_order_referrals_v2(ambassador_id);
create table photography_private.ambassador_payouts_v2 (
 id uuid primary key default gen_random_uuid(),
 ambassador_id uuid not null references public.photo_ambassadors(user_id) on delete restrict,
 request_id uuid not null,
 amount bigint not null check(amount>0),
 status text not null default 'requested' check(status in ('requested','processing','paid','rejected')),
 requested_at timestamptz not null default now(),
 processed_at timestamptz,
 processed_by uuid,
 reference text,
 unique(ambassador_id,request_id)
);
create index ambassador_payouts_v2_owner on photography_private.ambassador_payouts_v2(ambassador_id,status);
create unique index ambassador_payouts_v2_reference on photography_private.ambassador_payouts_v2(reference) where status='paid';
alter table photography_private.ambassador_customer_referrals_v2 enable row level security;
alter table photography_private.ambassador_order_referrals_v2 enable row level security;
alter table photography_private.ambassador_payouts_v2 enable row level security;
revoke all on photography_private.ambassador_customer_referrals_v2, photography_private.ambassador_order_referrals_v2, photography_private.ambassador_payouts_v2 from public,anon,authenticated;

-- Attribution is accepted only at account creation, from a validated referral code;
-- it is not a role or authorization claim. Existing user metadata updates cannot change it.
create function photography_private.capture_ambassador_signup_v2() returns trigger
language plpgsql security definer set search_path='' as $$
declare code text:=nullif(btrim(new.raw_user_meta_data->>'referral_code'),''); owner_id uuid;
begin
 if code is null then return new; end if;
 select a.user_id into owner_id from public.photo_ambassadors a join public.photo_profiles p on p.id=a.user_id
 where a.referral_code=code and a.active and p.active and a.user_id<>new.id
 and not exists(select 1 from public.photo_v2_staff s where s.user_id=a.user_id);
 if owner_id is null then raise exception 'Invalid or inactive referral code' using errcode='22023'; end if;
 insert into photography_private.ambassador_customer_referrals_v2(customer_id,ambassador_id) values(new.id,owner_id);
 return new;
end $$;
create trigger zz_photo_ambassador_signup_v2 after insert on auth.users
for each row when(new.email is not null) execute function photography_private.capture_ambassador_signup_v2();

-- Snapshot the referral on order creation, in the same transaction as checkout.
create function photography_private.capture_ambassador_order_v2() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into photography_private.ambassador_order_referrals_v2(order_id,ambassador_id)
 select new.id,r.ambassador_id from photography_private.ambassador_customer_referrals_v2 r
 where r.customer_id=new.customer_id;
 return new;
end $$;
create trigger photo_ambassador_order_v2 after insert on public.photo_v2_orders
for each row execute function photography_private.capture_ambassador_order_v2();

-- Serialize financial changes for each ambassador with payout requests and settlement.
create function photography_private.lock_ambassador_order_v2() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform a.user_id from public.photo_ambassadors a
 join photography_private.ambassador_order_referrals_v2 r on r.ambassador_id=a.user_id
 where r.order_id=old.id for update of a;
 return new;
end $$;
create trigger photo_ambassador_order_financial_lock_v2 before update of stage,payment_status,subtotal,gst on public.photo_v2_orders
for each row execute function photography_private.lock_ambassador_order_v2();

-- The authorization check is private and derives identity from the verified JWT.
create function photography_private.require_ambassador_v2() returns uuid
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or not exists(select 1 from public.photo_ambassadors a join public.photo_profiles p on p.id=a.user_id where a.user_id=uid and a.active and p.active)
 or exists(select 1 from public.photo_v2_staff s where s.user_id=uid)
 then raise exception 'Active ambassador account required' using errcode='42501'; end if;
 return uid;
end $$;
create function photography_private.require_ambassador_admin_v2() returns uuid
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=auth.uid();
begin
 if uid is null or not exists(select 1 from public.photo_v2_staff s join public.photo_profiles p on p.id=s.user_id where s.user_id=uid and s.active and p.active and s.role='admin')
 then raise exception 'Active administrator required' using errcode='42501'; end if;
 return uid;
end $$;

-- Private read model. No private photographs, addresses, phone numbers or order items.
create function photography_private.ambassador_order_rows_v2(p_owner uuid)
returns table(id uuid,customer_id uuid,customer_name text,stage smallint,payment_status text,total bigint,commission bigint,commission_status text,created_at timestamptz)
language sql stable security invoker set search_path='' as $$
 select o.id,o.customer_id,o.customer_name,o.stage,o.payment_status,
 o.subtotal::bigint+o.gst,
 case when o.payment_status='Refunded' then 0 else round((o.subtotal::numeric+o.gst)*r.commission_rate)::bigint end,
 case when o.payment_status='Refunded' then 'reversed' when o.payment_status='Confirmed' and o.stage=8 then 'earned' else 'pending' end,
 o.created_at
 from photography_private.ambassador_order_referrals_v2 r join public.photo_v2_orders o on o.id=r.order_id
 where r.ambassador_id=p_owner
$$;
create function photography_private.ambassador_commission_v2(p_owner uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
 with amounts as (
 select coalesce(sum(commission) filter(where commission_status='pending'),0) pending,
 coalesce(sum(commission) filter(where commission_status='earned'),0) earned,
 coalesce(sum(commission) filter(where commission_status='reversed'),0) reversed
 from photography_private.ambassador_order_rows_v2(p_owner)
 ), payouts as (
 select coalesce(sum(amount) filter(where status='paid'),0) paid,
 coalesce(sum(amount) filter(where status in ('requested','processing')),0) requested
 from photography_private.ambassador_payouts_v2 where ambassador_id=p_owner
 )
 select jsonb_build_object('pending',pending,'earned',earned,'reversed',reversed,'paid',paid,'requested',requested,
 'commissionRate',.02,'availableBalance',greatest(0,earned-paid-requested),
 'balanceDeficit',greatest(0,paid+requested-earned)) from amounts cross join payouts
$$;
create function photography_private.ambassador_data_v2(p_resource text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare uid uuid:=photography_private.require_ambassador_v2(); result jsonb;
begin
 case p_resource
 when 'summary' then
 select jsonb_build_object('referralCode',a.referral_code,
 'referredCustomersCount',(select count(*) from photography_private.ambassador_customer_referrals_v2 where ambassador_id=uid),
 'referredOrdersCount',(select count(*) from photography_private.ambassador_order_rows_v2(uid)),
 'totalReferralRevenue',(select coalesce(sum(total),0) from photography_private.ambassador_order_rows_v2(uid) where payment_status='Confirmed'))
 into result from public.photo_ambassadors a where a.user_id=uid;
 when 'customers' then
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'name',p.name,'email',p.email,'city',p.city,'registeredAt',p.created_at,
 'orderCount',o.order_count,'totalSpent',o.total_spent) order by p.created_at desc),'[]'::jsonb)
 into result from photography_private.ambassador_customer_referrals_v2 r join public.photo_profiles p on p.id=r.customer_id
 cross join lateral (select count(*) order_count,coalesce(sum(total) filter(where payment_status='Confirmed'),0) total_spent from photography_private.ambassador_order_rows_v2(uid) where customer_id=p.id) o
 where r.ambassador_id=uid;
 when 'orders' then
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'orderNumber','MP-'||upper(left(id::text,8)),'customerName',customer_name,
 'status',(array['Order Placed','Order Confirmed','Manufacturer Processing','Production','Quality Check','Packaging','Dispatch','Delivery','Delivered'])[stage+1],
 'totalAmount',total,'commissionAmount',commission,'commissionStatus',commission_status,'createdAt',created_at,
 'paymentStatus',payment_status,'customerId',customer_id) order by created_at desc),'[]'::jsonb)
 into result from photography_private.ambassador_order_rows_v2(uid);
 when 'commissions' then result:=photography_private.ambassador_commission_v2(uid);
 when 'payouts' then
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'amount',amount,'status',status,'requestedAt',requested_at,'processedAt',processed_at,'reference',reference) order by requested_at desc),'[]'::jsonb)
 into result from photography_private.ambassador_payouts_v2 where ambassador_id=uid;
 else raise exception 'Unknown ambassador resource' using errcode='22023';
 end case;
 return result;
end $$;
create function public.photo_ambassador_data_v2(p_resource text) returns jsonb
language sql stable security invoker set search_path='' as $$select photography_private.ambassador_data_v2(p_resource)$$;

-- Payouts are internal requests, never actual money transfers. Request UUID is idempotent.
create function photography_private.ambassador_request_payout_v2(p_request uuid,p_amount bigint) returns jsonb
language plpgsql security definer set search_path='' as $$
declare uid uuid:=photography_private.require_ambassador_v2(); row_data photography_private.ambassador_payouts_v2%rowtype; balance numeric;
begin
 if p_request is null or p_amount is null or p_amount<=0 then raise exception 'Invalid payout request' using errcode='22023'; end if;
 perform 1 from public.photo_ambassadors where user_id=uid for update;
 perform photography_private.require_ambassador_v2();
 select * into row_data from photography_private.ambassador_payouts_v2 where ambassador_id=uid and request_id=p_request;
 if found then
  if row_data.amount<>p_amount then raise exception 'Request ID already used with a different amount' using errcode='22023'; end if;
 else
  balance:=(photography_private.ambassador_commission_v2(uid)->>'availableBalance')::numeric;
  if p_amount>balance then raise exception 'Insufficient available commission' using errcode='22023'; end if;
  insert into photography_private.ambassador_payouts_v2(ambassador_id,request_id,amount) values(uid,p_request,p_amount) returning * into row_data;
 end if;
 return jsonb_build_object('id',row_data.id,'amount',row_data.amount,'status',row_data.status,'requestedAt',row_data.requested_at,'processedAt',row_data.processed_at,'reference',row_data.reference);
end $$;
create function public.photo_ambassador_request_payout_v2(p_request uuid,p_amount bigint) returns jsonb
language sql security invoker set search_path='' as $$select photography_private.ambassador_request_payout_v2(p_request,p_amount)$$;

create function photography_private.ambassador_admin_payouts_v2() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 perform photography_private.require_ambassador_admin_v2();
 return (select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'ambassadorId',x.ambassador_id,'ambassadorName',p.name,'referralCode',a.referral_code,'amount',x.amount,'status',x.status,'requestedAt',x.requested_at,'processedAt',x.processed_at,'reference',x.reference) order by x.requested_at desc),'[]'::jsonb)
 from photography_private.ambassador_payouts_v2 x join public.photo_ambassadors a on a.user_id=x.ambassador_id join public.photo_profiles p on p.id=a.user_id);
end $$;
create function public.photo_ambassador_admin_payouts_v2() returns jsonb
language sql stable security invoker set search_path='' as $$select photography_private.ambassador_admin_payouts_v2()$$;

create function photography_private.ambassador_admin_resolve_payout_v2(p_id uuid,p_status text,p_reference text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor uuid:=photography_private.require_ambassador_admin_v2(); owner_id uuid; x photography_private.ambassador_payouts_v2%rowtype; amounts jsonb;
begin
 if p_status is null or p_status not in ('processing','paid','rejected') then raise exception 'Invalid payout status' using errcode='22023'; end if;
 select ambassador_id into owner_id from photography_private.ambassador_payouts_v2 where id=p_id;
 if owner_id is null then raise exception 'Payout not found' using errcode='22023'; end if;
 perform 1 from public.photo_ambassadors where user_id=owner_id for update;
 perform photography_private.require_ambassador_admin_v2();
 select * into x from photography_private.ambassador_payouts_v2 where id=p_id for update;
 if x.status in ('paid','rejected') then
  if x.status<>p_status or (p_status='paid' and x.reference is distinct from nullif(btrim(p_reference),'')) then raise exception 'Payout is finalized' using errcode='22023'; end if;
  return jsonb_build_object('id',x.id,'status',x.status,'amount',x.amount,'reference',x.reference);
 end if;
 if p_status='paid' then
  if p_reference is null or length(btrim(p_reference)) not between 1 and 150 then raise exception 'Payment reference required' using errcode='22023'; end if;
  amounts:=photography_private.ambassador_commission_v2(owner_id);
  if (amounts->>'earned')::numeric < (amounts->>'paid')::numeric+x.amount then raise exception 'Insufficient earned commission after adjustments' using errcode='22023'; end if;
 end if;
 update photography_private.ambassador_payouts_v2 set status=p_status,
 processed_at=case when p_status='processing' then null else now() end,
 processed_by=actor, reference=case when p_status='paid' then btrim(p_reference) else null end
 where id=p_id returning * into x;
 return jsonb_build_object('id',x.id,'status',x.status,'amount',x.amount,'reference',x.reference);
end $$;
create function public.photo_ambassador_admin_resolve_payout_v2(p_id uuid,p_status text,p_reference text default null) returns jsonb
language sql security invoker set search_path='' as $$select photography_private.ambassador_admin_resolve_payout_v2(p_id,p_status,p_reference)$$;

-- Private helpers are not exposed to API roles; only guarded entry points are executable.
revoke all on function photography_private.capture_ambassador_signup_v2(),photography_private.capture_ambassador_order_v2(),photography_private.lock_ambassador_order_v2(),photography_private.require_ambassador_v2(),photography_private.require_ambassador_admin_v2(),photography_private.ambassador_order_rows_v2(uuid),photography_private.ambassador_commission_v2(uuid) from public,anon,authenticated;
revoke all on function photography_private.ambassador_data_v2(text),photography_private.ambassador_request_payout_v2(uuid,bigint),photography_private.ambassador_admin_payouts_v2(),photography_private.ambassador_admin_resolve_payout_v2(uuid,text,text),public.photo_ambassador_data_v2(text),public.photo_ambassador_request_payout_v2(uuid,bigint),public.photo_ambassador_admin_payouts_v2(),public.photo_ambassador_admin_resolve_payout_v2(uuid,text,text) from public,anon,authenticated;
grant execute on function photography_private.ambassador_data_v2(text),photography_private.ambassador_request_payout_v2(uuid,bigint),photography_private.ambassador_admin_payouts_v2(),photography_private.ambassador_admin_resolve_payout_v2(uuid,text,text),public.photo_ambassador_data_v2(text),public.photo_ambassador_request_payout_v2(uuid,bigint),public.photo_ambassador_admin_payouts_v2(),public.photo_ambassador_admin_resolve_payout_v2(uuid,text,text) to authenticated;
notify pgrst,'reload schema';

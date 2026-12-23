-- REVIEW ONLY: apply to staging first. Preserves every legacy photo_* table.
begin;
create table if not exists public.photo_v2_staff (
 user_id uuid primary key references auth.users(id),
 role text not null check (role in ('admin','manufacturer')), active boolean not null default true
);
create table if not exists public.photo_v2_inventory (
 sku text primary key, product_id text not null, details jsonb not null, price integer not null check(price>=0),
 stock integer not null default 0 check(stock>=0), active boolean not null default false
);
create table if not exists public.photo_v2_orders (
 id uuid primary key default gen_random_uuid(), customer_id uuid not null references auth.users(id),
 request_id uuid not null, created_at timestamptz not null default now(),
 customer_email text not null, customer_name text not null, customer_phone text not null,
 delivery_address text not null, delivery_notes text not null default '',
 stage smallint not null default 0 check(stage between 0 and 8),
 payment_status text not null default 'Pending' check(payment_status in ('Pending','Confirmed','Failed','Refunded')),
 subtotal integer not null default 0, gst integer not null default 0,
 items jsonb not null default '[]', stage_history jsonb not null default '{}',
 unique(customer_id,request_id)
);
create index if not exists photo_v2_orders_customer_idx on public.photo_v2_orders(customer_id,created_at desc);
alter table public.photo_v2_staff enable row level security;
alter table public.photo_v2_inventory enable row level security;
alter table public.photo_v2_orders enable row level security;
revoke all on public.photo_v2_staff,public.photo_v2_inventory,public.photo_v2_orders from anon,authenticated;
grant select on public.photo_v2_staff,public.photo_v2_orders to authenticated;
grant select on public.photo_v2_inventory to authenticated,anon;
create policy photo_v2_own_staff on public.photo_v2_staff for select to authenticated using(user_id=(select auth.uid()));
create policy photo_v2_inventory_public on public.photo_v2_inventory for select to anon,authenticated using(active);
create policy photo_v2_orders_read on public.photo_v2_orders for select to authenticated using(
 (customer_id=(select auth.uid()) and exists(select 1 from public.photo_profiles p where p.id=(select auth.uid()) and p.active)) or exists(select 1 from public.photo_v2_staff s where s.user_id=(select auth.uid()) and s.active)
);
create schema if not exists photography_private;
create or replace function photography_private.checkout_v2(p_request uuid,p_name text,p_phone text,p_address text,p_notes text,p_lines jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); oid uuid; acct public.photo_profiles; line jsonb; inv public.photo_v2_inventory;
 n integer; sub integer:=0; result_items jsonb:='[]'; paths jsonb; path text;
begin
 select * into acct from public.photo_profiles where id=uid and active for update;
 if not found or exists(select 1 from public.photo_v2_staff where user_id=uid) then raise exception 'Active customer account required'; end if;
 select id into oid from public.photo_v2_orders where customer_id=uid and request_id=p_request;
 if found then return oid; end if;
 if p_request is null or not coalesce(length(trim(p_name)) between 2 and 150,false)
 or not coalesce(length(trim(p_phone)) between 7 and 35,false)
 or not coalesce(length(trim(p_address)) between 8 and 750,false)
 or length(coalesce(p_notes,''))>1500 or jsonb_typeof(p_lines) is distinct from 'array'
 or jsonb_array_length(p_lines) not between 1 and 20 then raise exception 'Invalid checkout details'; end if;
 for line in select value from jsonb_array_elements(p_lines) order by value->>'sku' loop
 n:=(line->>'qty')::integer;
 if n is null or n not between 1 and 99 then raise exception 'Invalid quantity'; end if;
 update public.photo_v2_inventory set stock=stock-n where sku=line->>'sku' and active and stock>=n returning * into inv;
 if not found then raise exception 'Product variant is not yet available or stock is insufficient'; end if;
 paths:=coalesce(line->'photos','[]');
 if jsonb_typeof(paths) <> 'array' or jsonb_array_length(paths)>200 then raise exception 'Invalid photo list'; end if;
 for path in select jsonb_array_elements_text(paths) loop
 if split_part(path,'/',1)<>uid::text or not exists(select 1 from storage.objects where bucket_id='photo-order-images' and name=path) then raise exception 'Photo does not belong to this account'; end if;
 end loop;
 if jsonb_array_length(paths)=0 and nullif(trim(line->>'googleDriveLink'),'') is null then raise exception 'A photo submission is required'; end if;
 if line->>'googleDriveLink' is not null and line->>'googleDriveLink' !~ '^https://drive[.]google[.]com/' then raise exception 'Invalid Drive link'; end if;
 result_items:=result_items||jsonb_build_array(inv.details||jsonb_build_object('productId',inv.product_id,'qty',n,'price',inv.price,'photos',paths,'googleDriveLink',line->>'googleDriveLink','monogram',left(line->>'monogram',150)));
 sub:=sub+n*inv.price;
 end loop;
 insert into public.photo_v2_orders(customer_id,request_id,customer_email,customer_name,customer_phone,delivery_address,delivery_notes,items,subtotal,gst,stage_history)
 values(uid,p_request,acct.email,trim(p_name),trim(p_phone),trim(p_address),coalesce(p_notes,''),result_items,sub,round(sub*.12),jsonb_build_object('0',now())) returning id into oid;
 return oid;
end $$;
revoke all on function photography_private.checkout_v2(uuid,text,text,text,text,jsonb) from public;
grant execute on function photography_private.checkout_v2(uuid,text,text,text,text,jsonb) to authenticated;
create or replace function public.photo_checkout_v2(p_request uuid,p_name text,p_phone text,p_address text,p_notes text,p_lines jsonb)
returns uuid language sql set search_path='' as $$select photography_private.checkout_v2(p_request,p_name,p_phone,p_address,p_notes,p_lines)$$;
revoke all on function public.photo_checkout_v2(uuid,text,text,text,text,jsonb) from public,anon;
grant execute on function public.photo_checkout_v2(uuid,text,text,text,text,jsonb) to authenticated;
create or replace function photography_private.order_update_v2(p_id uuid,p_expected integer,p_target integer,p_reason text,p_payment text)
returns void language plpgsql security definer set search_path='' as $$
declare r text;
begin
 select role into r from public.photo_v2_staff where user_id=auth.uid() and active;
 if r is null then raise exception 'Staff access required'; end if;
 if p_payment is not null then
 if r<>'admin' or p_payment not in ('Pending','Confirmed','Failed','Refunded') then raise exception 'Admin payment access required'; end if;
 update public.photo_v2_orders set payment_status=p_payment where id=p_id;
 else
 if p_expected is null or p_target is null or abs(p_expected-p_target)<>1 or p_target not between 0 and 8
 or (p_target<p_expected and (p_expected=8 or length(trim(coalesce(p_reason,'')))<3)) then raise exception 'Invalid order transition'; end if;
 update public.photo_v2_orders set stage=p_target,stage_history=case when p_target<p_expected then stage_history-(p_expected::text) else stage_history||jsonb_build_object(p_target::text,now()) end where id=p_id and stage=p_expected;
 end if;
 if not found then raise exception 'Order changed or unavailable; refresh and retry'; end if;
end $$;
revoke all on function photography_private.order_update_v2(uuid,integer,integer,text,text) from public;
grant execute on function photography_private.order_update_v2(uuid,integer,integer,text,text) to authenticated;
create or replace function public.photo_order_update_v2(p_id uuid,p_expected integer,p_target integer,p_reason text,p_payment text)
returns void language sql set search_path='' as $$select photography_private.order_update_v2(p_id,p_expected,p_target,p_reason,p_payment)$$;
revoke all on function public.photo_order_update_v2(uuid,integer,integer,text,text) from public,anon;
grant execute on function public.photo_order_update_v2(uuid,integer,integer,text,text) to authenticated;
create policy photo_v2_staff_photo_read on storage.objects for select to authenticated using(
 bucket_id='photo-order-images' and exists(select 1 from public.photo_v2_staff s where s.user_id=(select auth.uid()) and s.active)
 and exists(select 1 from public.photo_v2_orders o cross join lateral jsonb_array_elements(o.items) i where (i->'photos') ? name)
);
-- Prevent deletion through the legacy owner-delete policy once a v2 order references a photo.
create policy photo_v2_keep_attached_images on storage.objects as restrictive for delete to authenticated using (
 bucket_id <> 'photo-order-images' or not exists(select 1 from public.photo_v2_orders o cross join lateral jsonb_array_elements(o.items) i where (i->'photos') ? name)
);
commit;

create or replace function photography_private.active_customer_only_v2()
returns boolean language sql stable security definer set search_path=''
as $function$select exists(select 1 from public.photo_profiles p where p.id=(select auth.uid()) and p.active and not exists(select 1 from public.photo_v2_staff s where s.user_id=p.id) and not exists(select 1 from public.photo_ambassadors a where a.user_id=p.id))$function$;
create or replace function photography_private.active_staff_role_v2()
returns text language sql stable security definer set search_path=''
as $function$select s.role from public.photo_v2_staff s join public.photo_profiles p on p.id=s.user_id where s.user_id=(select auth.uid()) and s.role in ('admin','manufacturer') and s.active and p.active$function$;
revoke all on function photography_private.active_customer_only_v2() from public,anon;
revoke all on function photography_private.active_staff_role_v2() from public,anon;
grant execute on function photography_private.active_customer_only_v2(),photography_private.active_staff_role_v2() to authenticated;
alter policy applications_create on public.photo_applications with check(customer_id=(select auth.uid()) and (select photography_private.active_customer_only_v2()));
alter policy applications_read on public.photo_applications using((customer_id=(select auth.uid()) and (select photography_private.active_customer_only_v2())) or (select photography_private.staff()));
alter policy customer_state_own on public.photo_customer_state using(user_id=(select auth.uid()) and (select photography_private.active_customer_only_v2())) with check(user_id=(select auth.uid()) and (select photography_private.active_customer_only_v2()));
alter policy saved_cart_own on public.photo_saved_cart using(user_id=(select auth.uid()) and (select photography_private.active_customer_only_v2())) with check(user_id=(select auth.uid()) and (select photography_private.active_customer_only_v2()));
alter policy orders_read on public.photo_orders using((customer_id=(select auth.uid()) and (select photography_private.active_customer_only_v2())) or (select photography_private.staff()));
alter policy support_create on public.photo_support with check(user_id=(select auth.uid()) and (select photography_private.active_customer_only_v2()));
alter policy support_read on public.photo_support using((user_id=(select auth.uid()) and (select photography_private.active_customer_only_v2())) or (select photography_private.staff()));
alter policy photo_v2_orders_read on public.photo_v2_orders using((customer_id=(select auth.uid()) and (select photography_private.active_customer_only_v2())) or ((select photography_private.active_staff_role_v2())='admin') or ((select photography_private.active_staff_role_v2())='manufacturer' and manufacturer_id=(select auth.uid())));
alter policy photo_v2_support_read on public.photo_v2_support using((user_id=(select auth.uid()) and (select photography_private.active_customer_only_v2())) or ((select photography_private.active_staff_role_v2())='admin') or ((select photography_private.active_staff_role_v2())='manufacturer' and exists(select 1 from public.photo_v2_orders o where o.id=photo_v2_support.order_id and o.manufacturer_id=(select auth.uid()))));
alter policy photo_v2_staff_inventory_all on public.photo_v2_inventory using((select photography_private.active_staff_role_v2()) in ('admin','manufacturer'));
alter policy photo_v2_staff_stock_read on public.photo_v2_stock_history using((select photography_private.active_staff_role_v2()) in ('admin','manufacturer'));
alter policy photo_upload_own on storage.objects with check(bucket_id='photo-order-images' and (storage.foldername(name))[1]=(select auth.uid())::text and (select photography_private.active_customer_only_v2()));
alter policy photo_download_scoped on storage.objects using(bucket_id='photo-order-images' and (((storage.foldername(name))[1]=(select auth.uid())::text and (select photography_private.active_customer_only_v2())) or ((select photography_private.staff()) and exists(select 1 from public.photo_order_items i where i.photo_path=objects.name))));
alter policy photo_unattached_remove on storage.objects using(bucket_id='photo-order-images' and (storage.foldername(name))[1]=(select auth.uid())::text and (select photography_private.active_customer_only_v2()) and not exists(select 1 from public.photo_order_items i where i.photo_path=objects.name));
alter policy photo_v2_staff_photo_read on storage.objects using(bucket_id='photo-order-images' and exists(select 1 from public.photo_v2_orders o cross join lateral jsonb_array_elements(o.items) i(value) where ((select photography_private.active_staff_role_v2())='admin' or ((select photography_private.active_staff_role_v2())='manufacturer' and o.manufacturer_id=(select auth.uid()))) and (i.value->'photos') ? objects.name));
CREATE OR REPLACE FUNCTION photography_private.checkout_v2(p_request uuid, p_name text, p_phone text, p_address text, p_notes text, p_lines jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); oid uuid; acct public.photo_profiles; line jsonb; inv public.photo_v2_inventory;
 n integer; sub integer:=0; result_items jsonb:='[]'; paths jsonb; path text;
begin
 select * into acct from public.photo_profiles where id=uid and active for update;
 if not found or not photography_private.active_customer_only_v2() then raise exception 'Active Customer access required' using errcode='42501'; end if;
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
 insert into public.photo_v2_stock_history(sku,actor,change,previous_quantity,new_quantity,reason)
 values(inv.sku,uid,-n,inv.stock+n,inv.stock,'Checkout request '||p_request::text);
 paths:=coalesce(line->'photos','[]');
 if jsonb_typeof(paths) <> 'array' or jsonb_array_length(paths)>200 then raise exception 'Invalid photo list'; end if;
 for path in select jsonb_array_elements_text(paths) loop
 if split_part(path,'/',1)<>uid::text or not exists(select 1 from storage.objects where bucket_id='photo-order-images' and name=path) then raise exception 'Photo does not belong to this account'; end if;
 end loop;
 if jsonb_array_length(paths)=0 and nullif(trim(line->>'googleDriveLink'),'') is null then raise exception 'A photo submission is required'; end if;
 if line->>'googleDriveLink' is not null and line->>'googleDriveLink' !~ '^https://drive[.]google[.]com/' then raise exception 'Invalid Drive link'; end if;
 result_items:=result_items||jsonb_build_array(inv.details||jsonb_build_object('productId',inv.product_id,'sku',inv.sku,'qty',n,'price',inv.price,'photos',paths,'googleDriveLink',line->>'googleDriveLink','monogram',left(line->>'monogram',150)));
 sub:=sub+n*inv.price;
 end loop;
 insert into public.photo_v2_orders(customer_id,request_id,customer_email,customer_name,customer_phone,delivery_address,delivery_notes,items,subtotal,gst,stage_history)
 values(uid,p_request,acct.email,trim(p_name),trim(p_phone),trim(p_address),coalesce(p_notes,''),result_items,sub,round(sub*.12),jsonb_build_object('0',now())) returning id into oid;
 return oid;
end $function$
;
CREATE OR REPLACE FUNCTION photography_private.checkout(p_request uuid, p_name text, p_phone text, p_address text, p_notes text, p_items jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); oid uuid; account public.photo_profiles; line jsonb; product public.photo_catalogue; units integer; sub integer:=0; path text;
begin
 select * into account from public.photo_profiles where id=uid and active for update;
 if not found or not photography_private.active_customer_only_v2() then raise exception 'Active Customer access required' using errcode='42501'; end if;
 select id into oid from public.photo_orders where customer_id=uid and request_id=p_request;
 if found then return oid; end if;
 if p_request is null or not coalesce(length(trim(p_name)) between 2 and 150,false) or not coalesce(length(trim(p_phone)) between 7 and 35,false)
 or not coalesce(length(trim(p_address)) between 8 and 750,false) or length(coalesce(p_notes,''))>1500
 or p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 20 then raise exception 'Check your checkout details'; end if;
 insert into public.photo_orders(customer_id,request_id,customer_name,customer_email,customer_phone,delivery_address,delivery_notes)
 values(uid,p_request,trim(p_name),account.email,trim(p_phone),trim(p_address),coalesce(p_notes,'')) returning id into oid;
 for line in select value from jsonb_array_elements(p_items) order by value->>'product_id' loop
  units:=(line->>'qty')::integer; path:=line->>'photo_path';
  if units is null or units not between 1 and 99 or path is null or split_part(path,'/',1)<>uid::text or length(path)>200
    or not exists(select 1 from storage.objects where bucket_id='photo-order-images' and name=path)
    or not coalesce(jsonb_typeof(line->'options')='object' and length((line->'options')::text)<=2000,false)
  then raise exception 'Invalid quantity, photo, or options'; end if;
  update public.photo_catalogue set stock=stock-units where id=line->>'product_id' and published and not paused and stock>=units returning * into product;
  if not found then raise exception 'One of your items has insufficient stock'; end if;
  insert into public.photo_order_items(order_id,product_id,snapshot,qty,price,options,photo_path)
    values(oid,product.id,product.details,units,product.price,line->'options',path);
  sub:=sub+units*product.price;
 end loop;
 update public.photo_orders set subtotal=sub,gst=round(sub*0.12) where id=oid;
 insert into public.photo_order_history(order_id,stage) values(oid,0);
 return oid;
end $function$
;
CREATE OR REPLACE FUNCTION photography_private.checkout_referred(p_request uuid, p_name text, p_phone text, p_address text, p_notes text, p_items jsonb, p_ref text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare oid uuid; uid uuid:=auth.uid(); existing boolean;
begin
 perform 1 from public.photo_profiles where id=uid and active for update;
 if not found or not photography_private.active_customer_only_v2() then raise exception 'Active Customer access required' using errcode='42501'; end if;
 select exists(select 1 from public.photo_orders where customer_id=uid and request_id=p_request) into existing;
 oid:=photography_private.checkout(p_request,p_name,p_phone,p_address,p_notes,p_items);
 if not existing and p_ref ~ '^MP-[A-F0-9]{32}$' then
  insert into public.photo_referral_orders(order_id,ambassador_id)
  select oid,a.user_id from public.photo_ambassadors a join public.photo_profiles p on p.id=a.user_id
  where a.referral_code=p_ref and a.active and p.active and a.user_id<>uid;
 end if;
 return oid;
end $function$
;
CREATE OR REPLACE FUNCTION photography_private.review(p_product text, p_rating smallint, p_comment text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if auth.uid() is null or not photography_private.active_customer_only_v2() or not exists(
 select 1 from public.photo_orders o join public.photo_order_items i on i.order_id=o.id
 where o.customer_id=auth.uid() and o.stage=7 and i.product_id=p_product)
 then raise exception 'A delivered order is required'; end if;
 insert into public.photo_reviews(user_id,product_id,author,rating,comment)
  select id,p_product,coalesce(nullif(trim(split_part(name,' ',1)),''),'Customer'),p_rating,trim(p_comment)
  from public.photo_profiles where id=auth.uid();
end $function$
;
CREATE OR REPLACE FUNCTION photography_private.support_create_v2(p_subject text, p_message text, p_order uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p public.photo_profiles;tid uuid;
begin
 select * into p from public.photo_profiles where id=auth.uid() and active;
 if not found or not photography_private.active_customer_only_v2() then raise exception 'Active Customer access required' using errcode='42501';end if;
 if p_order is not null and not exists(select 1 from public.photo_v2_orders where id=p_order and customer_id=p.id) then raise exception 'Order not found';end if;
 insert into public.photo_v2_support(user_id,order_id,name,email,subject,message)
 values(p.id,p_order,p.name,p.email,trim(p_subject),trim(p_message)) returning id into tid;
 return tid;
end $function$
;
CREATE OR REPLACE FUNCTION photography_private.order_update_v2(p_id uuid, p_expected integer, p_target integer, p_reason text, p_payment text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r text;
begin
  r := photography_private.active_staff_role_v2();

  if r is null then
    raise exception 'Staff access required';
  end if;

  if p_payment is not null then
    if r <> 'admin' or p_payment not in ('Pending', 'Confirmed', 'Failed', 'Refunded') then
      raise exception 'Admin payment access required';
    end if;
    update public.photo_v2_orders
    set payment_status = p_payment
    where id = p_id;
  else
    if p_expected is null
      or p_target is null
      or abs(p_expected - p_target) <> 1
      or p_target not between 0 and 8
      or (p_target < p_expected and (p_expected = 8 or length(trim(coalesce(p_reason, ''))) < 3)) then
      raise exception 'Invalid order transition';
    end if;

    update public.photo_v2_orders
    set stage = p_target,
        stage_history = case
          when p_target < p_expected then stage_history - (p_expected::text)
          else stage_history || jsonb_build_object(p_target::text, now())
        end
    where id = p_id
      and stage = p_expected
      and (
        r = 'admin'
        or (r = 'manufacturer' and manufacturer_id = auth.uid())
      );
  end if;

  if not found then
    raise exception 'Order changed or unavailable; refresh and retry';
  end if;
end $function$
;
CREATE OR REPLACE FUNCTION photography_private.order_assign_v2(p_id uuid, p_manufacturer_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if photography_private.active_staff_role_v2() is distinct from 'admin' then
    raise exception 'Admin access required';
  end if;

  if p_manufacturer_id is not null and not exists (
    select 1 from public.photo_v2_staff s join public.photo_profiles p on p.id=s.user_id
    where s.user_id = p_manufacturer_id and s.role = 'manufacturer' and s.active and p.active
  ) then
    raise exception 'Active manufacturer required';
  end if;

  update public.photo_v2_orders
  set manufacturer_id = p_manufacturer_id
  where id = p_id;

  if not found then
    raise exception 'Order not found';
  end if;
end $function$
;
CREATE OR REPLACE FUNCTION photography_private.stock_update_v2(p_sku text, p_delta integer, p_reason text, p_active boolean)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare old_stock int;new_stock int;mid uuid;
begin
 if photography_private.active_staff_role_v2() is null then raise exception 'Staff access required'; end if;
 if p_active is not null then
 update public.photo_v2_inventory set active=p_active where sku=p_sku or product_id=p_sku or left(sku,length(p_sku)+1)=p_sku||'-';
 if not found then raise exception 'Inventory SKU not found';end if;return null;
 end if;
 if p_delta is null or p_delta=0 or p_delta not between -10000 and 10000 or length(trim(coalesce(p_reason,''))) not between 2 and 500 then raise exception 'Invalid stock adjustment';end if;
 select stock into old_stock from public.photo_v2_inventory where sku=p_sku for update;
 if not found or old_stock+p_delta<0 then raise exception 'SKU missing or stock would become negative';end if;
 new_stock:=old_stock+p_delta;
 update public.photo_v2_inventory set stock=new_stock where sku=p_sku;
 insert into public.photo_v2_stock_history(sku,actor,change,previous_quantity,new_quantity,reason)
 values(p_sku,auth.uid(),p_delta,old_stock,new_stock,trim(p_reason)) returning id into mid;
 return mid;
end $function$
;
CREATE OR REPLACE FUNCTION photography_private.staff_active_v2(p_id uuid, p_active boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if photography_private.active_staff_role_v2() is distinct from 'admin' then raise exception 'Admin access required';end if;
 if p_active is null then raise exception 'Invalid staff status';end if;
 update public.photo_v2_staff set active=p_active where user_id=p_id and role='manufacturer';
 if not found then raise exception 'Manufacturer not found';end if;
end $function$
;
create or replace function photography_private.support_update_v2(p_id uuid,p_status text)
returns void language plpgsql security definer set search_path=''
as $function$
declare r text:=photography_private.active_staff_role_v2();
begin
 if r is null then raise exception 'Active staff access required' using errcode='42501';end if;
 if p_status not in ('Received','In Review','Resolved') then raise exception 'Invalid status';end if;
 update public.photo_v2_support t set status=p_status where t.id=p_id and (r='admin' or (r='manufacturer' and exists(select 1 from public.photo_v2_orders o where o.id=t.order_id and o.manufacturer_id=auth.uid())));
 if not found then raise exception 'Ticket not found or outside assigned orders' using errcode='42501';end if;
end $function$;
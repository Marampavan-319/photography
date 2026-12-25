create or replace function photography_private.validate_sku_submissions_v2(p_requirements jsonb,p_line jsonb) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare groups jsonb; req jsonb; grp jsonb; paths jsonb; n int; link text;
begin
 if p_requirements is null then return null; end if;
 if jsonb_typeof(p_requirements) is distinct from 'array' or jsonb_array_length(p_requirements)<1 then raise exception 'SKU submission configuration missing';end if;
 groups:=p_line->'submissions';
 if groups is null and jsonb_array_length(p_requirements)=1 then
  groups:=jsonb_build_array(jsonb_build_object('groupId',p_requirements->0->>'id','photos',coalesce(p_line->'photos','[]'::jsonb),'googleDriveLink',p_line->>'googleDriveLink'));
 end if;
 if jsonb_typeof(groups) is distinct from 'array' or jsonb_array_length(groups)<>jsonb_array_length(p_requirements) then raise exception 'Complete every required product submission'; end if;
 for req in select value from jsonb_array_elements(p_requirements) loop
  select count(*),min(v::text)::jsonb into n,grp from jsonb_array_elements(groups) v where v->>'groupId'=req->>'id';
  if n<>1 then raise exception 'Missing or duplicate required submission group: %',req->>'id';end if;
  paths:=coalesce(grp->'photos','[]'::jsonb);link:=nullif(btrim(grp->>'googleDriveLink'),'');
  if jsonb_typeof(paths) is distinct from 'array' then raise exception 'Invalid photos'; end if;
  if exists(select 1 from jsonb_array_elements(paths) photo where jsonb_typeof(photo)<>'string') then raise exception 'Invalid photo path';end if;
  if req->>'method'='drive' then
    if link is null or link !~ '^https://drive[.]google[.]com/[^[:space:]]+$' or jsonb_array_length(paths)<>0 then raise exception 'Valid Google Drive link required for %',req->>'id';end if;
  elsif req->>'method'='upload' then
    if link is not null or jsonb_array_length(paths) not between (req->>'min')::int and (req->>'max')::int or (select count(distinct v) from jsonb_array_elements_text(paths) v)<>jsonb_array_length(paths) then raise exception 'Required photo count not met for %',req->>'id';end if;
  else raise exception 'Invalid submission configuration';
  end if;
 end loop;
 return groups;
end$$;
revoke all on function photography_private.validate_sku_submissions_v2(jsonb,jsonb) from public,anon,authenticated;
CREATE OR REPLACE FUNCTION photography_private.checkout_v2(p_request uuid, p_name text, p_phone text, p_address text, p_notes text, p_lines jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); oid uuid; acct public.photo_profiles; line jsonb; inv public.photo_v2_inventory;
 n integer; sub integer:=0; result_items jsonb:='[]'; paths jsonb; path text; groups jsonb; drive_link text;
begin
 select * into acct from public.photo_profiles where id=uid and active for update;
 if not found or not photography_private.active_customer_only_v2() then raise exception 'Active Customer access required' using errcode='42501'; end if;
 select id into oid from public.photo_v2_orders where customer_id=uid and request_id=p_request;
 if found then return oid; end if;
 if p_request is null or not coalesce(length(trim(p_name)) between 2 and 150,false)
 or not coalesce(regexp_replace(trim(p_phone),'[ ()-]','','g') ~ '^(\+91|91|0)?[6-9][0-9]{9}$',false)
 or not coalesce(length(trim(p_address)) between 8 and 750 and p_address ~ '(^|[^0-9])[1-9][0-9]{5}([^0-9]|$)',false)
 or length(coalesce(p_notes,''))>1500 or jsonb_typeof(p_lines) is distinct from 'array'
 or jsonb_array_length(p_lines) not between 1 and 20 then raise exception 'Invalid checkout details'; end if;
 for line in select value from jsonb_array_elements(p_lines) order by value->>'sku' loop
 n:=(line->>'qty')::integer;
 if n is null or n not between 1 and 99 then raise exception 'Invalid quantity'; end if;
 update public.photo_v2_inventory set stock=stock-n where sku=line->>'sku' and active and stock>=n returning * into inv;
 if not found then raise exception 'Product variant is not yet available or stock is insufficient'; end if;
 insert into public.photo_v2_stock_history(sku,actor,change,previous_quantity,new_quantity,reason)
 values(inv.sku,uid,-n,inv.stock+n,inv.stock,'Checkout request '||p_request::text);
 groups:=photography_private.validate_sku_submissions_v2(inv.details->'submissionRequirements',line);
 if groups is not null then
   select coalesce(jsonb_agg(distinct p),'[]'::jsonb) into paths from jsonb_array_elements(groups) g cross join lateral jsonb_array_elements(coalesce(g->'photos','[]'::jsonb)) p;
   select g->>'googleDriveLink' into drive_link from jsonb_array_elements(groups) g where nullif(btrim(g->>'googleDriveLink'),'') is not null limit 1;
 else paths:=coalesce(line->'photos','[]');drive_link:=line->>'googleDriveLink'; end if;

 if jsonb_typeof(paths) <> 'array' or jsonb_array_length(paths)>200 then raise exception 'Invalid photo list'; end if;
 for path in select jsonb_array_elements_text(paths) loop
 if split_part(path,'/',1)<>uid::text or not exists(select 1 from storage.objects where bucket_id='photo-order-images' and name=path) then raise exception 'Photo does not belong to this account'; end if;
 end loop;
 if jsonb_array_length(paths)=0 and nullif(trim(drive_link),'') is null then raise exception 'A photo submission is required'; end if;
 if drive_link is not null and drive_link !~ '^https://drive[.]google[.]com/' then raise exception 'Invalid Drive link'; end if;
 result_items:=result_items||jsonb_build_array(inv.details||jsonb_build_object('productId',inv.product_id,'sku',inv.sku,'qty',n,'price',inv.price,'photos',paths,'googleDriveLink',drive_link,'submissions',groups,'monogram',left(line->>'monogram',150)));
 sub:=sub+n*inv.price;
 end loop;
 insert into public.photo_v2_orders(customer_id,request_id,customer_email,customer_name,customer_phone,delivery_address,delivery_notes,items,subtotal,gst,stage_history)
 values(uid,p_request,acct.email,trim(p_name),trim(p_phone),trim(p_address),coalesce(p_notes,''),result_items,sub,round(sub*((public.photo_pricing_settings_v2()->>'gstRate')::numeric)),jsonb_build_object('0',now())) returning id into oid;
 return oid;
end $function$
;

alter table public.photo_v2_orders add column if not exists test_payment_method text check (test_payment_method in ('UPI / QR (GPay, PhonePe, BHIM)','Credit or Debit Card','Net Banking'));
create or replace function photography_private.checkout_preview_v2(p_request uuid,p_name text,p_phone text,p_address text,p_notes text,p_lines jsonb,p_method text) returns uuid language plpgsql security definer set search_path='' as $$
declare oid uuid; method text;
begin
 if p_method is null or p_method not in ('UPI / QR (GPay, PhonePe, BHIM)','Credit or Debit Card','Net Banking') then raise exception 'Choose a valid simulated payment method';end if;
 oid:=photography_private.checkout_v2(p_request,p_name,p_phone,p_address,p_notes,p_lines);
 select test_payment_method into method from public.photo_v2_orders where id=oid and customer_id=auth.uid() for update;
 if not found then raise exception 'Order authorization failed' using errcode='42501';end if;
 if method is not null and method<>p_method then raise exception 'Existing test order used a different payment method';end if;
 if method is null then update public.photo_v2_orders set test_payment_method=p_method where id=oid and customer_id=auth.uid();end if;
 return oid;
end$$;
revoke all on function photography_private.checkout_preview_v2(uuid,text,text,text,text,jsonb,text) from public,anon,authenticated;
grant execute on function photography_private.checkout_preview_v2(uuid,text,text,text,text,jsonb,text) to authenticated;
create or replace function public.photo_checkout_preview_v2(p_request uuid,p_name text,p_phone text,p_address text,p_notes text,p_lines jsonb,p_method text) returns uuid language sql security invoker set search_path='' as $$select photography_private.checkout_preview_v2(p_request,p_name,p_phone,p_address,p_notes,p_lines,p_method)$$;
revoke all on function public.photo_checkout_preview_v2(uuid,text,text,text,text,jsonb,text) from public,anon;
grant execute on function public.photo_checkout_preview_v2(uuid,text,text,text,text,jsonb,text) to authenticated;
create or replace function public.photo_quote_v2(p_lines jsonb) returns jsonb language plpgsql stable security invoker set search_path='' as $$
declare line jsonb; inventory record; qty int; subtotal bigint:=0; rate numeric:=(public.photo_pricing_settings_v2()->>'gstRate')::numeric; tax bigint;
begin
 if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) not between 1 and 20 then raise exception 'Invalid quote lines';end if;
 for line in select value from jsonb_array_elements(p_lines) loop
  qty:=(line->>'qty')::int;
  if qty is null or qty not between 1 and 99 then raise exception 'Invalid quantity';end if;
  select sku,price,stock into inventory from public.photo_v2_inventory where sku=line->>'sku' and active;
  if not found or qty>inventory.stock then raise exception 'SKU unavailable';end if;
  subtotal:=subtotal+qty*inventory.price;
 end loop;
 tax:=round(subtotal*rate);return jsonb_build_object('subtotal',subtotal,'gst',tax,'total',subtotal+tax,'gstRate',rate);
end$$;
revoke all on function public.photo_quote_v2(jsonb) from public;
grant execute on function public.photo_quote_v2(jsonb) to anon,authenticated;
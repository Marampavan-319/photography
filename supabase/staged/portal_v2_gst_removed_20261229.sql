-- New orders have no additional GST; keep historical amounts and API compatibility.
CREATE OR REPLACE FUNCTION public.photo_pricing_settings_v2()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$select jsonb_build_object('gstRate',0,'paymentMode','test_only','estimatedDispatch','4-5 business days')$function$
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
 update public.photo_orders set subtotal=sub,gst=0 where id=oid;
 insert into public.photo_order_history(order_id,stage) values(oid,0);
 return oid;
end $function$
;


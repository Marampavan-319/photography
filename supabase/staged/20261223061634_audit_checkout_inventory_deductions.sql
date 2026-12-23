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

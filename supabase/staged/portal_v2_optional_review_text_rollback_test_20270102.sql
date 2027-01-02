begin;
do $test$
declare owner uuid; staff_id uuid; delivery uuid:=gen_random_uuid(); pending uuid:=gen_random_uuid(); returned uuid:=gen_random_uuid(); cancelled uuid:=gen_random_uuid(); other uuid:=gen_random_uuid(); rid uuid; rid2 uuid; items jsonb:='[{"productId":"mp-albums-01","name":"Studio Photo Album","options":{"Size":"A3","Photo Capacity":"80 Photos"}},{"productId":"mp-albums-01","name":"Studio Photo Album","options":{"Size":"A4"}}]'::jsonb;
begin
 select p.id into owner from public.photo_profiles p where p.active and not exists(select 1 from public.photo_v2_staff s where s.user_id=p.id) and not exists(select 1 from public.photo_ambassadors a where a.user_id=p.id) limit 1;
 select user_id into staff_id from public.photo_v2_staff limit 1;
 if owner is null or staff_id is null then raise exception 'missing test identities';end if;
 insert into public.photo_v2_orders(id,request_id,customer_id,customer_email,customer_name,customer_phone,delivery_address,delivery_notes,stage,payment_status,order_status,subtotal,gst,items,stage_history)
 values(delivery,gen_random_uuid(),owner,'test@example.test','Review test','0000000000','Test','',1,'Confirmed',null,100,0,items,'{}'),
 (pending,gen_random_uuid(),owner,'test@example.test','Review test','0000000000','Test','',0,'Pending',null,100,0,items,'{}'),
 (returned,gen_random_uuid(),owner,'test@example.test','Review test','0000000000','Test','',8,'Refunded','Returned',100,0,items,'{}'),
 (cancelled,gen_random_uuid(),owner,'test@example.test','Review test','0000000000','Test','',1,'Confirmed','Cancelled',100,0,items,'{}'),
 (other,gen_random_uuid(),staff_id,'test@example.test','Review test','0000000000','Test','',8,'Confirmed',null,100,0,items,'{}');
 perform set_config('request.jwt.claim.sub',owner::text,true);
 if not photography_private.active_customer_only_v2() then raise exception 'customer identity not accepted';end if;
 if jsonb_array_length(public.photo_my_purchase_reviews_v2())<>4 then raise exception 'eligible list should contain only confirmed and returned lines';end if;
 begin perform public.photo_save_purchase_review_v2(pending,1,5,'Not eligible'); raise exception 'Pending accepted';exception when insufficient_privilege then null;end;
 begin perform public.photo_save_purchase_review_v2(other,1,5,'Not owner'); raise exception 'Cross-order accepted';exception when insufficient_privilege then null;end;
 begin perform public.photo_save_purchase_review_v2(cancelled,1,5,'Cancelled order'); raise exception 'Cancelled accepted';exception when insufficient_privilege then null;end;
 perform public.photo_save_purchase_review_v2(returned,1,2,'Returned item feedback');
 rid:=public.photo_save_purchase_rating_review_v2(delivery,1,1,null,null);
 if not exists(select 1 from public.photo_v2_reviews where id=rid and rating=1 and title='' and comment='') then raise exception 'Rating-only submission failed';end if;
 if public.photo_save_purchase_rating_review_v2(delivery,1,1,'','Written without title')<>rid then raise exception 'Review did not reuse rating';end if;
 if public.photo_save_purchase_rating_review_v2(delivery,1,3,null,null)<>rid then raise exception 'Rating update duplicated row';end if;
 if not exists(select 1 from public.photo_v2_reviews where id=rid and rating=3 and title='' and comment='Written without title') then raise exception 'Rating change erased written review';end if;
 if public.photo_save_purchase_rating_review_v2(delivery,1,4,'Optional title','Edited customer review')<>rid then raise exception 'Title update created duplicate';end if;
 if not exists(select 1 from public.photo_v2_reviews where id=rid and title='Optional title') then raise exception 'Optional title not stored';end if;
 begin perform public.photo_save_purchase_rating_review_v2(pending,1,4,null,null);raise exception 'Pending rating accepted';exception when insufficient_privilege then null;end;
 begin perform public.photo_save_purchase_rating_review_v2(other,1,4,null,null);raise exception 'Cross-owner rating accepted';exception when insufficient_privilege then null;end;
 if has_function_privilege('anon','public.photo_save_purchase_rating_review_v2(uuid,integer,integer,text,text)','execute') then raise exception 'Anonymous rating permission';end if;
 rid2:=public.photo_save_purchase_review_v2(delivery,2,5,'Test review for A4');
 if rid=rid2 then raise exception 'Variants collided';end if;
 if public.photo_save_purchase_review_v2(delivery,1,4,'Edited customer review')<>rid then raise exception 'Edit created duplicate';end if;
 if not exists(select 1 from public.photo_v2_reviews where id=rid and rating=4 and verified and variant='A3 / 80 Photos') then raise exception 'Stored review mismatch';end if;
 perform set_config('request.jwt.claim.sub',staff_id::text,true);
 begin perform public.photo_delete_purchase_review_v2(rid);raise exception 'Staff delete accepted';exception when insufficient_privilege then null;end;
 begin perform public.photo_my_purchase_reviews_v2();raise exception 'Staff listing accepted';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',owner::text,true);
 if not public.photo_delete_purchase_review_v2(rid) then raise exception 'Delete failed';end if;
 if exists(select 1 from public.photo_v2_reviews where id=rid) then raise exception 'Not deleted';end if;
 if has_function_privilege('anon','public.photo_save_purchase_review_v2(uuid,integer,integer,text)','execute') or has_function_privilege('authenticated','public.photo_submit_review_v2(text,integer,text,text,text)','execute') or has_column_privilege('anon','public.photo_v2_reviews','order_id','select') then raise exception 'Permissions regression';end if;
end $test$;
rollback;

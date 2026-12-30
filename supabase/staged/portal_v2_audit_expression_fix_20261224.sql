create or replace function photography_private.record_portal_event_v2()
returns trigger language plpgsql security definer set search_path=''
as $function$
declare r jsonb:=to_jsonb(new); prior jsonb:=case when TG_OP='UPDATE' then to_jsonb(old) else '{}'::jsonb end; actor uuid:=auth.uid(); actorrole text:=coalesce(photography_private.active_staff_role_v2(),case when photography_private.active_ambassador_only_v2() then 'ambassador' when photography_private.active_customer_only_v2() then 'customer' else 'system' end); event text:=TG_TABLE_NAME||' '||lower(TG_OP); target text:=coalesce(r->>'id',r->>'user_id',r->>'sku','');
begin
 if tg_table_name='photo_v2_orders' then
  if tg_op='UPDATE' and (r->>'stage',r->>'payment_status',r->>'manufacturer_id') is not distinct from (prior->>'stage',prior->>'payment_status',prior->>'manufacturer_id') then return new;end if;
  if tg_op='UPDATE' and r->>'stage' is distinct from prior->>'stage' then
   event:='Order stage updated';insert into public.photo_v2_notifications(recipient_id,recipient_role,title,message) values(new.customer_id,'customer','Order status updated','Your order has a new production status.');
  elsif tg_op='UPDATE' and r->>'payment_status' is distinct from prior->>'payment_status' then event:='Payment status updated';
  elsif tg_op='UPDATE' then event:='Manufacturer assignment updated';else event:='Order placed';end if;
 elsif tg_table_name='photo_applications' then
  if tg_op='UPDATE' and r->>'status' is not distinct from prior->>'status' then return new;end if;
  if tg_op='UPDATE' then event:='Application '||(r->>'status');insert into public.photo_v2_notifications(recipient_id,recipient_role,title,message) values(new.customer_id,'customer','Ambassador application updated','Application status: '||new.status);else event:='Ambassador application submitted';end if;
 elsif tg_table_name='photo_v2_support' then
  if tg_op='UPDATE' and r->>'status' is not distinct from prior->>'status' then return new;end if;
  if tg_op='UPDATE' then event:='Support status updated';insert into public.photo_v2_notifications(recipient_id,recipient_role,title,message) values(new.user_id,'customer','Support update','Your support request status changed.');else event:='Support request created';end if;
 elsif tg_table_name='photo_v2_stock_history' then event:='Stock quantity changed';actor:=new.actor;
 elsif tg_table_name='photo_v2_posts' then event:='Campus post published';
 elsif tg_table_name='photo_v2_reviews' then event:='Product review saved';
 elsif tg_table_name='photo_ambassadors' then
  if tg_op='UPDATE' and r->>'active' is not distinct from prior->>'active' then return new;end if;
  event:='Ambassador account status updated';
 elsif tg_table_name='photo_v2_staff' then
  if tg_op='UPDATE' and r->>'active' is not distinct from prior->>'active' then return new;end if;
  event:='Staff account status updated';
 elsif tg_table_name='ambassador_payouts_v2' then
  if tg_op='UPDATE' and r->>'status' is not distinct from prior->>'status' then return new;end if;
  event:='Ambassador payout record updated';insert into public.photo_v2_notifications(recipient_id,recipient_role,title,message) values(new.ambassador_id,'ambassador','Payout update','Payout request status: '||new.status);
 elsif tg_table_name='ambassador_customer_referrals_v2' then
  event:='Customer referral recorded';target:=new.customer_id::text;insert into public.photo_v2_notifications(recipient_id,recipient_role,title,message) values(new.ambassador_id,'ambassador','New referred customer','A customer registered using your referral code.');
 end if;
 insert into public.photo_v2_audit_events(actor_id,actor_role,action,record_id,details) values(actor,actorrole,event,target,'Recorded by database');
 return new;
end $function$;


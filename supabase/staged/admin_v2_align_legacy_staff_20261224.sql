create or replace function photography_private.staff()
returns boolean language sql stable security definer set search_path to ''
as $function$
select exists(select 1 from public.photo_v2_staff s join public.photo_profiles p on p.id=s.user_id
where s.user_id=(select auth.uid()) and s.role='admin' and s.active and p.active)
$function$;
CREATE OR REPLACE FUNCTION photography_private.operation(action text, target text, payload jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare newstage smallint; newstock integer; amount integer; app public.photo_applications;
begin
 if auth.uid() is null or not photography_private.staff() then raise exception 'Staff access required'; end if;
 if action='advance' then
  update public.photo_orders set stage=stage+1 where id=target::uuid and stage=(payload->>'stage')::smallint and stage<7 returning stage into newstage;
  if not found then raise exception 'Order changed; reload and retry'; end if;
  insert into public.photo_order_history(order_id,stage) values(target::uuid,newstage);
 elsif action='review_application' then
  if (payload->>'decision') is null or (payload->>'decision') not in ('Approved','Rejected') then raise exception 'Invalid decision'; end if;
  update public.photo_applications set status=payload->>'decision', reviewed_at=now(),review_notes=left(payload->>'notes',1500) where id=target::uuid and status='Pending' returning * into app;
  if not found then raise exception 'Application is not pending'; end if;
  if app.status='Approved' then
   insert into public.photo_ambassadors(user_id,application_id,referral_code)
    values(app.customer_id,app.id,'MP-'||upper(replace(gen_random_uuid()::text,'-','')));
  end if;
 elsif action='set_ambassador' then
  update public.photo_ambassadors set active=(payload->>'active')::boolean where user_id=target::uuid;
  if not found then raise exception 'Ambassador not found'; end if;
 elsif action='set_customer' then
  update public.photo_profiles set active=(payload->>'active')::boolean where id=target::uuid
   and not exists(select 1 from public.photo_v2_staff where user_id=target::uuid);
  if not found then raise exception 'Customer account not found'; end if;
 elsif action='pause' then
  update public.photo_catalogue set paused=(payload->>'paused')::boolean where id=target and published;
  if not found then raise exception 'Product not found'; end if;
 elsif action='support_review' then
  update public.photo_support set status='In Review' where id=target::uuid;
  if not found then raise exception 'Support request not found'; end if;
 elsif action='stock' then
  amount:=(payload->>'delta')::integer;
  if amount is null or amount=0 or amount not between -10000 and 10000 or not coalesce(length(trim(payload->>'reason')) between 2 and 500,false) then raise exception 'Invalid stock adjustment'; end if;
  update public.photo_catalogue set stock=stock+amount where id=target and stock+amount>=0 returning stock into newstock;
  if not found then raise exception 'Product not found or insufficient stock'; end if;
  insert into public.photo_stock_history(product_id,delta,stock_after,reason) values(target,amount,newstock,trim(payload->>'reason'));
 elsif action='publish_review' then
  update public.photo_reviews set published=true where id=target::uuid;
  if not found then raise exception 'Review not found'; end if;
 else raise exception 'Unsupported staff operation'; end if;
end $function$
;
create or replace function public.photo_admin_approve_existing_ambassador_v2(p_application_id uuid, p_actor uuid, p_referral text)
returns jsonb language plpgsql security invoker set search_path = ''
as $function$
declare app public.photo_applications%rowtype;
begin
 if not exists(select 1 from public.photo_v2_staff s join public.photo_profiles p on p.id=s.user_id where s.user_id=p_actor and s.role='admin' and s.active and p.active) then raise exception 'Active Admin access required' using errcode='42501'; end if;
 if p_referral is null or p_referral !~ '^MP-[A-Z0-9]{6}$' then raise exception 'Invalid referral code' using errcode='22023'; end if;
 select * into app from public.photo_applications where id=p_application_id for update;
 if not found or app.status <> 'Pending' then raise exception 'Application is not pending' using errcode='22023'; end if;
 if not exists(select 1 from public.photo_profiles where id=app.customer_id and active) then raise exception 'Applicant not active' using errcode='42501'; end if;
 if exists(select 1 from public.photo_v2_staff where user_id=app.customer_id) then raise exception 'Staff account cannot become Ambassador' using errcode='42501'; end if;
 if exists(select 1 from public.photo_ambassadors where user_id=app.customer_id) then raise exception 'Account already has Ambassador access' using errcode='23505'; end if;
 insert into public.photo_ambassadors(user_id,application_id,referral_code,active,college,pincode)
 values(app.customer_id,app.id,p_referral,true,app.college,app.pincode);
 update public.photo_applications set status='Approved',reviewed_at=now(),review_notes='Approved by Admin; existing account retained' where id=app.id;
 return jsonb_build_object('id',app.customer_id,'application_id',app.id,'referral_code',p_referral,'status','Approved');
end;
$function$;
revoke all on function public.photo_admin_approve_existing_ambassador_v2(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.photo_admin_approve_existing_ambassador_v2(uuid,uuid,text) to service_role;
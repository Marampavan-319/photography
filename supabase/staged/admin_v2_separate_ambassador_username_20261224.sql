alter table public.photo_ambassadors add column username text;
update public.photo_ambassadors a set username=split_part(lower(p.email),'@',1) from public.photo_profiles p where p.id=a.user_id;
alter table public.photo_ambassadors alter column username set not null;
alter table public.photo_ambassadors add constraint photo_ambassadors_username_format check(username ~ '^[a-z][a-z0-9._-]{3,19}$');
alter table public.photo_ambassadors add constraint photo_ambassadors_username_key unique(username);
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
  if (payload->>'decision') = 'Approved' then raise exception 'Use the Admin separate-account provisioning endpoint'; end if;
  if (payload->>'decision') is null or (payload->>'decision') <> 'Rejected' then raise exception 'Invalid decision'; end if;
  update public.photo_applications set status=payload->>'decision', reviewed_at=now(),review_notes=left(payload->>'notes',1500) where id=target::uuid and status='Pending' returning * into app;
  if not found then raise exception 'Application is not pending'; end if;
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
drop function if exists public.photo_admin_approve_existing_ambassador_v2(uuid,uuid,text);
create or replace function public.photo_admin_provision_ambassador_v2(p_application_id uuid,p_actor uuid,p_new_user uuid,p_username text,p_referral text)
returns jsonb language plpgsql security invoker set search_path=''
as $function$
declare app public.photo_applications%rowtype; new_profile public.photo_profiles%rowtype;
begin
 if not exists(select 1 from public.photo_v2_staff s join public.photo_profiles p on p.id=s.user_id where s.user_id=p_actor and s.role='admin' and s.active and p.active) then raise exception 'Active Admin access required' using errcode='42501'; end if;
 if p_username is null or p_username !~ '^[a-z][a-z0-9._-]{3,19}$' or p_referral is null or p_referral !~ '^MP-[A-Z0-9]{6}$' then raise exception 'Invalid username or referral code' using errcode='22023'; end if;
 select * into app from public.photo_applications where id=p_application_id for update;
 if not found or app.status <> 'Pending' then raise exception 'Application is not pending' using errcode='22023'; end if;
 if p_new_user=app.customer_id then raise exception 'Ambassador must use a separate account' using errcode='42501'; end if;
 select * into new_profile from public.photo_profiles where id=p_new_user and active;
 if not found or lower(new_profile.email)<>p_username||'@ambassador.mindful.test' then raise exception 'Invalid separately provisioned identity' using errcode='42501'; end if;
 if exists(select 1 from public.photo_v2_staff where user_id=p_new_user or user_id=app.customer_id) or exists(select 1 from public.photo_ambassadors where user_id=p_new_user or application_id=app.id) then raise exception 'Account already assigned or invalid' using errcode='23505'; end if;
 if exists(select 1 from public.photo_ambassadors a join public.photo_applications prior on prior.id=a.application_id where prior.customer_id=app.customer_id) then raise exception 'Customer already has an Ambassador application approved' using errcode='23505'; end if;
 insert into public.photo_ambassadors(user_id,application_id,username,referral_code,active,college,pincode)
 values(p_new_user,app.id,p_username,p_referral,true,app.college,app.pincode);
 update public.photo_applications set status='Approved',reviewed_at=now(),review_notes='Separate Ambassador account provisioned' where id=app.id;
 return jsonb_build_object('id',p_new_user,'application_id',app.id,'username',p_username,'referral_code',p_referral,'status','Approved');
end;
$function$;
revoke all on function public.photo_admin_provision_ambassador_v2(uuid,uuid,uuid,text,text) from public, anon, authenticated;
grant execute on function public.photo_admin_provision_ambassador_v2(uuid,uuid,uuid,text,text) to service_role;
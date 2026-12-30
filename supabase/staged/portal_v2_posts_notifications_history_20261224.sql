create table public.photo_v2_posts(
 id uuid primary key default gen_random_uuid(),created_by uuid not null references public.photo_profiles(id),
 post_type text not null check(post_type in ('gallery','text')),title text not null check(length(title) between 1 and 160),
 caption text not null default '' check(length(caption)<=4000),college text not null check(length(college) between 1 and 200),
 images jsonb not null default '[]' check(jsonb_typeof(images)='array' and jsonb_array_length(images)<=20),
 created_at timestamptz not null default now()
);
create table public.photo_v2_post_recipients(
 post_id uuid not null references public.photo_v2_posts(id) on delete cascade,ambassador_id uuid not null references public.photo_ambassadors(user_id) on delete cascade,
 ambassador_name text not null,primary key(post_id,ambassador_id)
);
create table public.photo_v2_notifications(
 id uuid primary key default gen_random_uuid(),recipient_id uuid not null references public.photo_profiles(id) on delete cascade,
 recipient_role text not null check(recipient_role in ('customer','ambassador')),title text not null,message text not null,
 post_id uuid references public.photo_v2_posts(id) on delete cascade,created_at timestamptz not null default now(),read_at timestamptz
);
create index photo_v2_notifications_owner on public.photo_v2_notifications(recipient_id,created_at desc);
create table public.photo_v2_audit_events(
 id uuid primary key default gen_random_uuid(),actor_id uuid,actor_role text not null,action text not null,record_id text not null,
 details text not null default '',created_at timestamptz not null default now()
);
alter table public.photo_v2_posts enable row level security;
alter table public.photo_v2_post_recipients enable row level security;
alter table public.photo_v2_notifications enable row level security;
alter table public.photo_v2_audit_events enable row level security;
revoke all on public.photo_v2_posts,public.photo_v2_post_recipients,public.photo_v2_notifications,public.photo_v2_audit_events from public,anon,authenticated;
grant select on public.photo_v2_posts,public.photo_v2_post_recipients,public.photo_v2_notifications,public.photo_v2_audit_events to authenticated;
grant update(read_at) on public.photo_v2_notifications to authenticated;
create or replace function photography_private.active_ambassador_only_v2()
returns boolean language sql stable security definer set search_path=''
as $function$select exists(select 1 from public.photo_ambassadors a join public.photo_profiles p on p.id=a.user_id where a.user_id=(select auth.uid()) and a.active and p.active and not exists(select 1 from public.photo_v2_staff s where s.user_id=a.user_id))$function$;
revoke all on function photography_private.active_ambassador_only_v2() from public,anon;
grant execute on function photography_private.active_ambassador_only_v2() to authenticated;
create policy post_recipient_read on public.photo_v2_post_recipients for select to authenticated using((select photography_private.staff()) or (ambassador_id=(select auth.uid()) and (select photography_private.active_ambassador_only_v2())));
create policy post_read on public.photo_v2_posts for select to authenticated using((select photography_private.staff()) or ((select photography_private.active_ambassador_only_v2()) and exists(select 1 from public.photo_v2_post_recipients r where r.post_id=photo_v2_posts.id and r.ambassador_id=(select auth.uid()))));
create policy notification_read on public.photo_v2_notifications for select to authenticated using(recipient_id=(select auth.uid()) and ((recipient_role='customer' and (select photography_private.active_customer_only_v2())) or (recipient_role='ambassador' and (select photography_private.active_ambassador_only_v2()))));
create policy notification_read_mark on public.photo_v2_notifications for update to authenticated using(recipient_id=(select auth.uid()) and ((recipient_role='customer' and (select photography_private.active_customer_only_v2())) or (recipient_role='ambassador' and (select photography_private.active_ambassador_only_v2())))) with check(recipient_id=(select auth.uid()) and ((recipient_role='customer' and (select photography_private.active_customer_only_v2())) or (recipient_role='ambassador' and (select photography_private.active_ambassador_only_v2()))));
create policy audit_read on public.photo_v2_audit_events for select to authenticated using((select photography_private.staff()));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('photo-campus-posts','photo-campus-posts',false,5242880,array['image/jpeg','image/png','image/webp']) on conflict(id) do nothing;
create policy campus_post_upload on storage.objects for insert to authenticated with check(bucket_id='photo-campus-posts' and (select photography_private.staff()) and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy campus_post_read on storage.objects for select to authenticated using(bucket_id='photo-campus-posts' and ((select photography_private.staff()) or ((select photography_private.active_ambassador_only_v2()) and exists(select 1 from public.photo_v2_posts p cross join lateral jsonb_array_elements(p.images) i(value) where i.value->>'storagePath'=objects.name))));
create policy campus_post_unattached_remove on storage.objects for delete to authenticated using(bucket_id='photo-campus-posts' and (select photography_private.staff()) and (storage.foldername(name))[1]=(select auth.uid())::text and not exists(select 1 from public.photo_v2_posts p cross join lateral jsonb_array_elements(p.images) i(value) where i.value->>'storagePath'=objects.name));
create or replace function photography_private.publish_post_v2(p_type text,p_title text,p_caption text,p_college text,p_images jsonb,p_recipients uuid[])
returns jsonb language plpgsql security definer set search_path=''
as $function$
declare owner uuid:=auth.uid(); pid uuid; item jsonb; matched integer;
begin
 if not photography_private.staff() then raise exception 'Admin access required' using errcode='42501';end if;
 if p_type not in ('text','gallery') or length(trim(coalesce(p_title,''))) not between 1 and 160 or length(coalesce(p_caption,''))>4000 or length(trim(coalesce(p_college,''))) not between 1 and 200 or jsonb_typeof(p_images) is distinct from 'array' or jsonb_array_length(p_images)>20 then raise exception 'Invalid post' using errcode='22023';end if;
 for item in select value from jsonb_array_elements(p_images) loop
  if length(coalesce(item->>'title',''))>160 or length(coalesce(item->>'id',''))>200 then raise exception 'Invalid image metadata';end if;
  if item ? 'storagePath' then
   if split_part(item->>'storagePath','/',1)<>owner::text or not exists(select 1 from storage.objects where bucket_id='photo-campus-posts' and name=item->>'storagePath') then raise exception 'Image not authorized' using errcode='42501';end if;
  elsif coalesce(item->>'url','') !~ '^(/images/|/api/catalogue-images/)' or (item->>'url') like '%..%' then raise exception 'Invalid catalogue asset';end if;
 end loop;
 insert into public.photo_v2_posts(created_by,post_type,title,caption,college,images) values(owner,p_type,trim(p_title),trim(coalesce(p_caption,'')),trim(p_college),p_images) returning id into pid;
 insert into public.photo_v2_post_recipients(post_id,ambassador_id,ambassador_name)
 select pid,a.user_id,p.name from public.photo_ambassadors a join public.photo_profiles p on p.id=a.user_id
 where a.active and p.active and lower(trim(coalesce(a.college,'')))=lower(trim(p_college)) and (p_recipients is null or cardinality(p_recipients)=0 or a.user_id=any(p_recipients));
 get diagnostics matched=row_count;if matched=0 then raise exception 'No eligible ambassadors in this college';end if;
 insert into public.photo_v2_notifications(recipient_id,recipient_role,title,message,post_id)
 select ambassador_id,'ambassador','New Post Available',trim(p_title),pid from public.photo_v2_post_recipients where post_id=pid;
 return jsonb_build_object('id',pid,'notificationCount',matched);
end $function$;
revoke all on function photography_private.publish_post_v2(text,text,text,text,jsonb,uuid[]) from public,anon;
grant execute on function photography_private.publish_post_v2(text,text,text,text,jsonb,uuid[]) to authenticated;
create or replace function public.photo_publish_post_v2(p_type text,p_title text,p_caption text,p_college text,p_images jsonb,p_recipients uuid[])
returns jsonb language sql security invoker set search_path=''
as $function$select photography_private.publish_post_v2(p_type,p_title,p_caption,p_college,p_images,p_recipients)$function$;
revoke all on function public.photo_publish_post_v2(text,text,text,text,jsonb,uuid[]) from public,anon;
grant execute on function public.photo_publish_post_v2(text,text,text,text,jsonb,uuid[]) to authenticated;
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
  if tg_op='UPDATE' then event:='Application '||r->>'status';insert into public.photo_v2_notifications(recipient_id,recipient_role,title,message) values(new.customer_id,'customer','Ambassador application updated','Application status: '||new.status);else event:='Ambassador application submitted';end if;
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
revoke all on function photography_private.record_portal_event_v2() from public,anon,authenticated;
create trigger audit_v2_orders after insert or update on public.photo_v2_orders for each row execute function photography_private.record_portal_event_v2();
create trigger audit_v2_applications after insert or update on public.photo_applications for each row execute function photography_private.record_portal_event_v2();
create trigger audit_v2_support after insert or update on public.photo_v2_support for each row execute function photography_private.record_portal_event_v2();
create trigger audit_v2_stock after insert on public.photo_v2_stock_history for each row execute function photography_private.record_portal_event_v2();
create trigger audit_v2_posts after insert on public.photo_v2_posts for each row execute function photography_private.record_portal_event_v2();
create trigger audit_v2_reviews after insert or update on public.photo_v2_reviews for each row execute function photography_private.record_portal_event_v2();
create trigger audit_v2_ambassadors after insert or update on public.photo_ambassadors for each row execute function photography_private.record_portal_event_v2();
create trigger audit_v2_staff after insert or update on public.photo_v2_staff for each row execute function photography_private.record_portal_event_v2();
create trigger audit_v2_payouts after insert or update on photography_private.ambassador_payouts_v2 for each row execute function photography_private.record_portal_event_v2();
create trigger audit_v2_referrals after insert on photography_private.ambassador_customer_referrals_v2 for each row execute function photography_private.record_portal_event_v2();

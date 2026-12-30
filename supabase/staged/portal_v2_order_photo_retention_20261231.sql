-- Terminal order photo retention. Apply only after reviewing the target database.
alter table public.photo_v2_orders
 add column if not exists order_status text,
 add column if not exists photo_retention_due_at timestamptz,
 add column if not exists photo_retention_expired_at timestamptz,
 add column if not exists photo_retention_count integer not null default 0;
create index if not exists photo_order_retention_due_idx on public.photo_v2_orders(photo_retention_due_at)
 where photo_retention_expired_at is null and photo_retention_due_at is not null;

create table if not exists photography_private.order_photo_retention_queue (
 path text primary key,
 customer_id uuid not null,
 queued_at timestamptz not null default now(),
 claimed_at timestamptz,
 deleted_at timestamptz
);
alter table photography_private.order_photo_retention_queue enable row level security;
revoke all on photography_private.order_photo_retention_queue from public,anon,authenticated;
create index if not exists photo_retention_pending_idx on photography_private.order_photo_retention_queue(queued_at) where deleted_at is null;

create or replace function photography_private.retention_terminal_v2(p_stage smallint,p_status text)
returns boolean language sql immutable set search_path='' as $$
 select coalesce(p_stage=8,false) or lower(coalesce(p_status,'')) in ('cancelled','canceled')
$$;
create or replace function photography_private.retention_order_clock_v2() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if photography_private.retention_terminal_v2(new.stage,new.order_status) then
   if tg_op='INSERT' then
     new.photo_retention_due_at:=now()+interval '10 days';
   elsif not photography_private.retention_terminal_v2(old.stage,old.order_status) or old.photo_retention_due_at is null then
     new.photo_retention_due_at:=now()+interval '10 days';
   end if;
 else
   if tg_op='UPDATE' and old.photo_retention_expired_at is not null then
     raise exception 'Expired order cannot return to production; create a new order with new photos';
   end if;
   new.photo_retention_due_at:=null;
 end if;
 return new;
end $$;
drop trigger if exists photo_retention_clock_v2 on public.photo_v2_orders;
create trigger photo_retention_clock_v2 before insert or update of stage,order_status on public.photo_v2_orders
 for each row execute function photography_private.retention_order_clock_v2();
-- Historical deliveries with no trustworthy date get a full new 10-day grace period.
update public.photo_v2_orders set photo_retention_due_at=now()+interval '10 days'
 where photography_private.retention_terminal_v2(stage,order_status) and photo_retention_due_at is null;

create or replace function photography_private.retention_order_paths_v2(p_items jsonb)
returns table(path text) language sql immutable set search_path='' as $$
 select distinct v #>> '{}' from (
   select jsonb_path_query(p_items,'$[*].photos[*]') v
   union all select jsonb_path_query(p_items,'$[*].submissions[*].photos[*]') v
 ) x where jsonb_typeof(v)='string'
$$;
create or replace function photography_private.retention_strip_order_photos_v2(p_items jsonb)
returns jsonb language sql immutable set search_path='' as $$
 select coalesce(jsonb_agg(
   (case when jsonb_typeof(i.value->'photos')='array' then jsonb_set(i.value,'{photos}','[]'::jsonb) else i.value end)
   || case when jsonb_typeof(i.value->'submissions')='array' then jsonb_build_object('submissions',
      (select coalesce(jsonb_agg(case when jsonb_typeof(g.value->'photos')='array' then jsonb_set(g.value,'{photos}','[]'::jsonb)||jsonb_build_object('originalPhotoCount',jsonb_array_length(g.value->'photos')) else g.value end order by g.ordinality),'[]'::jsonb)
       from jsonb_array_elements(i.value->'submissions') with ordinality g(value,ordinality))) else '{}'::jsonb end
   order by i.ordinality),'[]'::jsonb)
 from jsonb_array_elements(p_items) with ordinality i(value,ordinality)
$$;
-- Serialize per-owner new references against cleanup claims. Only claimed/deleted paths are blocked;
-- shared files remain usable until the last non-expired reference is gone.
create or replace function photography_private.retention_guard_v2() returns trigger
language plpgsql security definer set search_path='' as $$
declare owner uuid; payload jsonb; p text;
begin
 if tg_table_name='photo_v2_orders' then owner:=new.customer_id;payload:=new.items;
 elsif tg_table_name='photo_saved_cart' then owner:=new.user_id;payload:=new.lines;
 else
   p:=new.photo_path;
   if p is null or split_part(p,'/',1) !~ '^[0-9a-fA-F-]{36}$' then return new;end if;
   begin owner:=split_part(p,'/',1)::uuid; exception when invalid_text_representation then return new; end;
   payload:=jsonb_build_array(p);
 end if;
 if owner is null then return new;end if;
 perform pg_advisory_xact_lock(hashtextextended(owner::text,814301));
 if exists(select 1 from photography_private.order_photo_retention_queue q
   where q.customer_id=owner and (q.claimed_at is not null or q.deleted_at is not null)
   and jsonb_path_exists(payload,'$.** ? (@ == $p)',jsonb_build_object('p',to_jsonb(q.path)))) then
   raise exception 'An expired photo must be uploaded again';
 end if;
 return new;
end $$;
revoke all on function photography_private.retention_guard_v2() from public,anon,authenticated;
drop trigger if exists photo_retention_order_guard_v2 on public.photo_v2_orders;
create trigger photo_retention_order_guard_v2 before insert or update of items on public.photo_v2_orders for each row execute function photography_private.retention_guard_v2();
drop trigger if exists photo_retention_cart_guard_v2 on public.photo_saved_cart;
create trigger photo_retention_cart_guard_v2 before insert or update of lines on public.photo_saved_cart for each row execute function photography_private.retention_guard_v2();
drop trigger if exists photo_retention_legacy_guard_v2 on public.photo_order_items;
create trigger photo_retention_legacy_guard_v2 before insert or update of photo_path on public.photo_order_items for each row execute function photography_private.retention_guard_v2();

-- Only a dedicated random Vault token can initiate the restricted worker.
do $$begin
 if not exists(select 1 from vault.secrets where name='mindful_order_photo_retention_token') then
   perform vault.create_secret(gen_random_uuid()::text||gen_random_uuid()::text,'mindful_order_photo_retention_token');
 end if;
end$$;
create or replace function photography_private.retention_auth_v2(p_token text)
returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(length(p_token)=72 and exists(select 1 from vault.decrypted_secrets where name='mindful_order_photo_retention_token' and decrypted_secret=p_token),false)
$$;
revoke all on function photography_private.retention_auth_v2(text) from public,anon,authenticated;

create or replace function public.photo_retention_claim_v2(p_token text)
returns table(path text) language plpgsql security definer set search_path='' as $$
declare o record; q record; n integer; 
begin
 if not photography_private.retention_auth_v2(p_token) then raise exception 'Unauthorized' using errcode='42501';end if;
 for o in select id,customer_id,items from public.photo_v2_orders
  where photo_retention_expired_at is null and photo_retention_due_at<=now()
    and photography_private.retention_terminal_v2(stage,order_status)
  order by photo_retention_due_at limit 20 for update skip locked loop
   perform pg_advisory_xact_lock(hashtextextended(o.customer_id::text,814301));
   -- Reject ambiguous or foreign path formats rather than risk deleting a different customer's files.
   if exists(select 1 from photography_private.retention_order_paths_v2(o.items) p
     where split_part(p.path,'/',1)<>o.customer_id::text or p.path !~ '^[0-9a-fA-F-]{36}/[^/]+$' or p.path like '%..%') then continue;end if;
   insert into photography_private.order_photo_retention_queue(path,customer_id)
    select p.path,o.customer_id from photography_private.retention_order_paths_v2(o.items) p
    on conflict on constraint order_photo_retention_queue_pkey do nothing;
   select count(*) into n from photography_private.retention_order_paths_v2(o.items);
   update public.photo_v2_orders set items=photography_private.retention_strip_order_photos_v2(o.items),
       photo_retention_count=n,photo_retention_expired_at=now()
    where id=o.id;
 end loop;
 -- Never remove a path referenced by any other order, saved cart or legacy record.
 for q in select r.path,r.customer_id from photography_private.order_photo_retention_queue r
  where r.deleted_at is null and (r.claimed_at is null or r.claimed_at<now()-interval '15 minutes')
  and not exists(select 1 from public.photo_v2_orders x where x.customer_id=r.customer_id and jsonb_path_exists(x.items,'$.** ? (@ == $p)',jsonb_build_object('p',to_jsonb(r.path))))
  and not exists(select 1 from public.photo_saved_cart c where c.user_id=r.customer_id and jsonb_path_exists(c.lines,'$.** ? (@ == $p)',jsonb_build_object('p',to_jsonb(r.path))))
  and not exists(select 1 from public.photo_order_items x where x.photo_path=r.path or jsonb_path_exists(x.snapshot,'$.** ? (@ == $p)',jsonb_build_object('p',to_jsonb(r.path))))
  and not exists(select 1 from public.photo_images x where x.bucket_name='photo-order-images' and x.storage_path=r.path)
  order by r.queued_at limit 100 for update skip locked loop
   perform pg_advisory_xact_lock(hashtextextended(q.customer_id::text,814301));
   if exists(select 1 from public.photo_v2_orders x where x.customer_id=q.customer_id
      and jsonb_path_exists(x.items,'$.** ? (@ == $p)',jsonb_build_object('p',to_jsonb(q.path))))
    or exists(select 1 from public.photo_saved_cart c where c.user_id=q.customer_id
      and jsonb_path_exists(c.lines,'$.** ? (@ == $p)',jsonb_build_object('p',to_jsonb(q.path))))
    or exists(select 1 from public.photo_order_items x where x.photo_path=q.path or jsonb_path_exists(x.snapshot,'$.** ? (@ == $p)',jsonb_build_object('p',to_jsonb(q.path))))
    or exists(select 1 from public.photo_images x where x.bucket_name='photo-order-images' and x.storage_path=q.path) then continue;end if;
   update photography_private.order_photo_retention_queue r set claimed_at=now() where r.path=q.path;
   path:=q.path;return next;
 end loop;
end $$;
revoke all on function public.photo_retention_claim_v2(text) from public,anon,authenticated;
grant execute on function public.photo_retention_claim_v2(text) to service_role;
create or replace function public.photo_retention_finish_v2(p_token text,p_path text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 if not photography_private.retention_auth_v2(p_token) then raise exception 'Unauthorized' using errcode='42501';end if;
 -- Verify actual object removal through Storage API occurred; never delete storage.objects metadata directly.
 if exists(select 1 from storage.objects where bucket_id='photo-order-images' and name=p_path) then return false;end if;
 update photography_private.order_photo_retention_queue q set deleted_at=now()
  where q.path=p_path and q.claimed_at is not null and q.deleted_at is null;
 return found;
end $$;
revoke all on function public.photo_retention_finish_v2(text,text) from public,anon,authenticated;
grant execute on function public.photo_retention_finish_v2(text,text) to service_role;

begin;
create table public.photo_v2_support (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references public.photo_profiles(id),
 order_id uuid references public.photo_v2_orders(id),name text not null,email text not null,
 subject text not null check(length(subject) between 2 and 150),message text not null check(length(message) between 5 and 3000),
 status text not null default 'Received' check(status in ('Received','In Review','Resolved')),created_at timestamptz not null default now()
);
alter table public.photo_v2_support enable row level security;
revoke all on public.photo_v2_support from anon,authenticated;
grant select on public.photo_v2_support to authenticated;
create policy photo_v2_support_read on public.photo_v2_support for select to authenticated using(
 user_id=(select auth.uid()) or exists(select 1 from public.photo_v2_staff s where s.user_id=(select auth.uid()) and s.active)
);
create or replace function photography_private.support_create_v2(p_subject text,p_message text,p_order uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare p public.photo_profiles;tid uuid;
begin
 select * into p from public.photo_profiles where id=auth.uid() and active;
 if not found then raise exception 'Active customer account required';end if;
 if p_order is not null and not exists(select 1 from public.photo_v2_orders where id=p_order and customer_id=p.id) then raise exception 'Order not found';end if;
 insert into public.photo_v2_support(user_id,order_id,name,email,subject,message)
 values(p.id,p_order,p.name,p.email,trim(p_subject),trim(p_message)) returning id into tid;
 return tid;
end $$;
revoke all on function photography_private.support_create_v2(text,text,uuid) from public;
grant execute on function photography_private.support_create_v2(text,text,uuid) to authenticated;
create or replace function public.photo_support_create_v2(p_subject text,p_message text,p_order uuid)
returns uuid language sql set search_path='' as $$select photography_private.support_create_v2(p_subject,p_message,p_order)$$;
revoke all on function public.photo_support_create_v2(text,text,uuid) from public,anon;
grant execute on function public.photo_support_create_v2(text,text,uuid) to authenticated;
create or replace function photography_private.support_update_v2(p_id uuid,p_status text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.photo_v2_staff where user_id=auth.uid() and active) then raise exception 'Staff access required';end if;
 if p_status not in ('Received','In Review','Resolved') then raise exception 'Invalid status';end if;
 update public.photo_v2_support set status=p_status where id=p_id;
 if not found then raise exception 'Ticket not found';end if;
end $$;
revoke all on function photography_private.support_update_v2(uuid,text) from public;
grant execute on function photography_private.support_update_v2(uuid,text) to authenticated;
create or replace function public.photo_support_update_v2(p_id uuid,p_status text)
returns void language sql set search_path='' as $$select photography_private.support_update_v2(p_id,p_status)$$;
revoke all on function public.photo_support_update_v2(uuid,text) from public,anon;
grant execute on function public.photo_support_update_v2(uuid,text) to authenticated;
create or replace function photography_private.staff_active_v2(p_id uuid,p_active boolean)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.photo_v2_staff where user_id=auth.uid() and role='admin' and active) then raise exception 'Admin access required';end if;
 if p_active is null then raise exception 'Invalid staff status';end if;
 update public.photo_v2_staff set active=p_active where user_id=p_id and role='manufacturer';
 if not found then raise exception 'Manufacturer not found';end if;
end $$;
revoke all on function photography_private.staff_active_v2(uuid,boolean) from public;
grant execute on function photography_private.staff_active_v2(uuid,boolean) to authenticated;
create or replace function public.photo_staff_active_v2(p_id uuid,p_active boolean)
returns void language sql set search_path='' as $$select photography_private.staff_active_v2(p_id,p_active)$$;
revoke all on function public.photo_staff_active_v2(uuid,boolean) from public,anon;
grant execute on function public.photo_staff_active_v2(uuid,boolean) to authenticated;
commit;

begin;
create table public.photo_v2_stock_history(
 id uuid primary key default gen_random_uuid(),sku text not null references public.photo_v2_inventory(sku),
 actor uuid not null references auth.users(id),change int not null,previous_quantity int not null,new_quantity int not null,
 reason text not null,created_at timestamptz not null default now()
);
alter table public.photo_v2_stock_history enable row level security;
revoke all on public.photo_v2_stock_history from anon,authenticated;
grant select on public.photo_v2_stock_history to authenticated;
create policy photo_v2_staff_stock_read on public.photo_v2_stock_history for select to authenticated using(
 exists(select 1 from public.photo_v2_staff s where s.user_id=(select auth.uid()) and s.active)
);
create policy photo_v2_staff_inventory_all on public.photo_v2_inventory for select to authenticated using(
 exists(select 1 from public.photo_v2_staff s where s.user_id=(select auth.uid()) and s.active)
);
create or replace function photography_private.stock_update_v2(p_sku text,p_delta int,p_reason text,p_active boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare old_stock int;new_stock int;mid uuid;
begin
 if not exists(select 1 from public.photo_v2_staff where user_id=auth.uid() and active) then raise exception 'Staff access required'; end if;
 if p_active is not null then
 update public.photo_v2_inventory set active=p_active where sku=p_sku or product_id=p_sku or left(sku,length(p_sku)+1)=p_sku||'-';
 if not found then raise exception 'Inventory SKU not found';end if;return null;
 end if;
 if p_delta is null or p_delta=0 or p_delta not between -10000 and 10000 or length(trim(coalesce(p_reason,''))) not between 2 and 500 then raise exception 'Invalid stock adjustment';end if;
 select stock into old_stock from public.photo_v2_inventory where sku=p_sku for update;
 if not found or old_stock+p_delta<0 then raise exception 'SKU missing or stock would become negative';end if;
 new_stock:=old_stock+p_delta;
 update public.photo_v2_inventory set stock=new_stock where sku=p_sku;
 insert into public.photo_v2_stock_history(sku,actor,change,previous_quantity,new_quantity,reason)
 values(p_sku,auth.uid(),p_delta,old_stock,new_stock,trim(p_reason)) returning id into mid;
 return mid;
end $$;
revoke all on function photography_private.stock_update_v2(text,int,text,boolean) from public;
grant execute on function photography_private.stock_update_v2(text,int,text,boolean) to authenticated;
create or replace function public.photo_stock_update_v2(p_sku text,p_delta int,p_reason text,p_active boolean)
returns uuid language sql set search_path='' as $$select photography_private.stock_update_v2(p_sku,p_delta,p_reason,p_active)$$;
revoke all on function public.photo_stock_update_v2(text,int,text,boolean) from public,anon;
grant execute on function public.photo_stock_update_v2(text,int,text,boolean) to authenticated;
commit;

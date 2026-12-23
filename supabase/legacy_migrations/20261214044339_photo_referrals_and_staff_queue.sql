create table public.photo_referral_orders (
 order_id uuid primary key references public.photo_orders on delete cascade,
 ambassador_id uuid not null references public.photo_ambassadors(user_id),
 created_at timestamptz not null default now()
);
create index on public.photo_referral_orders(ambassador_id);
alter table public.photo_referral_orders enable row level security;
revoke all on public.photo_referral_orders from public,anon,authenticated;
grant select on public.photo_referral_orders to authenticated;
create policy referral_read on public.photo_referral_orders for select to authenticated using (
 (ambassador_id=(select auth.uid()) and (select photography_private.active_customer())
  and exists(select 1 from public.photo_ambassadors a where a.user_id=ambassador_id and a.active))
 or (select photography_private.staff())
);

create function photography_private.checkout_referred(p_request uuid,p_name text,p_phone text,p_address text,p_notes text,p_items jsonb,p_ref text)
returns uuid language plpgsql security definer set search_path='' as $$
declare oid uuid; uid uuid:=auth.uid(); existing boolean;
begin
 perform 1 from public.photo_profiles where id=uid and active for update;
 if not found then raise exception 'Sign in with an active account'; end if;
 select exists(select 1 from public.photo_orders where customer_id=uid and request_id=p_request) into existing;
 oid:=photography_private.checkout(p_request,p_name,p_phone,p_address,p_notes,p_items);
 if not existing and p_ref ~ '^MP-[A-F0-9]{32}$' then
  insert into public.photo_referral_orders(order_id,ambassador_id)
  select oid,a.user_id from public.photo_ambassadors a join public.photo_profiles p on p.id=a.user_id
  where a.referral_code=p_ref and a.active and p.active and a.user_id<>uid;
 end if;
 return oid;
end $$;
revoke all on function photography_private.checkout_referred(uuid,text,text,text,text,jsonb,text) from public;
grant execute on function photography_private.checkout_referred(uuid,text,text,text,text,jsonb,text) to authenticated;
create function public.photo_checkout(p_request uuid,p_name text,p_phone text,p_address text,p_notes text,p_items jsonb,p_ref text)
returns uuid language sql set search_path='' as $$select photography_private.checkout_referred(p_request,p_name,p_phone,p_address,p_notes,p_items,p_ref)$$;
revoke all on function public.photo_checkout(uuid,text,text,text,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.photo_checkout(uuid,text,text,text,text,jsonb,text) to authenticated;

create function photography_private.review_queue()
returns table(id uuid,product_id text,author text,rating smallint,comment text) language sql stable security definer set search_path='' as $$
select r.id,r.product_id,r.author,r.rating,r.comment from public.photo_reviews r
where not r.published and (select photography_private.staff()) order by r.created_at;
$$;
revoke all on function photography_private.review_queue() from public;
grant execute on function photography_private.review_queue() to authenticated;
create function public.photo_review_queue()
returns table(id uuid,product_id text,author text,rating smallint,comment text) language sql stable set search_path='' as $$
select * from photography_private.review_queue();
$$;
revoke all on function public.photo_review_queue() from public,anon,authenticated;
grant execute on function public.photo_review_queue() to authenticated;

alter table public.photo_profiles add constraint photo_profile_text_bounds
check(length(name)<=150 and length(phone)<=35 and length(city)<=100);

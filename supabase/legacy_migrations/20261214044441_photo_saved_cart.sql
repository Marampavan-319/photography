create table public.photo_saved_cart (
 user_id uuid primary key references public.photo_profiles on delete cascade,
 lines jsonb not null default '[]' check (
 jsonb_typeof(lines)='array' and jsonb_array_length(lines)<=20 and octet_length(lines::text)<=110000
 )
);
alter table public.photo_saved_cart enable row level security;
revoke all on public.photo_saved_cart from public,anon,authenticated;
grant select,insert,update on public.photo_saved_cart to authenticated;
create policy saved_cart_own on public.photo_saved_cart for all to authenticated using (
 user_id=(select auth.uid()) and (select photography_private.active_customer())
) with check(user_id=(select auth.uid()) and (select photography_private.active_customer()));

create schema if not exists photography_private;
revoke all on schema photography_private from public;
grant usage on schema photography_private to authenticated;

create table public.photo_profiles (
 id uuid primary key references auth.users on delete cascade,
 email text not null, name text not null default '', phone text not null default '',
 city text not null default '', active boolean not null default true,
 created_at timestamptz not null default now()
);
create table public.photo_staff (
 user_id uuid primary key references auth.users on delete cascade, active boolean not null default true
);
create table public.photo_catalogue (
 id text primary key, details jsonb not null, price integer not null check (price >= 0),
 stock integer not null default 0 check (stock >= 0), published boolean not null default true, paused boolean not null default false
);
create table public.photo_customer_state (
 user_id uuid primary key references public.photo_profiles on delete cascade,
 wishlist text[] not null default '{}', addresses jsonb not null default '[]'
 check (jsonb_typeof(addresses)='array' and jsonb_array_length(addresses)<=30)
);
create table public.photo_orders (
 id uuid primary key default gen_random_uuid(),
 customer_id uuid not null references public.photo_profiles,
 request_id uuid not null, created_at timestamptz not null default now(),
 customer_name text not null, customer_email text not null, customer_phone text not null,
 delivery_address text not null, delivery_notes text not null default '',
 stage smallint not null default 0 check (stage between 0 and 7),
 subtotal integer not null default 0, gst integer not null default 0,
 payment_method text not null default 'Demo (no payment collected)',
 unique(customer_id, request_id)
);
create index on public.photo_orders (customer_id, created_at desc);
create table public.photo_order_items (
 id uuid primary key default gen_random_uuid(), order_id uuid not null references public.photo_orders on delete cascade,
 product_id text not null references public.photo_catalogue, snapshot jsonb not null,
 qty integer not null check(qty between 1 and 99), price integer not null check(price>=0),
 options jsonb not null, photo_path text not null unique
);
create index on public.photo_order_items(order_id);
create table public.photo_order_history (
 id bigint generated always as identity primary key, order_id uuid not null references public.photo_orders on delete cascade,
 stage smallint not null check(stage between 0 and 7), changed_at timestamptz not null default now()
);
create index on public.photo_order_history(order_id);
create table public.photo_applications (
 id uuid primary key default gen_random_uuid(), customer_id uuid not null references public.photo_profiles,
 full_name text not null check(length(full_name) between 2 and 150), phone text not null check(length(phone) between 7 and 35),
 social text not null check(length(social)<=500), reason text not null check(length(reason) between 3 and 2000),
 experience text not null default '' check(length(experience)<=1500),
 status text not null default 'Pending' check(status in ('Pending','Approved','Rejected')),
 created_at timestamptz not null default now(), reviewed_at timestamptz, review_notes text
);
create unique index photo_one_open_application on public.photo_applications(customer_id) where status in ('Pending','Approved');
create table public.photo_ambassadors (
 user_id uuid primary key references public.photo_profiles, application_id uuid not null unique references public.photo_applications,
 referral_code text not null unique, active boolean not null default true, created_at timestamptz not null default now()
);
create table public.photo_support (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.photo_profiles,
 subject text not null check(length(subject) between 2 and 150),
 message text not null check(length(message) between 5 and 3000),
 status text not null default 'Received' check(status in ('Received','In Review')), created_at timestamptz not null default now()
);
create index on public.photo_support(user_id);
create table public.photo_reviews (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.photo_profiles,
 product_id text not null references public.photo_catalogue, author text not null,
 rating smallint not null check(rating between 1 and 5), comment text not null check(length(comment) between 3 and 2000),
 published boolean not null default false, created_at timestamptz not null default now(), unique(user_id,product_id)
);
create table public.photo_stock_history (
 id uuid primary key default gen_random_uuid(), product_id text not null references public.photo_catalogue,
 delta integer not null, stock_after integer not null, reason text not null, created_at timestamptz not null default now()
);

do $$ declare t text; begin
 foreach t in array array['photo_profiles','photo_staff','photo_catalogue','photo_customer_state','photo_orders','photo_order_items','photo_order_history','photo_applications','photo_ambassadors','photo_support','photo_reviews','photo_stock_history']
 loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public, anon, authenticated',t);
 end loop;
end $$;
grant select on public.photo_catalogue to anon,authenticated;
-- The approved public review fields exclude the reviewer's account ID.
grant select(id,product_id,author,rating,comment,created_at) on public.photo_reviews to anon,authenticated;
grant select on public.photo_profiles,public.photo_staff,public.photo_customer_state,public.photo_orders,public.photo_order_items,public.photo_order_history,public.photo_applications,public.photo_ambassadors,public.photo_support,public.photo_stock_history to authenticated;
grant update(name,phone,city) on public.photo_profiles to authenticated;
grant insert,update on public.photo_customer_state to authenticated;
grant insert(customer_id, full_name, phone, social, reason, experience) on public.photo_applications to authenticated;
grant insert(user_id,subject,message) on public.photo_support to authenticated;

create function photography_private.staff() returns boolean language sql stable
set search_path='' as $$select exists(select 1 from public.photo_staff where user_id=(select auth.uid()) and active)$$;
create function photography_private.active_customer() returns boolean language sql stable
set search_path='' as $$select exists(select 1 from public.photo_profiles where id=(select auth.uid()) and active)$$;
revoke all on function photography_private.staff(), photography_private.active_customer() from public;
grant execute on function photography_private.staff(), photography_private.active_customer() to authenticated;

create policy own_staff on public.photo_staff for select to authenticated using(user_id=(select auth.uid()));
create policy profiles_read on public.photo_profiles for select to authenticated using(id=(select auth.uid()) or (select photography_private.staff()));
create policy profile_edit on public.photo_profiles for update to authenticated using(id=(select auth.uid()) and active) with check(id=(select auth.uid()) and active);
create policy catalogue_read on public.photo_catalogue for select to anon,authenticated using(published);
create policy customer_state_own on public.photo_customer_state for all to authenticated using(user_id=(select auth.uid()) and (select photography_private.active_customer())) with check(user_id=(select auth.uid()) and (select photography_private.active_customer()));
create policy orders_read on public.photo_orders for select to authenticated using((customer_id=(select auth.uid()) and (select photography_private.active_customer())) or (select photography_private.staff()));
create policy items_read on public.photo_order_items for select to authenticated using(exists(select 1 from public.photo_orders where id=order_id));
create policy order_history_read on public.photo_order_history for select to authenticated using(exists(select 1 from public.photo_orders where id=order_id));
create policy applications_read on public.photo_applications for select to authenticated using((customer_id=(select auth.uid()) and (select photography_private.active_customer())) or (select photography_private.staff()));
create policy applications_create on public.photo_applications for insert to authenticated with check(customer_id=(select auth.uid()) and (select photography_private.active_customer()));
create policy ambassadors_read on public.photo_ambassadors for select to authenticated using((user_id=(select auth.uid()) and (select photography_private.active_customer())) or (select photography_private.staff()));
create policy support_read on public.photo_support for select to authenticated using((user_id=(select auth.uid()) and (select photography_private.active_customer())) or (select photography_private.staff()));
create policy support_create on public.photo_support for insert to authenticated with check(user_id=(select auth.uid()) and (select photography_private.active_customer()));
create policy reviews_read on public.photo_reviews for select to anon,authenticated using(published);
create policy stock_history_read on public.photo_stock_history for select to authenticated using((select photography_private.staff()));

create function photography_private.create_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.photo_profiles(id,email,name,phone) values(new.id,new.email,left(coalesce(new.raw_user_meta_data->>'name',''),150),left(coalesce(new.raw_user_meta_data->>'phone',''),35));
 return new;
end $$;
revoke all on function photography_private.create_profile() from public;
create trigger photo_profile_after_signup after insert on auth.users for each row when (new.email is not null) execute function photography_private.create_profile();
insert into public.photo_profiles(id,email,name) select id,email,left(coalesce(raw_user_meta_data->>'name',''),150) from auth.users where email is not null on conflict do nothing;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('photo-order-images','photo-order-images',false,5242880,array['image/jpeg','image/png','image/webp']);
create policy photo_upload_own on storage.objects for insert to authenticated with check(
 bucket_id='photo-order-images' and (storage.foldername(name))[1]=(select auth.uid())::text and (select photography_private.active_customer()));
create policy photo_download_scoped on storage.objects for select to authenticated using(
 bucket_id='photo-order-images' and (
 ((storage.foldername(name))[1]=(select auth.uid())::text and (select photography_private.active_customer()))
 or ((select photography_private.staff()) and exists(select 1 from public.photo_order_items i where i.photo_path=name))));
create policy photo_unattached_remove on storage.objects for delete to authenticated using(
 bucket_id='photo-order-images' and (storage.foldername(name))[1]=(select auth.uid())::text
 and (select photography_private.active_customer()) and not exists(select 1 from public.photo_order_items i where i.photo_path=name));

create function photography_private.checkout(p_request uuid,p_name text,p_phone text,p_address text,p_notes text,p_items jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid(); oid uuid; account public.photo_profiles; line jsonb; product public.photo_catalogue; units integer; sub integer:=0; path text;
begin
 select * into account from public.photo_profiles where id=uid and active for update;
 if not found then raise exception 'Sign in with an active account'; end if;
 select id into oid from public.photo_orders where customer_id=uid and request_id=p_request;
 if found then return oid; end if;
 if p_request is null or not coalesce(length(trim(p_name)) between 2 and 150,false) or not coalesce(length(trim(p_phone)) between 7 and 35,false)
 or not coalesce(length(trim(p_address)) between 8 and 750,false) or length(coalesce(p_notes,''))>1500
 or p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items) not between 1 and 20 then raise exception 'Check your checkout details'; end if;
 insert into public.photo_orders(customer_id,request_id,customer_name,customer_email,customer_phone,delivery_address,delivery_notes)
 values(uid,p_request,trim(p_name),account.email,trim(p_phone),trim(p_address),coalesce(p_notes,'')) returning id into oid;
 for line in select value from jsonb_array_elements(p_items) order by value->>'product_id' loop
  units:=(line->>'qty')::integer; path:=line->>'photo_path';
  if units is null or units not between 1 and 99 or path is null or split_part(path,'/',1)<>uid::text or length(path)>200
    or not exists(select 1 from storage.objects where bucket_id='photo-order-images' and name=path)
    or not coalesce(jsonb_typeof(line->'options')='object' and length((line->'options')::text)<=2000,false)
  then raise exception 'Invalid quantity, photo, or options'; end if;
  update public.photo_catalogue set stock=stock-units where id=line->>'product_id' and published and not paused and stock>=units returning * into product;
  if not found then raise exception 'One of your items has insufficient stock'; end if;
  insert into public.photo_order_items(order_id,product_id,snapshot,qty,price,options,photo_path)
    values(oid,product.id,product.details,units,product.price,line->'options',path);
  sub:=sub+units*product.price;
 end loop;
 update public.photo_orders set subtotal=sub,gst=round(sub*0.12) where id=oid;
 insert into public.photo_order_history(order_id,stage) values(oid,0);
 return oid;
end $$;
revoke all on function photography_private.checkout(uuid,text,text,text,text,jsonb) from public;
grant execute on function photography_private.checkout(uuid,text,text,text,text,jsonb) to authenticated;
create function public.photo_checkout(p_request uuid,p_name text,p_phone text,p_address text,p_notes text,p_items jsonb)
returns uuid language sql set search_path='' as $$select photography_private.checkout(p_request,p_name,p_phone,p_address,p_notes,p_items)$$;
revoke all on function public.photo_checkout(uuid,text,text,text,text,jsonb) from public,anon,authenticated;
grant execute on function public.photo_checkout(uuid,text,text,text,text,jsonb) to authenticated;

create function photography_private.operation(action text, target text, payload jsonb) returns void
language plpgsql security definer set search_path='' as $$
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
   and not exists(select 1 from public.photo_staff where user_id=target::uuid);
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
end $$;
revoke all on function photography_private.operation(text,text,jsonb) from public;
grant execute on function photography_private.operation(text,text,jsonb) to authenticated;
create function public.photo_staff_operation(action text,target text,payload jsonb) returns void language sql set search_path=''
as $$select photography_private.operation(action,target,payload)$$;
revoke all on function public.photo_staff_operation(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.photo_staff_operation(text,text,jsonb) to authenticated;

create function photography_private.review(p_product text,p_rating smallint,p_comment text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if auth.uid() is null or not photography_private.active_customer() or not exists(
 select 1 from public.photo_orders o join public.photo_order_items i on i.order_id=o.id
 where o.customer_id=auth.uid() and o.stage=7 and i.product_id=p_product)
 then raise exception 'A delivered order is required'; end if;
 insert into public.photo_reviews(user_id,product_id,author,rating,comment)
  select id,p_product,coalesce(nullif(trim(split_part(name,' ',1)),''),'Customer'),p_rating,trim(p_comment)
  from public.photo_profiles where id=auth.uid();
end $$;
revoke all on function photography_private.review(text,smallint,text) from public;
grant execute on function photography_private.review(text,smallint,text) to authenticated;
create function public.photo_submit_review(p_product text,p_rating smallint,p_comment text) returns void
language sql set search_path='' as $$select photography_private.review(p_product,p_rating,p_comment)$$;
revoke all on function public.photo_submit_review(text,smallint,text) from public,anon,authenticated;
grant execute on function public.photo_submit_review(text,smallint,text) to authenticated;

-- Initial demo catalogue / stock from the uploaded project.
insert into public.photo_catalogue(id, details, price, stock) values
('mp-wa-01','{"id":"mp-wa-01","name":"Royal Ivory Silk Wedding Album","category":"Wedding Albums","price":4899,"img":"/images/cat_wedding_albums.jpg","gallery":["/images/cat_wedding_albums.jpg","/images/cat_photo_albums.jpg","/images/cat_photo_prints.jpg"],"description":"40 archival layflat spreads bound in raw mulberry silk with a hand-embossed champagne gold spine.","availability":"In Stock","rating":5,"reviewCount":42,"bestseller":true,"featured":true,"dimensionsLabel":"Album Dimensions","materialLabel":"Cover Material","optionGroups":[{"label":"Album Dimensions","choices":["10 × 10 in (40 Spreads)","12 × 12 in (50 Spreads)","14 × 11 in Landscape"]},{"label":"Cover Material","choices":["Ivory Mulberry Silk","Deep Burgundy Velvet","Blush Linen"]}],"allowMonogram":true,"monogramLabel":"Custom Foil Monogram (Optional)","monogramPlaceholder":"e.g., Meera & Karthik · 14 Dec 2026"}'::jsonb,4899,14),
('mp-pf-01','{"id":"mp-pf-01","name":"Heritage Brass & Walnut Frame","category":"Photo Frames","price":1499,"img":"/images/cat_photo_frames.jpg","gallery":["/images/cat_photo_frames.jpg","/images/cat_photo_prints.jpg","/images/cat_wedding_albums.jpg"],"description":"Solid Indian walnut frame inlaid with brushed champagne brass trim and anti-glare museum glass.","availability":"In Stock","rating":4.9,"reviewCount":31,"featured":true,"dimensionsLabel":"Frame Size","materialLabel":"Matting Style","optionGroups":[{"label":"Frame Size","choices":["8 × 10 in","11 × 14 in","16 × 20 in"]},{"label":"Matting Style","choices":["Archival Ivory Mat","Full-Bleed Borderless","Deep Burgundy Velvet Mat"]}],"allowMonogram":true,"monogramLabel":"Backplate Brass Engraving (Optional)","monogramPlaceholder":"e.g., Family Portrait · Bengaluru"}'::jsonb,1499,32),
('mp-pp-01','{"id":"mp-pp-01","name":"Archival Cotton Matte Print Set","category":"Photo Prints","price":799,"img":"/images/cat_photo_prints.jpg","gallery":["/images/cat_photo_prints.jpg","/images/cat_photo_frames.jpg","/images/cat_photo_albums.jpg"],"description":"Set of 24 museum-grade 310gsm cotton rag archival prints tied in a blush silk ribbon.","availability":"In Stock","rating":4.9,"reviewCount":54,"featured":true,"dimensionsLabel":"Print Size","materialLabel":"Border Finish","optionGroups":[{"label":"Print Size","choices":["4 × 6 in (24 Prints)","5 × 7 in (24 Prints)","6 × 8 in (24 Prints)"]},{"label":"Border Finish","choices":["Soft Deckled Edge","Classic 5mm Ivory Border","Borderless Full Bleed"]}],"allowMonogram":true,"monogramLabel":"Keepsake Ribbon Tag Note (Optional)","monogramPlaceholder":"e.g., Summer in Coorg"}'::jsonb,799,60),
('mp-pa-01','{"id":"mp-pa-01","name":"Heirloom Linen Layflat Album","category":"Photo Albums","price":2899,"img":"/images/cat_photo_albums.jpg","gallery":["/images/cat_photo_albums.jpg","/images/cat_wedding_albums.jpg","/images/cat_photo_prints.jpg"],"description":"Seamless 180-degree layflat binding with thick archival pages for family milestones.","availability":"In Stock","rating":4.9,"reviewCount":28,"dimensionsLabel":"Album Format","materialLabel":"Linen Shade","optionGroups":[{"label":"Album Format","choices":["10 × 10 in (30 Spreads)","12 × 12 in (40 Spreads)"]},{"label":"Linen Shade","choices":["Natural Oat Linen","Blush Rose Linen","Deep Plum Linen"]}],"allowMonogram":true,"monogramLabel":"Cover Debossing Text (Optional)","monogramPlaceholder":"e.g., Our Beloved · 2026"}'::jsonb,2899,24),
('mp-pc-01','{"id":"mp-pc-01","name":"Brass Easel Desk Photo Calendar","category":"Photo Calendars","price":1199,"img":"/images/cat_photo_calendars.jpg","gallery":["/images/cat_photo_calendars.jpg","/images/cat_photo_prints.jpg","/images/cat_photo_frames.jpg"],"description":"Twelve monthly 300gsm textured cotton cards paired with a weighted brushed brass desk easel.","availability":"In Stock","rating":4.8,"reviewCount":19,"dimensionsLabel":"Card Format","materialLabel":"Start Month","optionGroups":[{"label":"Card Format","choices":["5 × 7 in Portrait","6 × 8 in Portrait"]},{"label":"Start Month","choices":["January 2027","April 2027","Custom 12-Month Run"]}],"allowMonogram":true,"monogramLabel":"Header Title (Optional)","monogramPlaceholder":"e.g., Moments of Stillness"}'::jsonb,1199,18),
('mp-pf-02','{"id":"mp-pf-02","name":"Gallery Trio Brass Frame Set","category":"Photo Frames","price":3499,"img":"/images/cat_photo_frames.jpg","gallery":["/images/cat_photo_frames.jpg","/images/cat_photo_prints.jpg","/images/cat_photo_albums.jpg"],"description":"Curated set of three matching slimline champagne brass wall frames with archival ivory mats.","availability":"Limited Stock","rating":4.9,"reviewCount":17,"dimensionsLabel":"Set Dimensions","materialLabel":"Frame Finish","optionGroups":[{"label":"Set Dimensions","choices":["Three 8 × 10 in Frames","Three 11 × 14 in Frames"]},{"label":"Frame Finish","choices":["Brushed Champagne Brass","Walnut & Brass Trim"]}],"allowMonogram":false}'::jsonb,3499,12),
('mp-wa-02','{"id":"mp-wa-02","name":"Velvet Burgundy Bridal Keepsake","category":"Wedding Albums","price":5499,"img":"/images/cat_wedding_albums.jpg","gallery":["/images/cat_wedding_albums.jpg","/images/cat_photo_albums.jpg","/images/cat_photo_prints.jpg"],"description":"Plush deep burgundy Italian velvet cover with custom gold-foil couple monogram and 50 spreads.","availability":"Made to Order","rating":5,"reviewCount":24,"dimensionsLabel":"Album Dimensions","materialLabel":"Presentation Box","optionGroups":[{"label":"Album Dimensions","choices":["12 × 12 in (50 Spreads)","14 × 11 in Landscape (50 Spreads)"]},{"label":"Presentation Box","choices":["Burgundy Velvet Clamshell Box","Raw Mulberry Silk Slipcase"]}],"allowMonogram":true,"monogramLabel":"Couple Gold-Foil Monogram","monogramPlaceholder":"e.g., A & R · December 2026"}'::jsonb,5499,8),
('mp-pa-02','{"id":"mp-pa-02","name":"Blush Linen Studio Memory Book","category":"Photo Albums","price":2199,"img":"/images/cat_photo_albums.jpg","gallery":["/images/cat_photo_albums.jpg","/images/cat_wedding_albums.jpg","/images/cat_photo_prints.jpg"],"description":"Compact hardbound linen album with glassine interleaving sheets and acid-free cream pages.","availability":"In Stock","rating":4.8,"reviewCount":22,"dimensionsLabel":"Album Size","materialLabel":"Page Style","optionGroups":[{"label":"Album Size","choices":["8 × 8 in (25 Spreads)","10 × 10 in (30 Spreads)"]},{"label":"Page Style","choices":["Cream Cotton with Glassine","Warm Ivory Heavyweight Matte"]}],"allowMonogram":true,"monogramLabel":"Spine Title (Optional)","monogramPlaceholder":"e.g., First Year Memories"}'::jsonb,2199,20),
('mp-pp-02','{"id":"mp-pp-02","name":"Panoramic Archival Fine Art Print","category":"Photo Prints","price":1299,"img":"/images/cat_photo_prints.jpg","gallery":["/images/cat_photo_prints.jpg","/images/cat_photo_frames.jpg","/images/cat_photo_calendars.jpg"],"description":"Museum-quality 12-colour pigment ink panoramic print on Hahnemuhle Photo Rag.","availability":"In Stock","rating":4.9,"reviewCount":15,"dimensionsLabel":"Panoramic Size","materialLabel":"Paper Stock","optionGroups":[{"label":"Panoramic Size","choices":["12 × 24 in","16 × 32 in","20 × 40 in"]},{"label":"Paper Stock","choices":["Hahnemuhle Photo Rag 308gsm","Museum Cotton Etching 310gsm"]}],"allowMonogram":false}'::jsonb,1299,40),
('mp-pc-02','{"id":"mp-pc-02","name":"Wall-Mounted Linen Photo Calendar","category":"Photo Calendars","price":1399,"img":"/images/cat_photo_calendars.jpg","gallery":["/images/cat_photo_calendars.jpg","/images/cat_photo_prints.jpg","/images/cat_photo_albums.jpg"],"description":"Large-format monthly tear-off wall calendar bound with a brass hanging bar and cotton paper.","availability":"In Stock","rating":4.8,"reviewCount":13,"dimensionsLabel":"Wall Size","materialLabel":"Binding Bar","optionGroups":[{"label":"Wall Size","choices":["11 × 17 in","13 × 19 in"]},{"label":"Binding Bar","choices":["Brushed Champagne Brass","Hand-Rubbed Walnut"]}],"allowMonogram":true,"monogramLabel":"Year / Family Name (Optional)","monogramPlaceholder":"e.g., The Nair Family · 2027"}'::jsonb,1399,15);

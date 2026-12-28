-- Shared public catalogue media only; private account/order media remains separate.
create table public.photo_catalogue_entities (
 id text primary key,
 kind text not null check (kind in ('product','combo_option','combo_collection','category','site')),
 name text not null,
 created_at timestamptz not null default now()
);
insert into public.photo_catalogue_entities(id,kind,name)
select product_id,case when bool_and(sku like 'combo-%') then 'combo_option' else 'product' end,coalesce(min(details->>'name'),product_id)
from public.photo_v2_inventory group by product_id;
insert into public.photo_catalogue_entities(id,kind,name) values
('category:albums','category','Albums'),('category:frames','category','Frames'),('category:calendars','category','Calendars'),('category:polaroids','category','Polaroids'),('category:mini-albums','category','Mini Albums'),('category:journal-books','category','Journal Books'),
('collection:family-collection','combo_collection','Family Collection'),('collection:dads-little-princess','combo_collection','Dad''s Little Princess'),('collection:moms-little-prince','combo_collection','Mom''s Little Prince'),('collection:memory-starter','combo_collection','Memory Starter'),('collection:friends-forever','combo_collection','Friends Forever'),('collection:teachers-memories','combo_collection','Teacher''s Memories'),('collection:timeless-memories','combo_collection','Timeless Memories'),('collection:department-chronicles','combo_collection','Department Chronicles'),('collection:signature-collection','combo_collection','Signature Collection'),('collection:my-gang','combo_collection','My Gang'),
('site:hero','site','Hero'),('site:logos','site','Logos'),('site:banners','site','Banners');
-- SKU is already unique; this composite key ensures a variant image belongs to its actual parent.
alter table public.photo_v2_inventory add constraint photo_v2_inventory_sku_product_key unique(sku,product_id);
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
('catalogue-images','catalogue-images',true,10485760,array['image/jpeg','image/png','image/webp','image/avif']),
('website-media','website-media',true,10485760,array['image/jpeg','image/png','image/webp','image/avif']);
create table public.photo_images (
 id uuid primary key default gen_random_uuid(),
 entity_id text not null references public.photo_catalogue_entities(id) on delete restrict,
 variant_sku text,
 bucket_name text not null references storage.buckets(id) on delete restrict check(bucket_name in ('catalogue-images','website-media')),
 storage_path text not null check(length(storage_path) between 1 and 1024 and storage_path !~ '(^/|(^|/)\.\.(/|$)|[?#])'),
 image_type text not null default 'gallery' check(image_type in ('thumbnail','gallery','banner','logo','hero')),
 alt_text text not null default '',
 is_primary boolean not null default false,
 display_order integer not null default 0 check(display_order >= 0),
 is_active boolean not null default true,
 uploaded_by uuid references auth.users(id) on delete set null,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 constraint photo_images_variant_owner_fk foreign key(variant_sku,entity_id) references public.photo_v2_inventory(sku,product_id) on delete restrict,
 constraint photo_images_unique_attachment unique nulls not distinct(entity_id,variant_sku,bucket_name,storage_path)
);
create unique index photo_images_one_active_primary on public.photo_images(entity_id,coalesce(variant_sku,'')) where is_primary and is_active;
create index photo_images_entity_order_idx on public.photo_images(entity_id,variant_sku,display_order,id);
create index photo_images_bucket_idx on public.photo_images(bucket_name);
create index photo_images_uploader_idx on public.photo_images(uploaded_by);
create function photography_private.touch_photo_image() returns trigger language plpgsql set search_path='' as $$begin new.updated_at=now();return new;end;$$;
revoke all on function photography_private.touch_photo_image() from public,anon,authenticated;
create trigger photo_images_touch before update on public.photo_images for each row execute function photography_private.touch_photo_image();
alter table public.photo_catalogue_entities enable row level security;
alter table public.photo_images enable row level security;
revoke all on public.photo_catalogue_entities,public.photo_images from public,anon,authenticated;
grant select on public.photo_catalogue_entities to anon,authenticated;
grant select(id,entity_id,variant_sku,bucket_name,storage_path,image_type,alt_text,is_primary,display_order,is_active,created_at,updated_at) on public.photo_images to anon,authenticated;
grant all on public.photo_catalogue_entities,public.photo_images to service_role;
create policy photo_catalogue_entities_read on public.photo_catalogue_entities for select to anon,authenticated using(true);
create policy photo_images_public_read on public.photo_images for select to anon,authenticated using(is_active);
-- No client write policies yet: uploads and metadata writes are privileged only until management is designed.

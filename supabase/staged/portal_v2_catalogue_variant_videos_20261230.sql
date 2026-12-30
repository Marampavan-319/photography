-- Variant-scoped catalogue media: existing image rows and paths are preserved.
-- Create the public catalogue-videos bucket through the Storage API before this migration.
BEGIN;
ALTER TABLE public.photo_images DROP CONSTRAINT IF EXISTS photo_images_bucket_name_check;
ALTER TABLE public.photo_images ADD CONSTRAINT photo_images_bucket_name_check
  CHECK (bucket_name IN ('catalogue-images', 'website-media', 'catalogue-videos'));
ALTER TABLE public.photo_images DROP CONSTRAINT IF EXISTS photo_images_image_type_check;
ALTER TABLE public.photo_images ADD CONSTRAINT photo_images_image_type_check
  CHECK (image_type IN ('thumbnail', 'gallery', 'banner', 'logo', 'hero', 'video'));
ALTER TABLE public.photo_images DROP CONSTRAINT IF EXISTS photo_images_video_scope_check;
ALTER TABLE public.photo_images ADD CONSTRAINT photo_images_video_scope_check
  CHECK ((image_type = 'video' AND bucket_name = 'catalogue-videos' AND variant_sku IS NOT NULL AND NOT is_primary)
      OR (image_type <> 'video' AND bucket_name <> 'catalogue-videos'));
INSERT INTO public.photo_images (entity_id, variant_sku, bucket_name, storage_path, image_type, alt_text, is_primary, display_order, is_active)
VALUES
('mp-albums-01', 'product-mp-albums-01-Photo%20Capacity=100%20Photos&Size=A3', 'catalogue-videos', 'variant-demo/mp-albums-01.mp4', 'video', 'A3 demo preview', false, 100, true),
('mp-albums-01', 'product-mp-albums-01-Photo%20Capacity=150%20Photos&Size=A3', 'catalogue-videos', 'variant-demo/mp-albums-01.mp4', 'video', 'A3 demo preview', false, 100, true),
('mp-albums-01', 'product-mp-albums-01-Photo%20Capacity=200%20Photos&Size=A3', 'catalogue-videos', 'variant-demo/mp-albums-01.mp4', 'video', 'A3 demo preview', false, 100, true),
('mp-albums-01', 'product-mp-albums-01-Photo%20Capacity=80%20Photos&Size=A3', 'catalogue-videos', 'variant-demo/mp-albums-01.mp4', 'video', 'A3 demo preview', false, 100, true),
('mp-calendars-01', 'product-mp-calendars-01-Size=3%20Pages', 'catalogue-videos', 'variant-demo/mp-calendars-01.mp4', 'video', '3 Pages demo preview', false, 100, true),
('mp-frames-01', 'product-mp-frames-01-Size=12%20%C3%97%208', 'catalogue-videos', 'variant-demo/mp-frames-01.mp4', 'video', '12 × 8 demo preview', false, 100, true),
('mp-journal-01', 'product-mp-journal-01-Size=Normal', 'catalogue-videos', 'variant-demo/mp-journal-01.mp4', 'video', 'Normal demo preview', false, 100, true),
('mp-mini-01', 'product-mp-mini-01-Size=Budget%20Combo', 'catalogue-videos', 'variant-demo/mp-mini-01.mp4', 'video', 'Budget Combo demo preview', false, 100, true),
('mp-mini-02', 'product-mp-mini-02-Size=Premium%20Combo', 'catalogue-videos', 'variant-demo/mp-mini-02.mp4', 'video', 'Premium Combo demo preview', false, 100, true),
('mp-polaroids-01', 'product-mp-polaroids-01-Size=10%20Photos%20Package', 'catalogue-videos', 'variant-demo/mp-polaroids-01.mp4', 'video', '10 Photos Package demo preview', false, 100, true)
ON CONFLICT (entity_id, variant_sku, bucket_name, storage_path) DO NOTHING;
COMMIT;

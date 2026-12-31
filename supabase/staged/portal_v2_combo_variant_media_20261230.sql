-- Exact-SKU combo galleries. Preserve the existing catalogue covers and upgraded edition media.
BEGIN;
INSERT INTO public.photo_images (entity_id, variant_sku, bucket_name, storage_path, image_type, alt_text, is_primary, display_order, is_active)
SELECT p.entity_id,i.sku,p.bucket_name,p.storage_path,p.image_type,p.alt_text,true,p.display_order,true
FROM public.photo_v2_inventory i JOIN public.photo_images p ON p.entity_id=i.product_id
WHERE i.sku LIKE 'combo-%' AND p.variant_sku IS NULL AND p.is_primary AND p.is_active AND p.image_type IN ('thumbnail','gallery')
AND NOT EXISTS (SELECT 1 FROM public.photo_images m WHERE m.variant_sku=i.sku AND m.entity_id=p.entity_id AND m.is_primary AND m.is_active)
ON CONFLICT (entity_id,variant_sku,bucket_name,storage_path) DO NOTHING;
INSERT INTO public.photo_images (entity_id,variant_sku,bucket_name,storage_path,image_type,alt_text,is_primary,display_order,is_active) VALUES
('dads-budget','combo-dads-little-princess-dads-budget','catalogue-videos','combo-demo/dads-budget.mp4','video','dads-budget demo preview',false,100,true),
('dept-c1','combo-department-chronicles-dept-c1','catalogue-videos','combo-demo/dept-c1.mp4','video','dept-c1 demo preview',false,100,true),
('family-budget','combo-family-collection-family-budget','catalogue-videos','combo-demo/family-budget.mp4','video','family-budget demo preview',false,100,true),
('friends-c1','combo-friends-forever-friends-c1','catalogue-videos','combo-demo/friends-c1.mp4','video','friends-c1 demo preview',false,100,true),
('gang-c1','combo-my-gang-gang-c1','catalogue-videos','combo-demo/gang-c1.mp4','video','gang-c1 demo preview',false,100,true),
('moms-budget','combo-moms-little-prince-moms-budget','catalogue-videos','combo-demo/moms-budget.mp4','video','moms-budget demo preview',false,100,true),
('sig-c1','combo-signature-collection-sig-c1','catalogue-videos','combo-demo/sig-c1.mp4','video','sig-c1 demo preview',false,100,true),
('starter-c1','combo-memory-starter-starter-c1','catalogue-videos','combo-demo/starter-c1.mp4','video','starter-c1 demo preview',false,100,true),
('teacher-c1','combo-teachers-memories-teacher-c1','catalogue-videos','combo-demo/teacher-c1.mp4','video','teacher-c1 demo preview',false,100,true),
('timeless-c1','combo-timeless-memories-timeless-c1','catalogue-videos','combo-demo/timeless-c1.mp4','video','timeless-c1 demo preview',false,100,true)
ON CONFLICT (entity_id,variant_sku,bucket_name,storage_path) DO NOTHING;
COMMIT;

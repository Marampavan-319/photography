-- Applied to shared Supabase database: 20261223053835.
-- Existing SELECT and own-profile/application RLS policies remain in force.
GRANT UPDATE (avatar_path, address) ON public.photo_profiles TO authenticated;
GRANT UPDATE (social_links, bio, college, pincode) ON public.photo_ambassadors TO authenticated;
GRANT INSERT (college, pincode) ON public.photo_applications TO authenticated;

CREATE POLICY ambassadors_edit_own_active ON public.photo_ambassadors FOR UPDATE TO authenticated
USING (user_id = (SELECT auth.uid()) AND active AND (SELECT photography_private.active_customer()))
WITH CHECK (user_id = (SELECT auth.uid()) AND active AND (SELECT photography_private.active_customer()));

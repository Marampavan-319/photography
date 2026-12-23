-- Applied to shared Supabase database: 20261223054048.
INSERT INTO storage.buckets (id,name,public,file_size_limit,allowed_mime_types) VALUES ('profile-avatars','profile-avatars',false,5242880,ARRAY['image/jpeg','image/png','image/webp']);
CREATE POLICY avatar_read_own ON storage.objects FOR SELECT TO authenticated USING (bucket_id='profile-avatars' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text AND (SELECT photography_private.active_customer()));
CREATE POLICY avatar_insert_own ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id='profile-avatars' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text AND (SELECT photography_private.active_customer()));
CREATE POLICY avatar_delete_own ON storage.objects FOR DELETE TO authenticated USING (bucket_id='profile-avatars' AND (storage.foldername(name))[1]=(SELECT auth.uid())::text AND (SELECT photography_private.active_customer()));
ALTER TABLE public.photo_profiles ADD CONSTRAINT photo_profiles_avatar_own_path CHECK (avatar_path IS NULL OR avatar_path ~ ('^'||id::text||'/[a-f0-9-]{36}$')) NOT VALID;
ALTER TABLE public.photo_profiles VALIDATE CONSTRAINT photo_profiles_avatar_own_path;

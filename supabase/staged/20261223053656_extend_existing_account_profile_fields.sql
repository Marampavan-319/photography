-- Applied to the shared Supabase database: 20261223053656.
-- Additive schema extension only; existing data and RLS policies are unchanged.
ALTER TABLE public.photo_profiles
  ADD COLUMN IF NOT EXISTS avatar_path text,
  ADD COLUMN IF NOT EXISTS address text;

ALTER TABLE public.photo_ambassadors
  ADD COLUMN IF NOT EXISTS social_links jsonb,
  ADD COLUMN IF NOT EXISTS bio text,
  ADD COLUMN IF NOT EXISTS college text,
  ADD COLUMN IF NOT EXISTS pincode text;

ALTER TABLE public.photo_applications
  ADD COLUMN IF NOT EXISTS college text,
  ADD COLUMN IF NOT EXISTS pincode text;

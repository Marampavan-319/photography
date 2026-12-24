create or replace function public.photo_verify_portal_v3(p_portal text)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare uid uuid := auth.uid(); pr public.photo_profiles%rowtype; st public.photo_v2_staff%rowtype; am public.photo_ambassadors%rowtype; actual text;
begin
 if uid is null or p_portal is null or p_portal not in ('customer','admin','manufacturer','ambassador') then raise exception 'Authentication required' using errcode='42501'; end if;
 select * into pr from public.photo_profiles where id=uid;
 if not found or pr.active is distinct from true then raise exception 'Account disabled.' using errcode='42501'; end if;
 select * into st from public.photo_v2_staff where user_id=uid;
 if found then
  if st.active is distinct from true then raise exception 'Staff account disabled.' using errcode='42501'; end if;
  if st.role is null or st.role not in ('admin','manufacturer') then raise exception 'Invalid staff role.' using errcode='42501'; end if;
  actual:=st.role;
 else
  select * into am from public.photo_ambassadors where user_id=uid;
  if found then
   if am.active is distinct from true then raise exception 'Ambassador account disabled.' using errcode='42501'; end if;
   actual:='ambassador';
  else actual:='customer'; end if;
 end if;
 if actual<>p_portal then raise exception 'This account does not have % access.',p_portal using errcode='42501'; end if;
 return jsonb_build_object('role',actual,'profile',jsonb_build_object('id',pr.id,'email',pr.email,'name',pr.name,'phone',pr.phone,'city',pr.city,'active',pr.active,'created_at',pr.created_at,'avatar_path',pr.avatar_path,'address',pr.address),'ambassador',case when actual='ambassador' then jsonb_build_object('referral_code',am.referral_code,'college',am.college,'pincode',am.pincode,'social_links',am.social_links,'bio',am.bio) else null end);
end; $$;
revoke all on function public.photo_verify_portal_v3(text) from public, anon;
grant execute on function public.photo_verify_portal_v3(text) to authenticated;
notify pgrst, 'reload schema';

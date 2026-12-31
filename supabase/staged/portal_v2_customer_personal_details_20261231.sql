-- Private account-only profile preferences. Full display name and mobile remain
-- in photo_profiles for existing order and support workflows. Gender is optional
-- and deliberately never added to staff-readable photo_profiles.
alter table public.photo_customer_state
  add column if not exists first_name text check (first_name is null or char_length(first_name) between 1 and 100),
  add column if not exists last_name text check (last_name is null or char_length(last_name)<=100),
  add column if not exists gender text check (gender is null or gender in ('Male','Female','Other','Prefer not to say'));

create or replace function public.photo_update_customer_personal_details_v2(
  p_first text,p_last text,p_phone text,p_gender text
) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
  uid uuid := auth.uid();
  first_part text := trim(coalesce(p_first,''));
  last_part text := trim(coalesce(p_last,''));
  mobile text := regexp_replace(trim(coalesce(p_phone,'')),'[ ()-]','','g');
  display_name text;
  pr public.photo_profiles%rowtype;
begin
  if uid is null or not photography_private.active_customer_only_v2() then
    raise exception 'Customer access required.' using errcode='42501';
  end if;
  display_name:=concat_ws(' ',first_part,nullif(last_part,''));
  if char_length(first_part)<1 or char_length(first_part)>100 or char_length(last_part)>100 or char_length(display_name)<2 then
    raise exception 'Enter a valid first and last name.';
  end if;
  if mobile<>'' and mobile !~ '^(\+91|91|0)?[6-9][0-9]{9}$' then
    raise exception 'Please enter a valid Indian mobile number.';
  end if;
  if p_gender is not null and p_gender not in ('Male','Female','Other','Prefer not to say') then
    raise exception 'Invalid gender selection.';
  end if;
  update public.photo_profiles set name=display_name,phone=mobile where id=uid and active returning * into pr;
  if not found then raise exception 'Profile not available.' using errcode='42501'; end if;
  insert into public.photo_customer_state(user_id,first_name,last_name,gender)
    values(uid,first_part,last_part,p_gender)
    on conflict(user_id) do update set first_name=excluded.first_name,last_name=excluded.last_name,gender=excluded.gender;
  return jsonb_build_object('id',pr.id,'email',pr.email,'name',pr.name,'phone',pr.phone,'city',pr.city,'active',pr.active,'created_at',pr.created_at,'address',pr.address);
end $$;
revoke all on function public.photo_update_customer_personal_details_v2(text,text,text,text) from public,anon;
grant execute on function public.photo_update_customer_personal_details_v2(text,text,text,text) to authenticated;

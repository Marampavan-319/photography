lock table public.photo_staff in access exclusive mode;
do $guard$ begin
 if exists(select 1 from public.photo_staff) then raise exception 'Legacy staff table is not empty; aborting cleanup'; end if;
 if not exists(select 1 from public.photo_v2_staff where role='admin' and active) then raise exception 'No active V2 Admin found; aborting cleanup'; end if;
end $guard$;
drop table public.photo_staff restrict;

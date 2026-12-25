create table if not exists public.photo_v2_colleges (
 name text primary key check(length(btrim(name)) between 2 and 200),
 active boolean not null default true,
 created_at timestamptz not null default now()
);
create unique index if not exists photo_v2_colleges_normalized_name on public.photo_v2_colleges(lower(btrim(name)));
alter table public.photo_v2_colleges enable row level security;
revoke all on public.photo_v2_colleges from anon,authenticated;
grant select on public.photo_v2_colleges to anon,authenticated;
create policy "active_college_names_read" on public.photo_v2_colleges for select to anon,authenticated using(active);
insert into public.photo_v2_colleges(name) values ('Christ University, Bengaluru'),('Mount Carmel College, Bengaluru'),('St. Joseph''s University, Bengaluru'),('BMS College of Engineering, Bengaluru'),('RV College of Engineering, Bengaluru'),('PES University, Bengaluru'),('Jain University, Bengaluru'),('Manipal Institute of Technology') on conflict do nothing;
insert into public.photo_v2_colleges(name)
 select distinct btrim(college) from public.photo_applications where status='Approved' and coalesce(length(btrim(college)),0) between 2 and 200 on conflict do nothing;
create or replace function photography_private.register_approved_college_v2() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='Approved' and coalesce(length(btrim(new.college)),0) between 2 and 200 then
 insert into public.photo_v2_colleges(name) values(btrim(new.college)) on conflict do nothing;
 end if;
 return new;
end$$;
revoke all on function photography_private.register_approved_college_v2() from public,anon,authenticated;
create trigger photo_application_approved_college_v2 after insert or update of status,college on public.photo_applications for each row execute function photography_private.register_approved_college_v2();
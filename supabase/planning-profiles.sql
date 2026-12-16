begin;
create table public.planning_profiles (
 user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 profiles jsonb not null check (jsonb_typeof(profiles)='array' and jsonb_array_length(profiles)<=32 and octet_length(profiles::text)<=262144),
 revision uuid not null default gen_random_uuid()
);
alter table public.planning_profiles enable row level security;
revoke all on public.planning_profiles from public,anon,authenticated;
grant select,insert(profiles),update(profiles,revision),delete on public.planning_profiles to authenticated;
create policy personal_profiles on public.planning_profiles for all to authenticated
 using (user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
commit;

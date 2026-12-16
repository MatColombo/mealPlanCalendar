begin;
create table public.household_profiles (
  household_id uuid not null,
  user_id uuid not null default auth.uid(),
  profile jsonb not null check (
    jsonb_typeof(profile)='object' and octet_length(profile::text)<=32768
    and profile ?& array['alias','factor']
    and jsonb_typeof(profile->'alias')='string'
    and length(btrim(profile->>'alias')) between 1 and 60
    and jsonb_typeof(profile->'factor')='number'
    and (profile->>'factor')::numeric between 0.001 and 20
  ),
  revision uuid not null default gen_random_uuid(),
  primary key(household_id,user_id),
  foreign key(household_id,user_id) references public.household_members(household_id,user_id) on delete cascade
);
create unique index household_profile_names on public.household_profiles(household_id,lower(btrim(profile->>'alias')));
alter table public.household_profiles enable row level security;
revoke all on public.household_profiles from public,anon,authenticated;
grant select,insert(household_id,profile),update(profile,revision),delete on public.household_profiles to authenticated;
create policy read_family on public.household_profiles for select to authenticated using (
  household_id in (select household_id from public.household_members where user_id=(select auth.uid()))
);
create policy share_own on public.household_profiles for insert to authenticated with check (user_id=(select auth.uid()) and household_id in
    (select household_id from public.household_members where user_id=(select auth.uid())));
create policy edit_own on public.household_profiles for update to authenticated using (user_id=(select auth.uid()) and household_id in
    (select household_id from public.household_members where user_id=(select auth.uid()))) with check (user_id=(select auth.uid()) and household_id in
    (select household_id from public.household_members where user_id=(select auth.uid())));
create policy withdraw_own on public.household_profiles for delete to authenticated using (user_id=(select auth.uid()) and household_id in
    (select household_id from public.household_members where user_id=(select auth.uid())));
commit;

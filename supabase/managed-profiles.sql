-- Apply after household-profiles.sql. Keep existing rows, permissions and membership cascades.
begin;
lock table public.household_profiles in access exclusive mode;
create temp table original_profile_keys on commit drop as
  select household_id,user_id,revision from public.household_profiles;
alter table public.household_profiles rename to family_profiles;
alter table public.family_profiles
  add column profile_id uuid not null default gen_random_uuid(),
  add column managed boolean not null default false,
  drop constraint household_profiles_pkey,
  add primary key (profile_id);
create unique index family_personal_profile on public.family_profiles(household_id,user_id) where not managed;
create index family_profiles_membership on public.family_profiles(household_id,user_id);
grant insert(managed) on public.family_profiles to authenticated;

-- An older installed PWA must never mistake a managed profile for its owner's.
create view public.household_profiles with (security_invoker=true) as
  select household_id,user_id,profile,revision from public.family_profiles
  where not managed with local check option;
revoke all on public.household_profiles from public,anon,authenticated;
grant select,insert(household_id,profile),update(profile,revision),delete on public.household_profiles to authenticated;
do $verify$
begin
  if exists(select * from original_profile_keys except select household_id,user_id,revision from public.household_profiles)
    then raise exception 'Personal profile missing'; end if;
end $verify$;
notify pgrst,'reload schema';
commit;

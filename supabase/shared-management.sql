-- Apply after managed-profiles.sql. Managed profiles belong to the household.
begin;
alter table public.family_profiles
  add column personal_member uuid generated always as (case when not managed then user_id end) stored,
  drop constraint household_profiles_household_id_user_id_fkey,
  add constraint family_profiles_household_fk foreign key(household_id) references public.households(id) on delete cascade,
  add constraint family_profiles_personal_fk foreign key(household_id,personal_member)
    references public.household_members(household_id,user_id) on delete cascade;
create index family_profiles_personal_member on public.family_profiles(household_id,personal_member);
drop index public.family_profiles_membership;
-- Existing column grants allow changes only to profile and revision.
alter policy edit_own on public.family_profiles using ((managed or user_id=(select auth.uid())) and household_id in
    (select household_id from public.household_members where user_id=(select auth.uid()))) with check ((managed or user_id=(select auth.uid())) and household_id in
    (select household_id from public.household_members where user_id=(select auth.uid())));
alter policy withdraw_own on public.family_profiles using ((managed or user_id=(select auth.uid())) and household_id in
    (select household_id from public.household_members where user_id=(select auth.uid())));
notify pgrst,'reload schema';
commit;

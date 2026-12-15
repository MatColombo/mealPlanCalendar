-- Bootstrap a new, empty Meal Planner project. Membership and imports are server-managed.
begin;
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 80),
  created_at timestamptz not null default now()
);
create table public.household_members (
  household_id uuid not null references public.households on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('owner','member','viewer')),
  alias text not null check (length(btrim(alias)) between 1 and 60),
  primary key (household_id,user_id)
);
create index members_by_user on public.household_members(user_id,household_id);
create table private.invitations (
  token_hash bytea primary key check (octet_length(token_hash)=32),
  household_id uuid not null references public.households on delete cascade,
  role text not null check (role in ('member','viewer')),
  expires_at timestamptz not null,
  redeemed_at timestamptz, revoked_at timestamptz
);
create index invitations_household on private.invitations(household_id);
alter table private.invitations enable row level security;
revoke all on private.invitations from public,anon,authenticated;

create table public.calendar_meals (
  household_id uuid not null references public.households on delete cascade,
  id uuid not null default gen_random_uuid(),
  meal_date date not null, section text not null check (length(section) between 1 and 48),
  title text not null check (length(title) between 1 and 256),
  ingredients jsonb not null check (jsonb_typeof(ingredients)='array'),
  primary key (household_id,id)
);
create index meals_by_date on public.calendar_meals(household_id,meal_date);
create table public.meal_responses (
  household_id uuid not null, meal_id uuid not null, user_id uuid not null default auth.uid(),
  status text not null default 'planned' check (status in ('planned','eaten','skipping')),
  note text not null default '' check (char_length(note)<=256),
  primary key (household_id,meal_id,user_id),
  foreign key (household_id,meal_id) references public.calendar_meals on delete cascade,
  foreign key (household_id,user_id) references public.household_members on delete cascade
);
create index responses_by_member on public.meal_responses(household_id,user_id);
create table public.shopping_lists (
  household_id uuid not null references public.households on delete cascade,
  id uuid not null default gen_random_uuid(),
  starts_on date not null, ends_on date not null check (ends_on>=starts_on),
  modified_at timestamptz not null default now(),
  archived_at timestamptz,
  primary key (household_id,id)
);
create unique index one_active_list on public.shopping_lists(household_id) where archived_at is null;
create table public.shopping_items (
  household_id uuid not null, list_id uuid not null, id uuid not null default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 256),
  category text not null, quantity numeric(14,4) check (quantity>0 and quantity<'Infinity'::numeric),
  unit text, checked boolean not null default false,
  revision bigint not null default 1,
  primary key (household_id,list_id,id),
  foreign key (household_id,list_id) references public.shopping_lists on delete cascade
);

alter table public.household_members enable row level security;
revoke all on public.household_members from public,anon,authenticated;
grant select on public.household_members to authenticated;
create policy own_memberships on public.household_members for select to authenticated
  using (user_id=(select auth.uid()));
alter table public.households enable row level security;
revoke all on public.households from public,anon,authenticated;
grant select on public.households to authenticated;
create policy household_access on public.households for select to authenticated
  using (id in (select household_id from public.household_members where user_id=(select auth.uid())));

do $setup$
declare tbl text;
begin
  foreach tbl in array array['calendar_meals','meal_responses','shopping_lists','shopping_items'] loop
    execute format('alter table public.%I enable row level security',tbl);
    execute format('revoke all on public.%I from public,anon,authenticated',tbl);
    execute format('grant select on public.%I to authenticated',tbl);
    execute format('create policy household_read on public.%I for select to authenticated
      using (household_id in (select household_id from public.household_members where user_id=(select auth.uid())))',tbl);
    execute format('alter publication supabase_realtime add table public.%I',tbl);
  end loop;
end $setup$;

grant insert (household_id,meal_id,note,status), update (note,status) on public.meal_responses to authenticated;
create policy add_response on public.meal_responses for insert to authenticated with check (
  user_id=(select auth.uid()) and household_id in (select household_id from public.household_members
    where user_id=(select auth.uid()) and role in ('owner','member')));
create policy edit_response on public.meal_responses for update to authenticated using (
  user_id=(select auth.uid()) and household_id in (select household_id from public.household_members
    where user_id=(select auth.uid()) and role in ('owner','member')))
  with check (user_id=(select auth.uid()));

grant update (checked) on public.shopping_items to authenticated;
create policy check_item on public.shopping_items for update to authenticated using (
  household_id in (select household_id from public.household_members
    where user_id=(select auth.uid()) and role in ('owner','member'))
  and exists (select 1 from public.shopping_lists l where l.household_id=shopping_items.household_id
    and l.id=shopping_items.list_id and l.archived_at is null))
  with check (household_id in (select household_id from public.household_members where user_id=(select auth.uid())
    and role in ('owner','member')));

-- Only this trigger can stamp the list on behalf of an authenticated shopper.
create function private.stamp_check() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.checked is distinct from old.checked then
    update public.shopping_lists set modified_at=clock_timestamp()
      where household_id=old.household_id and id=old.list_id and archived_at is null;
    if not found then raise exception 'List has been archived'; end if;
    new.revision=old.revision+1;
  end if;
  return new;
end $$;
revoke all on function private.stamp_check() from public,anon,authenticated;
create trigger stamp_check before update of checked on public.shopping_items
  for each row execute function private.stamp_check();

create function private.trim_history() returns trigger language plpgsql set search_path='' as $$
begin
  if new.archived_at is not null then
    perform 1 from public.households where id=new.household_id for update;
    delete from public.shopping_lists where household_id=new.household_id and id in (
      select id from public.shopping_lists where household_id=new.household_id and archived_at is not null
      order by archived_at desc,id desc offset 3);
  end if;
  return null;
end $$;
revoke all on function private.trim_history() from public,anon,authenticated;
create trigger trim_history after insert or update of archived_at on public.shopping_lists
  for each row execute function private.trim_history();
commit;

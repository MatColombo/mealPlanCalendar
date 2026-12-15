begin;
create table public.planner_versions (
 household_id uuid primary key references public.households on delete cascade,
 version bigint not null default 0,
 updated_at timestamptz not null default now()
);
alter table public.planner_versions enable row level security;
revoke all on public.planner_versions from public, anon, authenticated;
grant select on public.planner_versions to authenticated;
grant all on public.planner_versions to service_role;
create policy read_versions on public.planner_versions for select to authenticated using
 (household_id in (select household_id from public.household_members where user_id=(select auth.uid())));
alter publication supabase_realtime add table public.planner_versions;
create table private.planner_data (
 household_id uuid primary key references public.households on delete cascade,
 payload jsonb not null check(octet_length(payload::text)<=4194304)
);
create table private.request_limits (
 user_id uuid primary key references auth.users on delete cascade, bucket bigint not null, requests int not null
);
alter table private.planner_data enable row level security;
alter table private.request_limits enable row level security;
alter table private.invitations add column id uuid not null default gen_random_uuid() unique;
alter table private.invitations drop constraint invitations_role_check;
alter table private.invitations add constraint invitations_role_check check(role in ('owner','member','viewer'));
grant usage on schema private to service_role;
grant all on private.invitations, private.planner_data, private.request_limits, public.households, public.household_members to service_role;

-- Supabase Auth only creates an account if the supplied invitation is active.
-- Remove the secret before the auth row or its metadata is persisted.
create function private.require_invitation() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from private.invitations where token_hash=extensions.digest(new.raw_user_meta_data->>'planner_invite','sha256')
    and expires_at>now() and revoked_at is null and redeemed_at is null) then
    raise exception 'An active invitation is required';
 end if;
 new.raw_user_meta_data:=new.raw_user_meta_data-'planner_invite';
 return new;
end $$;
revoke all on function private.require_invitation() from public,anon,authenticated;
create trigger require_invitation before insert on auth.users for each row execute function private.require_invitation();

-- This invoker is callable only by the authenticated Edge Function's service client.
create function public.planner_command(actor uuid, cmd text, args jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
 h uuid:=(args->>'household')::uuid; member_role text; inv private.invitations;
 stamp bigint:=floor(extract(epoch from now())/60); hits int; ver bigint; secret text;
begin
 insert into private.request_limits as r values(actor,stamp,1)
 on conflict(user_id) do update set bucket=stamp,requests=case when r.bucket=stamp then r.requests+1 else 1 end
 returning requests into hits;
 if hits>120 then return '{"error":"rate"}'; end if;
 if cmd='join' then
   if length(btrim(coalesce(args->>'alias',''))) not between 1 and 60 then return '{"error":"alias"}'; end if;
   select * into inv from private.invitations where token_hash=extensions.digest(args->>'code','sha256')
     and expires_at>now() and redeemed_at is null and revoked_at is null for update;
   if not found then return '{"error":"invite"}'; end if;
   h:=inv.household_id;
   insert into public.household_members values(h,actor,inv.role,btrim(args->>'alias')) on conflict do nothing;
   if not found then return '{"error":"member"}'; end if;
   update private.invitations set redeemed_at=now() where id=inv.id;
   return jsonb_build_object('household',h);
 end if;
 if cmd='memberships' then
   return jsonb_build_object('groups',coalesce((select jsonb_agg(jsonb_build_object('id',m.household_id,'name',g.name,'role',m.role,'alias',m.alias))
     from public.household_members m join public.households g on g.id=m.household_id where m.user_id=actor),'[]'::jsonb));
 end if;
 select role into member_role from public.household_members where user_id=actor and household_id=h for share;
 if not found then return '{"error":"denied"}'; end if;
 if cmd='read' then
   if exists(select from public.planner_versions where household_id=h and version=(args->>'known')::bigint) then
     return jsonb_build_object('unchanged',true,'role',member_role);
   end if;
   return (select jsonb_build_object('version',v.version,'data',p.payload,'role',member_role)
     from public.planner_versions v left join private.planner_data p using(household_id) where v.household_id=h);
 end if;
 if cmd='save' and member_role in ('owner','member') then
   update public.planner_versions set version=version+1,updated_at=now()
     where household_id=h and version=(args->>'version')::bigint returning version into ver;
   if not found then return '{"error":"conflict"}'; end if;
   insert into private.planner_data values(h,args->'data') on conflict(household_id) do update set payload=excluded.payload;
   return jsonb_build_object('version',ver);
 end if;
 if member_role<>'owner' then return '{"error":"denied"}'; end if;
 if cmd='invite' and args->>'role' in ('member','viewer') then
   secret:=encode(extensions.gen_random_bytes(24),'hex');
   insert into private.invitations(token_hash,household_id,role,expires_at)
     values(extensions.digest(secret,'sha256'),h,args->>'role',now()+interval '72 hours');
   return jsonb_build_object('code',secret);
 elsif cmd='revoke' then
   update private.invitations set revoked_at=now() where household_id=h and redeemed_at is null and revoked_at is null;
   return '{"revoked":true}';
 end if;
 return '{"error":"denied"}';
end $$;
revoke all on function public.planner_command(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.planner_command(uuid,text,jsonb) to service_role;
commit;

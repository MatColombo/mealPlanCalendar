begin;
create or replace function private.require_invitation() returns trigger language plpgsql security definer set search_path='' as $$
declare inv private.invitations;
begin
 if new.raw_app_meta_data->>'planner_registration' is distinct from 'invite'
    or new.email not like '%@account.mealplanner.invalid' then raise exception 'Invitation required'; end if;
 update private.invitations set redeemed_at=now()
    where token_hash=extensions.digest(new.raw_user_meta_data->>'planner_invite','sha256')
    and expires_at>now() and revoked_at is null and redeemed_at is null returning * into inv;
 if not found then raise exception 'Invitation invalid'; end if;
 new.raw_user_meta_data:=new.raw_user_meta_data-'planner_invite';
 new.raw_app_meta_data:=(new.raw_app_meta_data-'planner_registration')||jsonb_build_object('initial_group',inv.household_id,'initial_role',inv.role);
 return new;
end $$;
create function private.register_member() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.household_members(household_id,user_id,role,alias)
   values((new.raw_app_meta_data->>'initial_group')::uuid,new.id,new.raw_app_meta_data->>'initial_role',
     btrim(new.raw_user_meta_data->>'alias'));
 return new;
end $$;
revoke all on function private.register_member() from public,anon,authenticated;
create trigger register_member after insert on auth.users for each row execute function private.register_member();
create function public.invitation_active(code text) returns boolean language sql security invoker set search_path='' as $$
 select exists(select from private.invitations where token_hash=extensions.digest(code,'sha256')
   and expires_at>now() and revoked_at is null and redeemed_at is null);
$$;
revoke all on function public.invitation_active(text) from public,anon,authenticated;
grant execute on function public.invitation_active(text) to service_role;
commit;
begin;
create table private.registration_tickets (
  hash bytea primary key, invitation bytea not null references private.invitations(token_hash) on delete cascade,
  expires_at timestamptz not null
);
create index registration_invites on private.registration_tickets(invitation);
alter table private.registration_tickets enable row level security;
grant all on private.registration_tickets to service_role;
drop function public.invitation_active(text);
create function public.registration_ticket(code text) returns text language plpgsql security invoker set search_path='' as $$
declare ticket text:=encode(extensions.gen_random_bytes(32),'hex'); hashed bytea:=extensions.digest(code,'sha256');
begin
 if not exists(select from private.invitations where token_hash=hashed
   and expires_at>now() and revoked_at is null and redeemed_at is null) then return null; end if;
 delete from private.registration_tickets where expires_at<=now();
 insert into private.registration_tickets values(extensions.digest(ticket,'sha256'),hashed,now()+interval '60 seconds');
 return ticket;
end $$;
revoke all on function public.registration_ticket(text) from public,anon,authenticated;
grant execute on function public.registration_ticket(text) to service_role;
create or replace function private.require_invitation() returns trigger language plpgsql security definer set search_path='' as $$
declare inv private.invitations; hashed bytea;
begin
 if new.email not like '%@account.mealplanner.invalid' then raise exception 'Login invalid'; end if;
 delete from private.registration_tickets
    where hash=extensions.digest(new.raw_user_meta_data->>'planner_ticket','sha256') and expires_at>now()
    returning invitation into hashed;
 if not found then raise exception 'Ticket invalid'; end if;
 update private.invitations set redeemed_at=now()
    where token_hash=hashed and expires_at>now() and revoked_at is null and redeemed_at is null returning * into inv;
 if not found then raise exception 'Invitation invalid'; end if;
 new.raw_user_meta_data:=new.raw_user_meta_data-'planner_ticket';
 new.raw_app_meta_data:=coalesce(new.raw_app_meta_data,'{}'::jsonb)||jsonb_build_object('initial_group',inv.household_id,'initial_role',inv.role);
 return new;
end $$;
commit;

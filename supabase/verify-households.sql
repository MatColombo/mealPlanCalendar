begin;
do $test$
declare
  a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid();
  m uuid:=gen_random_uuid(); v uuid:=gen_random_uuid();
  meal uuid:=gen_random_uuid(); active uuid:=gen_random_uuid();
  n int;
begin
  insert into public.households(id,name) values(a,'test A'),(b,'test B');
  insert into private.invitations(token_hash,household_id,role,expires_at)
    values(extensions.digest(m::text,'sha256'),a,'member',now()+interval '1 hour'),
      (extensions.digest(v::text,'sha256'),a,'viewer',now()+interval '1 hour');
  insert into auth.users(id,email,raw_app_meta_data,raw_user_meta_data)
    select id,id::text||'@account.mealplanner.invalid','{"planner_registration":"invite"}',
      jsonb_build_object('planner_ticket',public.registration_ticket(id::text),'alias','test') from unnest(array[m,v]) id;
  insert into public.calendar_meals(household_id,id,meal_date,section,title,ingredients)
    values(a,meal,current_date,'lunch','A','[]'),(b,gen_random_uuid(),current_date,'lunch','B','[]');
  insert into public.shopping_lists(household_id,starts_on,ends_on,archived_at)
    select a,current_date,current_date,now()-i*interval '1 hour' from generate_series(1,5)i;
  if (select count(*) from public.shopping_lists where household_id=a)<>3 then raise exception 'archive retention'; end if;
  insert into public.shopping_lists(household_id,id,starts_on,ends_on) values(a,active,current_date,current_date);
  begin
    insert into public.shopping_lists(household_id,starts_on,ends_on) values(a,current_date,current_date);
    raise exception 'duplicate active list';
  exception when unique_violation then null; end;
  insert into public.shopping_items(household_id,list_id,name,category)
    select a,id,'coffee','other' from public.shopping_lists where household_id=a;
  perform set_config('request.jwt.claim.sub',m::text,true);
  set local role authenticated;
  insert into public.planning_profiles(profiles) values ('[{"alias":"private"}]');
  if (select count(*) from public.planning_profiles)<>1 then raise exception 'Profile read failed'; end if;
  update public.planning_profiles set profiles='[]', revision=gen_random_uuid();
  if not found then raise exception 'Profile update failed'; end if;
  if (select count(*) from public.calendar_meals where household_id in (a,b))<>1
    or exists(select from public.households where id=b) then raise exception 'cross-household read'; end if;
  insert into public.meal_responses(household_id,meal_id,note) values(a,meal,repeat('a',256));
  begin
    update public.meal_responses set note=repeat('a',257) where household_id=a;
    raise exception 'note too long';
  exception when check_violation then null; end;
  update public.shopping_items set checked=true where household_id=a;
  get diagnostics n=row_count;
  if n<>1 or not exists(select from public.shopping_items where list_id=active and revision=2 and checked)
    then raise exception 'check or archive failure'; end if;
  perform set_config('request.jwt.claim.sub',v::text,true);
  if exists(select from public.planning_profiles) then raise exception 'Profile leak'; end if;
  delete from public.planning_profiles;
  if found then raise exception 'Profile delete leak'; end if;
  update public.shopping_items set checked=false where household_id=a;
  if found then raise exception 'viewer edited shopping'; end if;
  update public.meal_responses set note='changed' where household_id=a;
  if found then raise exception 'viewer edited notes'; end if;
  reset role;
  if has_table_privilege('anon','public.shopping_items','select') then raise exception 'anon access'; end if;
end $test$;
select 'passed' as household_checks;
rollback;

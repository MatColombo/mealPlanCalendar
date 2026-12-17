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
  insert into public.household_profiles(household_id,profile) values(a,'{"alias":"Alex","factor":1}');
  update public.household_profiles set profile='{"alias":"Alex","factor":0.8}',revision=gen_random_uuid();
  if not found then raise exception 'cannot edit own profile'; end if;
  insert into public.family_profiles(household_id,managed,profile) values
    (a,true,'{"alias":"Child A","factor":0.65}'),(a,true,'{"alias":"Child B","factor":0.9}');
  if (select count(*) from public.household_profiles where household_id=a)<>1 then raise exception 'legacy profile ambiguity'; end if;
  begin
    insert into public.family_profiles(household_id,profile) values(a,'{"alias":"Another self","factor":1}');
    raise exception 'duplicate personal profile';
  exception when unique_violation then null; end;
  begin
    insert into public.family_profiles(household_id,managed,profile) values(a,true,'{"alias":"alex","factor":1}');
    raise exception 'duplicate household alias';
  exception when unique_violation then null; end;
  update public.family_profiles set profile='{"alias":"Child A","factor":0.75}', revision=gen_random_uuid()
    where profile_id=(select profile_id from public.family_profiles where household_id=a and profile->>'alias'='Child A');
  if not found then raise exception 'managed update failed'; end if;
  if not exists(select from public.family_profiles where household_id=a and profile->>'alias'='Child B' and profile->>'factor'='0.9')
    then raise exception 'sibling was changed'; end if;
  begin
    insert into public.household_profiles(household_id,profile) values(b,'{"alias":"Alex","factor":1}');
    raise exception 'foreign household profile accepted';
  exception when insufficient_privilege then null; end;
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
  if not exists(select from public.household_profiles where user_id=m and profile->>'factor'='0.8')
    then raise exception 'viewer cannot read family'; end if;
  if (select count(*) from public.family_profiles where household_id=a and managed)<>2 then raise exception 'managed profiles invisible'; end if;
  update public.family_profiles set revision=gen_random_uuid(),profile='{"alias":"Child A","factor":0.85}'
    where managed and household_id=a and profile->>'alias'='Child A';
  if not found then raise exception 'second member cannot edit'; end if;
  delete from public.family_profiles where managed and household_id=a and profile->>'alias'='Child B';
  if not found then raise exception 'second member cannot remove'; end if;
  update public.family_profiles set revision=gen_random_uuid() where not managed and user_id=m;
  if found then raise exception 'personal profile changed by viewer'; end if;
  insert into public.family_profiles(household_id,managed,profile) values(a,true,'{"alias":"Child C","factor":1}');
  delete from public.family_profiles where managed and user_id=v;
  if not found then raise exception 'managed removal failed'; end if;
  update public.household_profiles set profile='{"alias":"Other","factor":1}';
  if found then raise exception 'edited another profile'; end if;
  delete from public.household_profiles;
  if found then raise exception 'deleted another profile'; end if;
  insert into public.household_profiles(household_id,profile) values(a,'{"alias":"Sam","factor":1}');
  delete from public.household_profiles where user_id=v;
  if not found then raise exception 'viewer cannot withdraw'; end if;
  reset role;
  insert into public.household_members(household_id,user_id,role,alias) values(b,m,'member','Alex');
  insert into public.household_profiles(household_id,user_id,profile) values(b,m,'{"alias":"Other","factor":1}');
  insert into public.family_profiles(household_id,user_id,managed,profile) values(b,m,true,'{"alias":"Dependent","factor":1}');
  set local role authenticated;
  update public.family_profiles set revision=gen_random_uuid() where household_id=b;
  if found then raise exception 'cross-household edit'; end if;
  delete from public.family_profiles where household_id=b;
  if found then raise exception 'cross-household delete'; end if;
  if exists(select from public.family_profiles where household_id=b) then raise exception 'cross-household profile leak'; end if;
  if exists(select from public.planning_profiles) then raise exception 'Profile leak'; end if;
  delete from public.planning_profiles;
  if found then raise exception 'Profile delete leak'; end if;
  update public.shopping_items set checked=false where household_id=a;
  if found then raise exception 'viewer edited shopping'; end if;
  update public.meal_responses set note='changed' where household_id=a;
  if found then raise exception 'viewer edited notes'; end if;
  reset role;
  delete from public.household_members where household_id=b and user_id=m;
  if exists(select from public.household_profiles where household_id=b) then raise exception 'orphan profile'; end if;
  if not exists(select from public.family_profiles where managed and household_id=b) then raise exception 'lost household profile'; end if;
  if has_column_privilege('authenticated','public.family_profiles','managed','update') then raise exception 'mutable profile type'; end if;
  if has_table_privilege('anon','public.family_profiles','select') then raise exception 'anonymous family access'; end if;
  if has_table_privilege('anon','public.household_profiles','select') then raise exception 'anonymous profile access'; end if;
  if has_table_privilege('anon','public.shopping_items','select') then raise exception 'anon access'; end if;
end $test$;
select 'passed' as household_checks;
rollback;

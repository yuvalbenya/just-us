-- Just Us – 0006: when Yuval or Shani is created in Supabase Auth (Dashboard → Add user),
-- create the profile and couple membership automatically. Any other email gets no profile and no access.
create or replace function private.on_auth_user_created()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_username text; v_name text; v_gender text; v_couple uuid;
begin
  case lower(new.email)
    when 'yuval@justus.local' then v_username := 'yuval'; v_name := 'יובל'; v_gender := 'm';
    when 'shani@justus.local' then v_username := 'shani'; v_name := 'שני'; v_gender := 'f';
    else return new;
  end case;
  insert into public.profiles(id, username, display_name, gender)
  values (new.id, v_username, v_name, v_gender)
  on conflict (id) do nothing;
  select id into v_couple from public.couples order by created_at limit 1;
  if v_couple is null then
    insert into public.couples(name) values ('Just Us') returning id into v_couple;
  end if;
  insert into public.couple_members(couple_id, user_id) values (v_couple, new.id)
  on conflict do nothing;
  return new;
end $$;
revoke all on function private.on_auth_user_created() from public, anon, authenticated;

create trigger just_us_on_auth_user_created
  after insert on auth.users
  for each row execute function private.on_auth_user_created();

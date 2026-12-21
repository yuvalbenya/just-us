-- Just Us – 0002: helper functions, RLS policies, grants, rate limits

-- ───────────────────────── helpers ─────────────────────────
create or replace function public.my_couple_id()
returns uuid language sql stable security definer set search_path = public as $$
  select couple_id from public.couple_members where user_id = auth.uid()
$$;

create or replace function public.partner_id()
returns uuid language sql stable security definer set search_path = public as $$
  select m2.user_id
  from public.couple_members m1
  join public.couple_members m2 on m2.couple_id = m1.couple_id and m2.user_id <> m1.user_id
  where m1.user_id = auth.uid()
  limit 1
$$;

create or replace function public.is_couple_member(p_couple uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.couple_members where couple_id = p_couple and user_id = auth.uid())
$$;

-- max two members per couple
create or replace function private.enforce_two_members()
returns trigger language plpgsql as $$
begin
  if (select count(*) from public.couple_members where couple_id = new.couple_id) >= 2 then
    raise exception 'couple_full';
  end if;
  return new;
end $$;
create trigger couple_members_max2 before insert on public.couple_members
  for each row execute function private.enforce_two_members();

-- generic updated_at
create or replace function private.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

do $$
declare t text;
begin
  foreach t in array array['profiles','places','place_votes','dates','reviews','user_settings','couple_settings']
  loop
    execute format('create trigger %I_touch before update on public.%I for each row execute function private.touch_updated_at()', t, t);
  end loop;
end $$;

-- generic rate limit: tg args = (user column, window interval, max rows)
create or replace function private.rate_limit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_col text := tg_argv[0];
  v_window interval := tg_argv[1]::interval;
  v_max int := tg_argv[2]::int;
  v_count int;
begin
  if auth.uid() is null then return new; end if;   -- service role / cron
  execute format('select count(*) from %I.%I where %I = $1 and created_at > now() - $2',
                 tg_table_schema, tg_table_name, v_col)
    into v_count using auth.uid(), v_window;
  if v_count >= v_max then
    raise exception 'rate_limited' using errcode = 'P0001', hint = 'יותר מדי פעולות ברצף, נסו שוב בעוד רגע';
  end if;
  return new;
end $$;

create trigger messages_rl        before insert on public.messages        for each row execute function private.rate_limit('sender_id',  '10 seconds', 15);
create trigger date_comments_rl   before insert on public.date_comments   for each row execute function private.rate_limit('user_id',    '10 seconds', 10);
create trigger places_rl          before insert on public.places          for each row execute function private.rate_limit('added_by',   '1 minute',   20);
create trigger dates_rl           before insert on public.dates           for each row execute function private.rate_limit('created_by', '1 minute',    6);
create trigger memory_photos_rl   before insert on public.memory_photos   for each row execute function private.rate_limit('uploaded_by','1 minute',   40);
create trigger wishlist_rl        before insert on public.wishlist        for each row execute function private.rate_limit('created_by', '1 minute',   20);
create trigger custom_questions_rl before insert on public.custom_questions for each row execute function private.rate_limit('created_by','1 minute',  30);
create trigger special_events_rl  before insert on public.special_events  for each row execute function private.rate_limit('created_by', '1 minute',   20);

-- ───────────────────────── grants ─────────────────────────
-- Nothing for anonymous users.
revoke all on all tables in schema public from anon;
revoke all on all functions in schema public from anon;
revoke all on schema private from anon, authenticated;

-- Tables written only through SECURITY DEFINER RPCs / triggers:
revoke insert, update, delete on public.dates, public.date_private_details, public.date_responses,
  public.matches, public.reminders, public.notification_queue, public.memories,
  public.couples, public.couple_members from authenticated;
revoke all on public.notification_queue from authenticated;
revoke insert on public.notifications from authenticated;
revoke update on public.notifications, public.messages, public.profiles from authenticated;
grant update (read_at) on public.notifications to authenticated;
grant update (body) on public.messages to authenticated;
grant update (display_name, avatar_path) on public.profiles to authenticated;
revoke insert, delete on public.profiles from authenticated;

-- ───────────────────────── RLS ─────────────────────────
do $$
declare t text;
begin
  foreach t in array array['profiles','couples','couple_members','places','place_votes','matches','dates',
    'date_private_details','date_responses','date_comments','reminders','notifications','notification_queue',
    'push_subscriptions','messages','message_reactions','reviews','memories','memory_photos','wishlist',
    'user_settings','couple_settings','special_events','custom_questions']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or id = public.partner_id());
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- couples / members
create policy couples_select on public.couples for select to authenticated
  using (id = public.my_couple_id());
create policy couple_members_select on public.couple_members for select to authenticated
  using (couple_id = public.my_couple_id());

-- places (shared)
create policy places_select on public.places for select to authenticated
  using (couple_id = public.my_couple_id());
create policy places_insert on public.places for insert to authenticated
  with check (couple_id = public.my_couple_id() and added_by = auth.uid());
create policy places_update on public.places for update to authenticated
  using (couple_id = public.my_couple_id()) with check (couple_id = public.my_couple_id());
create policy places_delete on public.places for delete to authenticated
  using (couple_id = public.my_couple_id());

-- place votes (private: only your own)
create policy votes_select on public.place_votes for select to authenticated
  using (user_id = auth.uid());
create policy votes_insert on public.place_votes for insert to authenticated
  with check (user_id = auth.uid() and couple_id = public.my_couple_id()
    and exists (select 1 from public.places p where p.id = place_id and p.couple_id = public.my_couple_id()));
create policy votes_update on public.place_votes for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and couple_id = public.my_couple_id());
create policy votes_delete on public.place_votes for delete to authenticated
  using (user_id = auth.uid());

-- matches
create policy matches_select on public.matches for select to authenticated
  using (couple_id = public.my_couple_id());

-- dates (non-secret columns only)
create policy dates_select on public.dates for select to authenticated
  using (couple_id = public.my_couple_id());

-- private details: only the creator may read directly. Recipients go through visible_dates().
create policy dpd_select_creator on public.date_private_details for select to authenticated
  using (exists (select 1 from public.dates d where d.id = date_id and d.created_by = auth.uid()));

create policy date_responses_select on public.date_responses for select to authenticated
  using (exists (select 1 from public.dates d where d.id = date_id and d.couple_id = public.my_couple_id()));

create policy date_comments_select on public.date_comments for select to authenticated
  using (couple_id = public.my_couple_id());
create policy date_comments_insert on public.date_comments for insert to authenticated
  with check (user_id = auth.uid() and couple_id = public.my_couple_id()
    and exists (select 1 from public.dates d where d.id = date_id and d.couple_id = public.my_couple_id()));
create policy date_comments_delete on public.date_comments for delete to authenticated
  using (user_id = auth.uid());

create policy reminders_select on public.reminders for select to authenticated
  using (user_id = auth.uid());

-- notifications (personal)
create policy notifications_select on public.notifications for select to authenticated
  using (user_id = auth.uid());
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notifications_delete on public.notifications for delete to authenticated
  using (user_id = auth.uid());

-- push subscriptions (personal)
create policy push_select on public.push_subscriptions for select to authenticated using (user_id = auth.uid());
create policy push_insert on public.push_subscriptions for insert to authenticated
  with check (user_id = auth.uid() and public.my_couple_id() is not null);
create policy push_update on public.push_subscriptions for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy push_delete on public.push_subscriptions for delete to authenticated using (user_id = auth.uid());

-- messages
create policy messages_select on public.messages for select to authenticated
  using (couple_id = public.my_couple_id());
create policy messages_insert on public.messages for insert to authenticated
  with check (sender_id = auth.uid() and couple_id = public.my_couple_id()
    and (shared_date_id is null or exists (select 1 from public.dates d where d.id = shared_date_id and d.couple_id = public.my_couple_id()))
    and (shared_place_id is null or exists (select 1 from public.places p where p.id = shared_place_id and p.couple_id = public.my_couple_id()))
    and (image_path is null or split_part(image_path, '/', 1) = public.my_couple_id()::text));
create policy messages_update on public.messages for update to authenticated
  using (sender_id = auth.uid()) with check (sender_id = auth.uid());
create policy messages_delete on public.messages for delete to authenticated
  using (sender_id = auth.uid());

create policy reactions_select on public.message_reactions for select to authenticated
  using (couple_id = public.my_couple_id());
create policy reactions_insert on public.message_reactions for insert to authenticated
  with check (user_id = auth.uid() and couple_id = public.my_couple_id()
    and exists (select 1 from public.messages m where m.id = message_id and m.couple_id = public.my_couple_id()));
create policy reactions_delete on public.message_reactions for delete to authenticated
  using (user_id = auth.uid());

-- reviews (visible to both, written by owner, only for completed dates)
create policy reviews_select on public.reviews for select to authenticated
  using (couple_id = public.my_couple_id());
create policy reviews_insert on public.reviews for insert to authenticated
  with check (user_id = auth.uid() and couple_id = public.my_couple_id()
    and exists (select 1 from public.dates d where d.id = date_id and d.couple_id = public.my_couple_id() and d.status = 'completed'));
create policy reviews_update on public.reviews for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid() and couple_id = public.my_couple_id());
create policy reviews_delete on public.reviews for delete to authenticated using (user_id = auth.uid());

create policy memories_select on public.memories for select to authenticated
  using (couple_id = public.my_couple_id());

create policy memory_photos_select on public.memory_photos for select to authenticated
  using (couple_id = public.my_couple_id());
create policy memory_photos_insert on public.memory_photos for insert to authenticated
  with check (uploaded_by = auth.uid() and couple_id = public.my_couple_id()
    and split_part(path, '/', 1) = public.my_couple_id()::text
    and exists (select 1 from public.memories m where m.id = memory_id and m.couple_id = public.my_couple_id()));
create policy memory_photos_delete on public.memory_photos for delete to authenticated
  using (uploaded_by = auth.uid());

-- shared couple tables
create policy wishlist_all on public.wishlist for all to authenticated
  using (couple_id = public.my_couple_id())
  with check (couple_id = public.my_couple_id());
create policy couple_settings_all on public.couple_settings for all to authenticated
  using (couple_id = public.my_couple_id())
  with check (couple_id = public.my_couple_id());
create policy special_events_all on public.special_events for all to authenticated
  using (couple_id = public.my_couple_id())
  with check (couple_id = public.my_couple_id());
create policy custom_questions_all on public.custom_questions for all to authenticated
  using (couple_id = public.my_couple_id())
  with check (couple_id = public.my_couple_id());

-- personal settings
create policy user_settings_all on public.user_settings for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

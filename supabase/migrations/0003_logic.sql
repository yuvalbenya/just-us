-- Just Us – 0003: business logic (RPCs, triggers, notifications, surprises, matches, reminders)

-- ───────────────────────── small helpers ─────────────────────────
create or replace function private.g(p_user uuid, p_m text, p_f text)
returns text language sql stable security definer set search_path = public as $$
  select case when (select gender from public.profiles where id = p_user) = 'f' then p_f else p_m end
$$;

create or replace function private.name_of(p_user uuid)
returns text language sql stable security definer set search_path = public as $$
  select display_name from public.profiles where id = p_user
$$;

create or replace function private.fmt_when(p_ts timestamptz)
returns text language sql immutable as $$
  select to_char(p_ts at time zone 'Asia/Jerusalem', 'DD/MM בשעה HH24:MI')
$$;

create or replace function private.fmt_offset(p_min int)
returns text language sql immutable as $$
  select case
    when p_min = 10080 then 'בעוד שבוע'
    when p_min = 1440  then 'מחר בשעה הזו'
    when p_min = 60    then 'בעוד שעה'
    when p_min % 1440 = 0 then 'בעוד ' || (p_min / 1440) || ' ימים'
    when p_min % 60 = 0   then 'בעוד ' || (p_min / 60) || ' שעות'
    else 'בעוד ' || p_min || ' דקות'
  end
$$;

-- When do a surprise date's details become visible to the recipient?
create or replace function private.date_reveal_at(p_mode text, p_starts timestamptz, p_approved timestamptz, p_manual timestamptz)
returns timestamptz language sql immutable as $$
  select least(
    case p_mode
      when 'on_accept'  then p_approved
      when 'day_before' then p_starts - interval '1 day'
      when '3h_before'  then p_starts - interval '3 hours'
      when '1h_before'  then p_starts - interval '1 hour'
      when 'at_start'   then p_starts
      else null
    end,
    p_manual)
$$;

-- Returns the start of the user's quiet window end, if the user is currently inside quiet hours.
create or replace function private.quiet_until(p_user uuid)
returns timestamptz language plpgsql stable security definer set search_path = public as $$
declare
  s public.user_settings;
  v_local timestamp := (now() at time zone 'Asia/Jerusalem');
  v_t time := v_local::time;
  v_end timestamp;
begin
  select * into s from public.user_settings where user_id = p_user;
  if not found or s.quiet_start is null or s.quiet_end is null or s.quiet_start = s.quiet_end then
    return null;
  end if;
  if (s.quiet_start < s.quiet_end and v_t >= s.quiet_start and v_t < s.quiet_end)
     or (s.quiet_start > s.quiet_end and (v_t >= s.quiet_start or v_t < s.quiet_end)) then
    v_end := v_local::date + s.quiet_end;
    if v_end <= v_local then v_end := v_end + interval '1 day'; end if;
    return v_end at time zone 'Asia/Jerusalem';
  end if;
  return null;
end $$;

-- ───────────────────────── notifications ─────────────────────────
create or replace function private.notify(p_user uuid, p_type text, p_title text, p_body text,
                                          p_link text, p_date uuid, p_actor uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_couple uuid;
begin
  select couple_id into v_couple from public.couple_members where user_id = p_user;
  if v_couple is null then return null; end if;
  insert into public.notifications(user_id, couple_id, actor_id, type, title, body, link, date_id)
  values (p_user, v_couple, p_actor, p_type, p_title, p_body, p_link, p_date)
  returning id into v_id;
  return v_id;
end $$;

-- every in-app notification is queued for Web Push (if the user enabled it and has devices)
create or replace function private.enqueue_push()
returns trigger language plpgsql security definer set search_path = public as $$
declare s public.user_settings;
begin
  select * into s from public.user_settings where user_id = new.user_id;
  if not found or not s.push_enabled then return new; end if;
  if coalesce((s.notification_types ->> new.type)::boolean, true) = false then return new; end if;
  if not exists (select 1 from public.push_subscriptions where user_id = new.user_id) then return new; end if;
  insert into public.notification_queue(notification_id, user_id, next_attempt_at)
  values (new.id, new.user_id,
          case when new.type = 'date_start' then now() else coalesce(private.quiet_until(new.user_id), now()) end)
  on conflict (notification_id) do nothing;
  return new;
end $$;
create trigger notifications_enqueue after insert on public.notifications
  for each row execute function private.enqueue_push();

create or replace function public.mark_all_notifications_read()
returns int language sql security definer set search_path = public as $$
  with u as (update public.notifications set read_at = now()
             where user_id = auth.uid() and read_at is null returning 1)
  select count(*)::int from u
$$;

-- ───────────────────────── default rows ─────────────────────────
create or replace function private.on_profile_created()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.user_settings(user_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger profiles_defaults after insert on public.profiles
  for each row execute function private.on_profile_created();

create or replace function private.on_couple_created()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.couple_settings(couple_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger couples_defaults after insert on public.couples
  for each row execute function private.on_couple_created();

-- ───────────────────────── visible dates (surprise masking) ─────────────────────────
create or replace function public.visible_dates(p_ids uuid[] default null)
returns table (
  id uuid, couple_id uuid, created_by uuid, recipient_id uuid, title text,
  starts_at timestamptz, ends_at timestamptz, dress_code text, is_booked boolean,
  personal_message text, reminder_offsets int[], is_surprise boolean, reveal_mode text,
  surprise_hints text[], status text, proposed_starts_at timestamptz, proposed_ends_at timestamptz,
  proposed_by uuid, proposal_message text, approved_at timestamptz, cancelled_by uuid, version int,
  created_at timestamptz, updated_at timestamptz,
  is_revealed boolean, reveal_at timestamptz, hidden_fields text[],
  activity_type text, place_id uuid, place_name text, address text, image_path text,
  maps_url text, menu_url text, website_url text, budget numeric)
language sql stable security definer set search_path = public as $$
  with b as (
    select d.*, p.activity_type as p_activity, p.place_id as p_place, p.place_name as p_name,
           p.address as p_address, p.image_path as p_image, p.maps_url as p_maps, p.menu_url as p_menu,
           p.website_url as p_web, p.budget as p_budget, p.hidden_fields as p_hidden,
           private.date_reveal_at(d.reveal_mode, d.starts_at, d.approved_at, d.revealed_manually_at) as r_at
    from public.dates d
    join public.date_private_details p on p.date_id = d.id
    where d.couple_id = public.my_couple_id()
      and (p_ids is null or d.id = any(p_ids))
  ), v as (
    select b.*,
      (not b.is_surprise or b.created_by = auth.uid() or b.status = 'completed'
        or coalesce(b.r_at <= now(), false)) as rev,
      (b.p_hidden && array['place_name','address']::text[]) as hide_loc
    from b
  )
  select v.id, v.couple_id, v.created_by, v.recipient_id, v.title,
    v.starts_at, v.ends_at, v.dress_code, v.is_booked,
    v.personal_message, v.reminder_offsets, v.is_surprise, v.reveal_mode,
    v.surprise_hints, v.status, v.proposed_starts_at, v.proposed_ends_at,
    v.proposed_by, v.proposal_message, v.approved_at, v.cancelled_by, v.version,
    v.created_at, v.updated_at,
    v.rev, v.r_at,
    case when v.created_by = auth.uid() or not v.rev then v.p_hidden else '{}'::text[] end,
    case when not v.rev and 'activity_type' = any(v.p_hidden) then null else v.p_activity end,
    case when not v.rev and v.hide_loc then null else v.p_place end,
    case when not v.rev and 'place_name' = any(v.p_hidden) then null else v.p_name end,
    case when not v.rev and 'address' = any(v.p_hidden) then null else v.p_address end,
    case when not v.rev and 'image' = any(v.p_hidden) then null else v.p_image end,
    case when not v.rev and v.hide_loc then null else v.p_maps end,
    case when not v.rev and 'place_name' = any(v.p_hidden) then null else v.p_menu end,
    case when not v.rev and 'place_name' = any(v.p_hidden) then null else v.p_web end,
    case when not v.rev and 'budget' = any(v.p_hidden) then null else v.p_budget end
  from v
  order by v.starts_at
$$;

-- Storage guard for date images (surprise images stay hidden until reveal)
create or replace function public.can_read_date_image(p_path text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.visible_dates() v where v.image_path = p_path
  ) or exists (
    select 1 from public.date_private_details p join public.dates d on d.id = p.date_id
    where p.image_path = p_path and d.created_by = auth.uid()
  ) or (
    split_part(p_path, '/', 1) = public.my_couple_id()::text
    and split_part(p_path, '/', 2) = auth.uid()::text   -- uploader's own staging folder
  )
$$;

-- ───────────────────────── date RPCs ─────────────────────────
create or replace function private.jsonb_text_array(p jsonb)
returns text[] language sql immutable as $$
  select case when p is null or jsonb_typeof(p) <> 'array' then '{}'::text[]
    else coalesce(array(select left(btrim(x), 200) from jsonb_array_elements_text(p) x where btrim(x) <> ''), '{}') end
$$;

create or replace function private.upsert_date_details(p_date uuid, p_couple uuid, p jsonb, p_surprise boolean)
returns void language plpgsql security definer set search_path = public as $$
declare v_place uuid := nullif(p->>'place_id','')::uuid;
begin
  if v_place is not null and not exists (select 1 from public.places where id = v_place and couple_id = p_couple) then
    raise exception 'invalid_place';
  end if;
  if nullif(p->>'image_path','') is not null and split_part(p->>'image_path','/',1) <> p_couple::text then
    raise exception 'invalid_image';
  end if;
  insert into public.date_private_details as t
    (date_id, couple_id, activity_type, place_id, place_name, address, image_path, maps_url, menu_url, website_url, budget, hidden_fields)
  values (p_date, p_couple,
    coalesce(nullif(p->>'activity_type',''), 'other'),
    v_place,
    nullif(btrim(p->>'place_name'),''),
    nullif(btrim(p->>'address'),''),
    nullif(p->>'image_path',''),
    nullif(btrim(p->>'maps_url'),''),
    nullif(btrim(p->>'menu_url'),''),
    nullif(btrim(p->>'website_url'),''),
    nullif(p->>'budget','')::numeric,
    case when p_surprise then private.jsonb_text_array(p->'hidden_fields') else '{}' end)
  on conflict (date_id) do update set
    activity_type = excluded.activity_type, place_id = excluded.place_id, place_name = excluded.place_name,
    address = excluded.address, image_path = excluded.image_path, maps_url = excluded.maps_url,
    menu_url = excluded.menu_url, website_url = excluded.website_url, budget = excluded.budget,
    hidden_fields = excluded.hidden_fields;
end $$;

create or replace function private.offsets_from(p jsonb, p_default int[])
returns int[] language plpgsql immutable as $$
declare v int[];
begin
  if p is null or jsonb_typeof(p) <> 'array' then return p_default; end if;
  v := array(select distinct (x)::int from jsonb_array_elements_text(p) x order by 1 desc);
  if exists (select 1 from unnest(v) o where o < 0 or o > 86400) then
    raise exception 'invalid_reminder';
  end if;
  return v;
end $$;

create or replace function public.create_date(p jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_couple uuid := public.my_couple_id();
  v_partner uuid := public.partner_id();
  v_id uuid;
  v_req uuid := nullif(p->>'client_request_id','')::uuid;
  v_starts timestamptz := nullif(p->>'starts_at','')::timestamptz;
  v_ends timestamptz := nullif(p->>'ends_at','')::timestamptz;
  v_surprise boolean := coalesce((p->>'is_surprise')::boolean, false);
  v_title text := btrim(coalesce(p->>'title',''));
  v_name text;
begin
  if v_uid is null or v_couple is null or v_partner is null then raise exception 'not_authorized'; end if;
  if v_req is not null then
    select d.id into v_id from public.dates d where d.client_request_id = v_req and d.created_by = v_uid;
    if found then return v_id; end if;
  end if;
  if v_starts is null or v_starts < now() then
    raise exception 'invalid_start' using hint = 'מועד הדייט חייב להיות בעתיד';
  end if;
  if v_title = '' then raise exception 'invalid_title' using hint = 'צריך לתת שם לדייט'; end if;

  insert into public.dates(couple_id, created_by, recipient_id, client_request_id, title, starts_at, ends_at,
    dress_code, is_booked, personal_message, reminder_offsets, is_surprise, reveal_mode, surprise_hints)
  values (v_couple, v_uid, v_partner, v_req, v_title, v_starts, v_ends,
    nullif(btrim(p->>'dress_code'),''), coalesce((p->>'is_booked')::boolean, false),
    nullif(btrim(p->>'personal_message'),''),
    private.offsets_from(p->'reminder_offsets', '{1440,180}'),
    v_surprise,
    case when v_surprise then coalesce(nullif(p->>'reveal_mode',''), 'on_accept') end,
    case when v_surprise then private.jsonb_text_array(p->'surprise_hints') else '{}' end)
  returning id into v_id;

  perform private.upsert_date_details(v_id, v_couple, p, v_surprise);

  v_name := private.name_of(v_uid);
  perform private.notify(v_partner, 'date_invite',
    case when v_surprise
      then v_name || ' ' || private.g(v_uid, 'הכין', 'הכינה') || ' לך דייט בהפתעה! 🎁'
      else v_name || ' ' || private.g(v_uid, 'מזמין', 'מזמינה') || ' אותך לדייט! ❤️' end,
    v_title || ' · ' || private.fmt_when(v_starts),
    '/dates/' || v_id, v_id, v_uid);
  return v_id;
end $$;

create or replace function public.update_date(p_id uuid, p jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  d public.dates;
  old_p public.date_private_details;
  new_p public.date_private_details;
  v_starts timestamptz := nullif(p->>'starts_at','')::timestamptz;
  v_ends timestamptz := nullif(p->>'ends_at','')::timestamptz;
  v_surprise boolean;
  v_material boolean;
  v_new_status text;
  v_partner uuid;
begin
  select * into d from public.dates where id = p_id and couple_id = public.my_couple_id() for update;
  if not found then raise exception 'not_found'; end if;
  if d.created_by <> v_uid then raise exception 'not_authorized' using hint = 'רק מי שיצר את הדייט יכול לערוך אותו'; end if;
  if d.status not in ('pending','approved','alternative_proposed') then
    raise exception 'not_editable' using hint = 'אי אפשר לערוך דייט במצב הזה';
  end if;
  if v_starts is null or v_starts < now() then
    raise exception 'invalid_start' using hint = 'מועד הדייט חייב להיות בעתיד';
  end if;
  if btrim(coalesce(p->>'title','')) = '' then raise exception 'invalid_title'; end if;

  select * into old_p from public.date_private_details where date_id = p_id;
  v_surprise := coalesce((p->>'is_surprise')::boolean, d.is_surprise);
  perform private.upsert_date_details(p_id, d.couple_id, p, v_surprise);
  select * into new_p from public.date_private_details where date_id = p_id;

  v_material := v_starts is distinct from d.starts_at
             or v_ends is distinct from d.ends_at
             or new_p.place_name is distinct from old_p.place_name
             or new_p.address is distinct from old_p.address
             or new_p.activity_type is distinct from old_p.activity_type;

  v_new_status := case
    when d.status = 'approved' and v_material then 'pending'
    when d.status = 'alternative_proposed' and v_starts is distinct from d.starts_at then 'pending'
    else d.status end;

  update public.dates set
    title = btrim(p->>'title'),
    starts_at = v_starts,
    ends_at = v_ends,
    dress_code = nullif(btrim(p->>'dress_code'),''),
    is_booked = coalesce((p->>'is_booked')::boolean, false),
    personal_message = nullif(btrim(p->>'personal_message'),''),
    reminder_offsets = private.offsets_from(p->'reminder_offsets', d.reminder_offsets),
    is_surprise = v_surprise,
    reveal_mode = case when v_surprise then coalesce(nullif(p->>'reveal_mode',''), d.reveal_mode, 'on_accept') end,
    surprise_hints = case when v_surprise then private.jsonb_text_array(p->'surprise_hints') else '{}' end,
    status = v_new_status,
    proposed_starts_at = case when v_new_status = 'alternative_proposed' then proposed_starts_at end,
    proposed_ends_at   = case when v_new_status = 'alternative_proposed' then proposed_ends_at end,
    proposed_by        = case when v_new_status = 'alternative_proposed' then proposed_by end,
    proposal_message   = case when v_new_status = 'alternative_proposed' then proposal_message end,
    version = version + 1
  where id = p_id;

  insert into public.date_responses(date_id, user_id, response, message)
  values (p_id, v_uid, 'edit', case when v_material then 'material' end);

  v_partner := d.recipient_id;
  perform private.notify(v_partner, 'date_updated',
    case when d.status = 'approved' and v_material
      then private.name_of(v_uid) || ' ' || private.g(v_uid,'עדכן','עדכנה') || ' את הדייט – נדרש אישור מחדש'
      else private.name_of(v_uid) || ' ' || private.g(v_uid,'עדכן','עדכנה') || ' את פרטי הדייט' end,
    btrim(p->>'title') || ' · ' || private.fmt_when(v_starts),
    '/dates/' || p_id, p_id, v_uid);
end $$;

create or replace function public.respond_to_date(p_id uuid, p_response text,
  p_starts timestamptz default null, p_ends timestamptz default null, p_message text default null)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  d public.dates;
  v_awaiting uuid;
  v_other uuid;
  v_name text;
  v_msg text := nullif(btrim(coalesce(p_message,'')), '');
begin
  select * into d from public.dates where id = p_id and couple_id = public.my_couple_id() for update;
  if not found then raise exception 'not_found'; end if;
  if v_uid not in (d.created_by, d.recipient_id) then raise exception 'not_authorized'; end if;
  if v_msg is not null and char_length(v_msg) > 500 then raise exception 'message_too_long'; end if;

  v_awaiting := case d.status
    when 'pending' then d.recipient_id
    when 'alternative_proposed' then case when d.proposed_by = d.recipient_id then d.created_by else d.recipient_id end
  end;
  v_other := case when v_uid = d.created_by then d.recipient_id else d.created_by end;
  v_name := private.name_of(v_uid);

  if p_response = 'accept' then
    if v_awaiting is distinct from v_uid then raise exception 'not_your_turn' using hint = 'אין כרגע הזמנה שממתינה לאישור שלך'; end if;
    update public.dates set
      starts_at = case when status = 'alternative_proposed' then proposed_starts_at else starts_at end,
      ends_at   = case when status = 'alternative_proposed' then proposed_ends_at else ends_at end,
      status = 'approved',
      approved_at = coalesce(approved_at, now()),
      proposed_starts_at = null, proposed_ends_at = null, proposed_by = null, proposal_message = null
    where id = p_id
    returning * into d;
    if d.starts_at < now() then
      raise exception 'date_passed' using hint = 'המועד כבר עבר, הציעו מועד חדש';
    end if;
    perform private.notify(v_other, 'date_accepted',
      v_name || ' ' || private.g(v_uid,'אישר','אישרה') || ' את הדייט! ❤️',
      d.title || ' · ' || private.fmt_when(d.starts_at), '/dates/' || p_id, p_id, v_uid);
    if d.is_surprise and d.reveal_mode = 'on_accept' and d.reveal_notified_at is null then
      update public.dates set reveal_notified_at = now() where id = p_id;
      if v_uid <> d.recipient_id then
        perform private.notify(d.recipient_id, 'surprise_revealed', 'ההפתעה נחשפה! 🎁',
          'אפשר לראות עכשיו את כל הפרטים של "' || d.title || '"', '/dates/' || p_id, p_id, d.created_by);
      end if;
    end if;

  elsif p_response = 'alternative' then
    if d.status in ('pending','alternative_proposed') then
      if v_awaiting is distinct from v_uid then raise exception 'not_your_turn'; end if;
    elsif d.status <> 'approved' then
      raise exception 'not_editable';
    end if;
    if p_starts is null or p_starts < now() then raise exception 'invalid_start' using hint = 'המועד החדש חייב להיות בעתיד'; end if;
    if p_ends is not null and p_ends <= p_starts then raise exception 'invalid_end'; end if;
    update public.dates set status = 'alternative_proposed', proposed_starts_at = p_starts,
      proposed_ends_at = p_ends, proposed_by = v_uid, proposal_message = v_msg
    where id = p_id;
    perform private.notify(v_other, 'date_alternative',
      v_name || ' ' || private.g(v_uid,'מציע','מציעה') || ' מועד אחר לדייט',
      d.title || ' · ' || private.fmt_when(p_starts), '/dates/' || p_id, p_id, v_uid);

  elsif p_response = 'decline' then
    if v_awaiting is distinct from v_uid then raise exception 'not_your_turn'; end if;
    update public.dates set status = 'declined' where id = p_id;
    perform private.notify(v_other, 'date_declined',
      v_name || ': הפעם לא מסתדר',
      coalesce(v_msg, d.title), '/dates/' || p_id, p_id, v_uid);
  else
    raise exception 'invalid_response';
  end if;

  insert into public.date_responses(date_id, user_id, response, proposed_starts_at, proposed_ends_at, message)
  values (p_id, v_uid, p_response,
          case when p_response = 'alternative' then p_starts end,
          case when p_response = 'alternative' then p_ends end, v_msg);
  return (select status from public.dates where id = p_id);
end $$;

create or replace function public.cancel_date(p_id uuid, p_message text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); d public.dates; v_other uuid;
begin
  select * into d from public.dates where id = p_id and couple_id = public.my_couple_id() for update;
  if not found then raise exception 'not_found'; end if;
  if v_uid not in (d.created_by, d.recipient_id) then raise exception 'not_authorized'; end if;
  if d.status in ('cancelled','completed','declined') then raise exception 'not_editable'; end if;
  update public.dates set status = 'cancelled', cancelled_by = v_uid where id = p_id;
  insert into public.date_responses(date_id, user_id, response, message)
  values (p_id, v_uid, 'cancel', nullif(btrim(coalesce(p_message,'')),''));
  v_other := case when v_uid = d.created_by then d.recipient_id else d.created_by end;
  perform private.notify(v_other, 'date_cancelled',
    private.name_of(v_uid) || ' ' || private.g(v_uid,'ביטל','ביטלה') || ' את הדייט',
    d.title || coalesce(' · ' || nullif(btrim(coalesce(p_message,'')),''), ''), '/dates/' || p_id, p_id, v_uid);
end $$;

create or replace function public.reveal_surprise(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); d public.dates;
begin
  select * into d from public.dates where id = p_id and couple_id = public.my_couple_id() for update;
  if not found then raise exception 'not_found'; end if;
  if d.created_by <> v_uid or not d.is_surprise then raise exception 'not_authorized'; end if;
  if d.revealed_manually_at is not null then return; end if;
  update public.dates set revealed_manually_at = now(), reveal_notified_at = coalesce(reveal_notified_at, now())
  where id = p_id;
  if d.reveal_notified_at is null then
    perform private.notify(d.recipient_id, 'surprise_revealed', 'ההפתעה נחשפה! 🎁',
      private.name_of(v_uid) || ' ' || private.g(v_uid,'חשף','חשפה') || ' את פרטי "' || d.title || '"',
      '/dates/' || p_id, p_id, v_uid);
  end if;
end $$;

create or replace function public.complete_date(p_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); d public.dates;
begin
  select * into d from public.dates where id = p_id and couple_id = public.my_couple_id() for update;
  if not found then raise exception 'not_found'; end if;
  if v_uid not in (d.created_by, d.recipient_id) then raise exception 'not_authorized'; end if;
  if d.status <> 'approved' then raise exception 'not_editable' using hint = 'רק דייט מאושר יכול להיות מסומן כהתקיים'; end if;
  if d.starts_at > now() then raise exception 'not_started' using hint = 'הדייט עוד לא התחיל'; end if;
  update public.dates set status = 'completed' where id = p_id;
end $$;

create or replace function public.ensure_memory(p_date uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid; d public.dates;
begin
  select * into d from public.dates where id = p_date and couple_id = public.my_couple_id();
  if not found then raise exception 'not_found'; end if;
  if d.status <> 'completed' then raise exception 'not_completed' using hint = 'אפשר ליצור זיכרון רק אחרי שהדייט התקיים'; end if;
  insert into public.memories(couple_id, date_id, created_by) values (d.couple_id, d.id, auth.uid())
  on conflict (date_id) do nothing;
  select id into v_id from public.memories where date_id = p_date;
  return v_id;
end $$;

-- ───────────────────────── reminders ─────────────────────────
create or replace function private.rebuild_reminders(p_date uuid)
returns void language plpgsql security definer set search_path = public as $$
declare d public.dates; u uuid; o int; v_end timestamptz; v_reveal timestamptz;
begin
  select * into d from public.dates where id = p_date;
  if not found then return; end if;
  if d.status = 'completed' then
    delete from public.reminders where date_id = p_date and sent_at is null and kind <> 'review';
    return;
  end if;
  delete from public.reminders where date_id = p_date and sent_at is null;
  if d.status <> 'approved' then return; end if;

  v_end := coalesce(d.ends_at, d.starts_at + interval '3 hours') + interval '30 minutes';
  foreach u in array array[d.created_by, d.recipient_id] loop
    foreach o in array d.reminder_offsets loop
      if d.starts_at - make_interval(mins => o) > now() then
        insert into public.reminders(date_id, user_id, kind, offset_minutes, remind_at)
        values (p_date, u, 'offset', o, d.starts_at - make_interval(mins => o))
        on conflict do nothing;
      end if;
    end loop;
    if d.starts_at > now() then
      insert into public.reminders(date_id, user_id, kind, remind_at)
      values (p_date, u, 'start', d.starts_at) on conflict do nothing;
    end if;
    insert into public.reminders(date_id, user_id, kind, remind_at)
    values (p_date, u, 'review', v_end) on conflict do nothing;
  end loop;

  if d.is_surprise and d.reveal_notified_at is null
     and d.reveal_mode in ('day_before','3h_before','1h_before','at_start') then
    v_reveal := private.date_reveal_at(d.reveal_mode, d.starts_at, d.approved_at, d.revealed_manually_at);
    insert into public.reminders(date_id, user_id, kind, remind_at)
    values (p_date, d.recipient_id, 'reveal', greatest(v_reveal, now()))
    on conflict do nothing;
  end if;
end $$;

create or replace function private.on_date_changed()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT'
     or new.status is distinct from old.status
     or new.starts_at is distinct from old.starts_at
     or new.ends_at is distinct from old.ends_at
     or new.reminder_offsets is distinct from old.reminder_offsets
     or new.reveal_mode is distinct from old.reveal_mode
     or new.is_surprise is distinct from old.is_surprise then
    perform private.rebuild_reminders(new.id);
  end if;
  if tg_op = 'UPDATE' and new.status = 'completed' and old.status <> 'completed' then
    update public.places set visited = true
    where id = (select place_id from public.date_private_details where date_id = new.id);
  end if;
  return null;
end $$;
create trigger dates_after_change after insert or update on public.dates
  for each row execute function private.on_date_changed();

-- Called every minute by pg_cron
create or replace function private.process_due()
returns int language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; v_type text; v_title text; v_body text; v_link text;
begin
  update public.dates set status = 'completed'
  where status = 'approved' and coalesce(ends_at, starts_at + interval '3 hours') < now();

  for r in
    select rm.id, rm.kind, rm.user_id, rm.offset_minutes, rm.remind_at, rm.date_id,
           d.title, d.status as d_status, d.reveal_notified_at
    from public.reminders rm
    join public.dates d on d.id = rm.date_id
    where rm.sent_at is null and rm.remind_at <= now()
    order by rm.remind_at
    limit 200
    for update of rm skip locked
  loop
    if r.remind_at < now() - interval '6 hours'
       or (r.kind = 'review' and r.d_status not in ('approved','completed'))
       or (r.kind <> 'review' and r.d_status <> 'approved')
       or (r.kind = 'reveal' and r.reveal_notified_at is not null) then
      update public.reminders set sent_at = now() where id = r.id;   -- skipped
      continue;
    end if;

    v_link := '/dates/' || r.date_id;
    if r.kind = 'offset' then
      v_type := 'reminder'; v_title := 'תזכורת: ' || r.title; v_body := 'הדייט מתחיל ' || private.fmt_offset(r.offset_minutes);
    elsif r.kind = 'start' then
      v_type := 'date_start'; v_title := 'הגיע הזמן לדייט! ❤️'; v_body := r.title;
    elsif r.kind = 'review' then
      v_type := 'review_request'; v_title := 'איך היה? ⭐'; v_body := 'דרגו את "' || r.title || '" והוסיפו תמונות לזיכרונות';
      v_link := '/memories/' || r.date_id;
    else
      v_type := 'surprise_revealed'; v_title := 'ההפתעה נחשפה! 🎁'; v_body := 'אפשר לראות עכשיו את פרטי "' || r.title || '"';
      update public.dates set reveal_notified_at = now() where id = r.date_id;
    end if;

    perform private.notify(r.user_id, v_type, v_title, v_body, v_link, r.date_id, null);
    update public.reminders set sent_at = now() where id = r.id;
    n := n + 1;
  end loop;

  delete from public.notification_queue
  where status in ('sent','skipped','failed') and created_at < now() - interval '14 days';
  return n;
end $$;

-- ───────────────────────── chat / comments / places triggers ─────────────────────────
create or replace function private.on_message()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_partner uuid; v_body text;
begin
  select user_id into v_partner from public.couple_members where couple_id = new.couple_id and user_id <> new.sender_id;
  if v_partner is null then return null; end if;
  v_body := case
    when coalesce(btrim(new.body),'') <> '' then left(new.body, 120)
    when new.image_path is not null then '📷 תמונה'
    when new.shared_date_id is not null then 'שיתוף דייט'
    else 'שיתוף מקום' end;
  perform private.notify(v_partner, 'message',
    private.name_of(new.sender_id) || ' ' || private.g(new.sender_id,'שלח','שלחה') || ' לך הודעה 💬',
    v_body, '/chat', null, new.sender_id);
  return null;
end $$;
create trigger messages_notify after insert on public.messages
  for each row execute function private.on_message();

create or replace function private.on_message_edit()
returns trigger language plpgsql as $$
begin
  if new.body is distinct from old.body then new.edited_at := now(); end if;
  return new;
end $$;
create trigger messages_edit before update on public.messages
  for each row execute function private.on_message_edit();

create or replace function public.mark_messages_read()
returns int language sql security definer set search_path = public as $$
  with u as (
    update public.messages set read_at = now()
    where couple_id = public.my_couple_id() and sender_id <> auth.uid() and read_at is null
    returning 1)
  select count(*)::int from u
$$;

create or replace function private.on_date_comment()
returns trigger language plpgsql security definer set search_path = public as $$
declare d public.dates; v_other uuid;
begin
  select * into d from public.dates where id = new.date_id;
  v_other := case when new.user_id = d.created_by then d.recipient_id else d.created_by end;
  perform private.notify(v_other, 'date_comment',
    private.name_of(new.user_id) || ' ' || private.g(new.user_id,'הגיב','הגיבה') || ' על "' || d.title || '"',
    left(new.body, 120), '/dates/' || new.date_id, new.date_id, new.user_id);
  return null;
end $$;
create trigger date_comments_notify after insert on public.date_comments
  for each row execute function private.on_date_comment();

create or replace function private.on_place_added()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_partner uuid;
begin
  select user_id into v_partner from public.couple_members where couple_id = new.couple_id and user_id <> new.added_by;
  if v_partner is not null then
    perform private.notify(v_partner, 'place_added',
      private.name_of(new.added_by) || ' ' || private.g(new.added_by,'הוסיף','הוסיפה') || ' מקום חדש 📍',
      new.name || coalesce(' · ' || new.city, ''), '/places?id=' || new.id, null, new.added_by);
  end if;
  return null;
end $$;
create trigger places_notify after insert on public.places
  for each row execute function private.on_place_added();

-- ───────────────────────── matches ─────────────────────────
create or replace function private.on_vote()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_match uuid; v_place text; m uuid;
begin
  if new.vote <> 'yes' then return null; end if;
  if not exists (select 1 from public.place_votes
                 where place_id = new.place_id and user_id <> new.user_id and vote = 'yes') then
    return null;
  end if;
  insert into public.matches(couple_id, place_id) values (new.couple_id, new.place_id)
  on conflict (couple_id, place_id) do nothing
  returning id into v_match;
  if v_match is null then return null; end if;   -- already matched → no duplicate notifications
  select name into v_place from public.places where id = new.place_id;
  for m in select user_id from public.couple_members where couple_id = new.couple_id loop
    perform private.notify(m, 'match', 'יש התאמה! 💞', 'שניכם רוצים ללכת ל' || v_place,
      '/match?matched=' || new.place_id, null, new.user_id);
  end loop;
  return null;
end $$;
create trigger place_votes_match after insert or update of vote on public.place_votes
  for each row execute function private.on_vote();

-- Places the current user hasn't voted on yet (for the swipe deck)
create or replace function public.places_to_vote()
returns setof public.places language sql stable security definer set search_path = public as $$
  select p.* from public.places p
  where p.couple_id = public.my_couple_id()
    and not exists (select 1 from public.place_votes v where v.place_id = p.id and v.user_id = auth.uid())
  order by p.created_at desc
$$;

-- ───────────────────────── stats ─────────────────────────
create or replace function public.couple_stats()
returns jsonb language sql stable security definer set search_path = public as $$
  with v as (select * from public.visible_dates() where status = 'completed'),
  loc as (select now() at time zone 'Asia/Jerusalem' as n)
  select jsonb_build_object(
    'total_dates', (select count(*) from v),
    'distinct_restaurants', (select count(distinct coalesce(place_id::text, lower(btrim(place_name))))
                             from v where activity_type = 'restaurant'
                               and coalesce(place_id::text, place_name) is not null),
    'favorite_activity', (select activity_type from v where activity_type is not null
                          group by activity_type order by count(*) desc, activity_type limit 1),
    'top_restaurant', (select jsonb_build_object('name', v.place_name, 'avg', round(avg(r.rating)::numeric, 1))
                       from v join public.reviews r on r.date_id = v.id
                       where v.activity_type = 'restaurant' and v.place_name is not null
                       group by v.place_name order by avg(r.rating) desc, count(*) desc limit 1),
    'initiated', coalesce((select jsonb_object_agg(created_by::text, c)
                           from (select created_by, count(*) c from v group by created_by) x), '{}'::jsonb),
    'matches', (select count(*) from public.matches where couple_id = public.my_couple_id()),
    'this_month', (select count(*) from v, loc
                   where date_trunc('month', v.starts_at at time zone 'Asia/Jerusalem') = date_trunc('month', loc.n)),
    'this_year', (select count(*) from v, loc
                  where date_trunc('year', v.starts_at at time zone 'Asia/Jerusalem') = date_trunc('year', loc.n))
  )
$$;

-- ───────────────────────── function grants ─────────────────────────
revoke all on all functions in schema private from public, anon, authenticated;
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.my_couple_id(), public.partner_id(), public.is_couple_member(uuid),
  public.visible_dates(uuid[]), public.can_read_date_image(text),
  public.create_date(jsonb), public.update_date(uuid, jsonb),
  public.respond_to_date(uuid, text, timestamptz, timestamptz, text),
  public.cancel_date(uuid, text), public.reveal_surprise(uuid), public.complete_date(uuid),
  public.ensure_memory(uuid), public.mark_messages_read(), public.mark_all_notifications_read(),
  public.places_to_vote(), public.couple_stats()
to authenticated;

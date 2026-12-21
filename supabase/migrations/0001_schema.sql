-- Just Us – 0001: schema
-- All timestamps are timestamptz (stored UTC). Display is Asia/Jerusalem in the client.

create extension if not exists pgcrypto;

-- ───────────────────────── profiles & couple ─────────────────────────
create table public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,
  username      text not null unique check (char_length(username) between 2 and 32),
  display_name  text not null check (char_length(display_name) between 1 and 40),
  gender        text not null default 'm' check (gender in ('m','f')),
  avatar_path   text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table public.couples (
  id          uuid primary key default gen_random_uuid(),
  name        text not null default 'Just Us',
  created_at  timestamptz not null default now()
);

create table public.couple_members (
  couple_id  uuid not null references public.couples(id) on delete cascade,
  user_id    uuid not null unique references public.profiles(id) on delete cascade,
  joined_at  timestamptz not null default now(),
  primary key (couple_id, user_id)
);

-- ───────────────────────── places & matching ─────────────────────────
create table public.places (
  id             uuid primary key default gen_random_uuid(),
  couple_id      uuid not null references public.couples(id) on delete cascade,
  name           text not null check (char_length(name) between 1 and 120),
  image_path     text,
  category       text not null default 'other' check (category in
                   ('asian','sushi','italian','meat','chef','cafe','breakfast','bar','spa','hotel','attraction','other')),
  city           text check (char_length(city) <= 60),
  address        text check (char_length(address) <= 200),
  price_range    smallint check (price_range between 1 and 4),
  maps_url       text check (maps_url ~* '^https?://'),
  instagram_url  text check (instagram_url ~* '^https?://'),
  menu_url       text check (menu_url ~* '^https?://'),
  website_url    text check (website_url ~* '^https?://'),
  notes          text check (char_length(notes) <= 1000),
  added_by       uuid not null references public.profiles(id),
  visited        boolean not null default false,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index places_couple_idx on public.places(couple_id, created_at desc);

create table public.place_votes (
  place_id    uuid not null references public.places(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  couple_id   uuid not null references public.couples(id) on delete cascade,
  vote        text not null check (vote in ('yes','maybe','no')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  primary key (place_id, user_id)
);
create index place_votes_user_idx on public.place_votes(user_id);

create table public.matches (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null references public.couples(id) on delete cascade,
  place_id    uuid not null references public.places(id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (couple_id, place_id)
);

-- ───────────────────────── dates ─────────────────────────
create table public.dates (
  id                  uuid primary key default gen_random_uuid(),
  couple_id           uuid not null references public.couples(id) on delete cascade,
  created_by          uuid not null references public.profiles(id),
  recipient_id        uuid not null references public.profiles(id),
  client_request_id   uuid unique,                -- idempotency against double submit
  title               text not null check (char_length(title) between 1 and 120),
  starts_at           timestamptz not null,
  ends_at             timestamptz,
  dress_code          text check (char_length(dress_code) <= 120),
  is_booked           boolean not null default false,
  personal_message    text check (char_length(personal_message) <= 1000),
  reminder_offsets    int[] not null default '{1440,180}',
  is_surprise         boolean not null default false,
  reveal_mode         text check (reveal_mode in ('on_accept','day_before','3h_before','1h_before','at_start','manual')),
  revealed_manually_at timestamptz,
  surprise_hints      text[] not null default '{}',
  status              text not null default 'pending' check (status in
                        ('pending','approved','alternative_proposed','declined','cancelled','completed')),
  proposed_starts_at  timestamptz,
  proposed_ends_at    timestamptz,
  proposed_by         uuid references public.profiles(id),
  proposal_message    text check (char_length(proposal_message) <= 500),
  approved_at         timestamptz,
  reveal_notified_at  timestamptz,
  cancelled_by        uuid references public.profiles(id),
  version             int not null default 1,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at),
  check (created_by <> recipient_id),
  check (not is_surprise or reveal_mode is not null),
  check (cardinality(reminder_offsets) <= 8),
  check (cardinality(surprise_hints) <= 5)
);
create index dates_couple_start_idx on public.dates(couple_id, starts_at);
create index dates_status_idx on public.dates(status);

-- Secret / detail fields. Recipients never read this table directly; see visible_dates().
create table public.date_private_details (
  date_id        uuid primary key references public.dates(id) on delete cascade,
  couple_id      uuid not null references public.couples(id) on delete cascade,
  activity_type  text not null default 'other' check (activity_type in
                   ('restaurant','bar','movie','spa','hotel','show','escape_room','game','home','picnic','attraction','other')),
  place_id       uuid references public.places(id) on delete set null,
  place_name     text check (char_length(place_name) <= 120),
  address        text check (char_length(address) <= 200),
  image_path     text,
  maps_url       text check (maps_url ~* '^https?://'),
  menu_url       text check (menu_url ~* '^https?://'),
  website_url    text check (website_url ~* '^https?://'),
  budget         numeric(10,2) check (budget >= 0 and budget < 100000),
  hidden_fields  text[] not null default '{}'
                   check (hidden_fields <@ array['place_name','address','activity_type','image','budget']::text[])
);
create index date_private_place_idx on public.date_private_details(place_id);
create index date_private_image_idx on public.date_private_details(image_path);

create table public.date_responses (
  id                  uuid primary key default gen_random_uuid(),
  date_id             uuid not null references public.dates(id) on delete cascade,
  user_id             uuid not null references public.profiles(id),
  response            text not null check (response in ('accept','alternative','decline','cancel','edit')),
  proposed_starts_at  timestamptz,
  proposed_ends_at    timestamptz,
  message             text check (char_length(message) <= 500),
  created_at          timestamptz not null default now()
);
create index date_responses_date_idx on public.date_responses(date_id, created_at);

create table public.date_comments (
  id          uuid primary key default gen_random_uuid(),
  date_id     uuid not null references public.dates(id) on delete cascade,
  couple_id   uuid not null references public.couples(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) default auth.uid(),
  body        text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at  timestamptz not null default now()
);
create index date_comments_date_idx on public.date_comments(date_id, created_at);

create table public.reminders (
  id              uuid primary key default gen_random_uuid(),
  date_id         uuid not null references public.dates(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  kind            text not null check (kind in ('offset','start','review','reveal')),
  offset_minutes  int,
  remind_at       timestamptz not null,
  sent_at         timestamptz,
  created_at      timestamptz not null default now(),
  unique (date_id, user_id, kind, remind_at)
);
create index reminders_due_idx on public.reminders(remind_at) where sent_at is null;

-- ───────────────────────── notifications ─────────────────────────
create table public.notifications (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  couple_id   uuid not null references public.couples(id) on delete cascade,
  actor_id    uuid references public.profiles(id),
  type        text not null check (type in (
                'date_invite','date_accepted','date_declined','date_alternative','date_updated',
                'date_cancelled','message','date_comment','place_added','match','surprise_revealed',
                'date_start','review_request','reminder')),
  title       text not null,
  body        text,
  link        text,
  date_id     uuid references public.dates(id) on delete cascade,
  read_at     timestamptz,
  created_at  timestamptz not null default now()
);
create index notifications_user_idx on public.notifications(user_id, created_at desc);
create index notifications_unread_idx on public.notifications(user_id) where read_at is null;

create table public.notification_queue (
  id               uuid primary key default gen_random_uuid(),
  notification_id  uuid not null unique references public.notifications(id) on delete cascade,
  user_id          uuid not null references public.profiles(id) on delete cascade,
  status           text not null default 'pending' check (status in ('pending','processing','sent','failed','skipped')),
  attempts         int not null default 0,
  next_attempt_at  timestamptz not null default now(),
  last_error       text,
  processed_at     timestamptz,
  created_at       timestamptz not null default now()
);
create index notification_queue_pending_idx on public.notification_queue(next_attempt_at) where status in ('pending','processing');

create table public.push_subscriptions (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  endpoint       text not null unique check (endpoint ~* '^https://'),
  p256dh         text not null,
  auth           text not null,
  user_agent     text,
  failure_count  int not null default 0,
  created_at     timestamptz not null default now(),
  last_used_at   timestamptz
);
create index push_subscriptions_user_idx on public.push_subscriptions(user_id);

-- ───────────────────────── chat ─────────────────────────
create table public.messages (
  id               uuid primary key default gen_random_uuid(),
  couple_id        uuid not null references public.couples(id) on delete cascade,
  sender_id        uuid not null references public.profiles(id) default auth.uid(),
  body             text check (char_length(body) <= 4000),
  image_path       text,
  shared_date_id   uuid references public.dates(id) on delete set null,
  shared_place_id  uuid references public.places(id) on delete set null,
  read_at          timestamptz,
  edited_at        timestamptz,
  created_at       timestamptz not null default now(),
  check (coalesce(char_length(btrim(body)),0) > 0 or image_path is not null
         or shared_date_id is not null or shared_place_id is not null)
);
create index messages_couple_idx on public.messages(couple_id, created_at desc);

create table public.message_reactions (
  message_id  uuid not null references public.messages(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade default auth.uid(),
  couple_id   uuid not null references public.couples(id) on delete cascade,
  emoji       text not null default '❤️' check (char_length(emoji) <= 8),
  created_at  timestamptz not null default now(),
  primary key (message_id, user_id)
);

-- ───────────────────────── memories ─────────────────────────
create table public.reviews (
  id            uuid primary key default gen_random_uuid(),
  date_id       uuid not null references public.dates(id) on delete cascade,
  user_id       uuid not null references public.profiles(id) default auth.uid(),
  couple_id     uuid not null references public.couples(id) on delete cascade,
  rating        smallint not null check (rating between 1 and 5),
  food          smallint check (food between 1 and 5),
  atmosphere    smallint check (atmosphere between 1 and 5),
  service       smallint check (service between 1 and 5),
  experience    smallint check (experience between 1 and 5),
  notes         text check (char_length(notes) <= 2000),
  would_return  boolean,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (date_id, user_id)
);

create table public.memories (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null references public.couples(id) on delete cascade,
  date_id     uuid not null unique references public.dates(id) on delete cascade,
  created_by  uuid not null references public.profiles(id),
  created_at  timestamptz not null default now()
);

create table public.memory_photos (
  id           uuid primary key default gen_random_uuid(),
  memory_id    uuid not null references public.memories(id) on delete cascade,
  couple_id    uuid not null references public.couples(id) on delete cascade,
  uploaded_by  uuid not null references public.profiles(id) default auth.uid(),
  path         text not null,
  caption      text check (char_length(caption) <= 300),
  created_at   timestamptz not null default now()
);
create index memory_photos_memory_idx on public.memory_photos(memory_id, created_at);

create table public.wishlist (
  id            uuid primary key default gen_random_uuid(),
  couple_id     uuid not null references public.couples(id) on delete cascade,
  title         text not null check (char_length(title) between 1 and 120),
  category      text not null default 'together' check (category in ('restaurant','vacation','experience','activity','together')),
  notes         text check (char_length(notes) <= 1000),
  url           text check (url ~* '^https?://'),
  image_path    text,
  created_by    uuid not null references public.profiles(id) default auth.uid(),
  completed_at  timestamptz,
  completed_by  uuid references public.profiles(id),
  date_id       uuid references public.dates(id) on delete set null,
  created_at    timestamptz not null default now()
);

-- ───────────────────────── settings & extras ─────────────────────────
create table public.user_settings (
  user_id             uuid primary key references public.profiles(id) on delete cascade,
  theme               text not null default 'dark' check (theme in ('dark','light')),
  push_enabled        boolean not null default false,
  notification_types  jsonb not null default '{}'::jsonb,   -- {type: false} disables push for that type
  quiet_start         time,
  quiet_end           time,
  default_reminders   int[] not null default '{1440,180}',
  updated_at          timestamptz not null default now(),
  check (jsonb_typeof(notification_types) = 'object'),
  check (cardinality(default_reminders) <= 8)
);

create table public.couple_settings (
  couple_id          uuid primary key references public.couples(id) on delete cascade,
  together_since     date,
  couple_photo_path  text,
  updated_by         uuid references public.profiles(id),
  updated_at         timestamptz not null default now()
);

create table public.special_events (
  id                uuid primary key default gen_random_uuid(),
  couple_id         uuid not null references public.couples(id) on delete cascade,
  title             text not null check (char_length(title) between 1 and 120),
  kind              text not null default 'special' check (kind in ('birthday','anniversary','special')),
  event_date        date not null,
  recurring_yearly  boolean not null default true,
  notes             text check (char_length(notes) <= 500),
  created_by        uuid not null references public.profiles(id) default auth.uid(),
  created_at        timestamptz not null default now()
);

create table public.custom_questions (
  id          uuid primary key default gen_random_uuid(),
  couple_id   uuid not null references public.couples(id) on delete cascade,
  game        text not null check (game in ('deep','who_knows','funny','challenge','truth','dare','task')),
  text        text not null check (char_length(btrim(text)) between 2 and 300),
  created_by  uuid not null references public.profiles(id) default auth.uid(),
  created_at  timestamptz not null default now()
);

-- Private schema for server-only config (not exposed through PostgREST).
create schema if not exists private;
create table private.app_config (
  key    text primary key,
  value  text not null
);

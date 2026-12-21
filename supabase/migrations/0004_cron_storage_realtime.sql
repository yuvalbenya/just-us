-- Just Us – 0004: push queue RPC, pg_cron + pg_net, storage buckets & policies, realtime

-- ───────────────────────── push queue (service role only) ─────────────────────────
create or replace function public.claim_push_batch(p_limit int default 50)
returns table (queue_id uuid, user_id uuid, attempts int, notification_id uuid,
               type text, title text, body text, link text, unread int)
language sql security definer set search_path = public as $$
  with c as (
    select q.id from public.notification_queue q
    where (q.status = 'pending' and q.next_attempt_at <= now())
       or (q.status = 'processing' and q.processed_at < now() - interval '5 minutes')
    order by q.created_at
    limit greatest(1, least(p_limit, 200))
    for update skip locked
  ), u as (
    update public.notification_queue q
    set status = 'processing', attempts = q.attempts + 1, processed_at = now()
    from c where q.id = c.id
    returning q.id, q.user_id, q.attempts, q.notification_id
  )
  select u.id, u.user_id, u.attempts, n.id, n.type, n.title, n.body, n.link,
    (select count(*)::int from public.notifications x where x.user_id = u.user_id and x.read_at is null)
  from u join public.notifications n on n.id = u.notification_id
$$;
revoke all on function public.claim_push_batch(int) from public, anon, authenticated;
grant execute on function public.claim_push_batch(int) to service_role;

-- ───────────────────────── cron ─────────────────────────
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- private.app_config must contain:
--   push_dispatch_url  → https://<your-site>.netlify.app/.netlify/functions/push-dispatch
--   cron_secret        → same value as CRON_SECRET in Netlify env
create or replace function private.cron_tick()
returns void language plpgsql security definer set search_path = public as $$
declare v_url text; v_secret text;
begin
  perform private.process_due();
  select value into v_url from private.app_config where key = 'push_dispatch_url';
  select value into v_secret from private.app_config where key = 'cron_secret';
  if v_url is null or v_secret is null then return; end if;
  if exists (select 1 from public.notification_queue
             where (status = 'pending' and next_attempt_at <= now())
                or (status = 'processing' and processed_at < now() - interval '5 minutes')) then
    perform net.http_post(
      url := v_url,
      body := '{}'::jsonb,
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
      timeout_milliseconds := 10000);
  end if;
end $$;
revoke all on function private.cron_tick() from public, anon, authenticated;

select cron.schedule('just-us-tick', '* * * * *', $cron$select private.cron_tick()$cron$);

-- ───────────────────────── storage ─────────────────────────
-- Path convention for every bucket: <couple_id>/<user_id>/<file>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars',  'avatars',  false, 5242880,  array['image/jpeg','image/png','image/webp']),
  ('places',   'places',   false, 5242880,  array['image/jpeg','image/png','image/webp']),
  ('dates',    'dates',    false, 5242880,  array['image/jpeg','image/png','image/webp']),
  ('chat',     'chat',     false, 8388608,  array['image/jpeg','image/png','image/webp','image/gif']),
  ('memories', 'memories', false, 8388608,  array['image/jpeg','image/png','image/webp']),
  ('wishlist', 'wishlist', false, 5242880,  array['image/jpeg','image/png','image/webp']),
  ('couple',   'couple',   false, 5242880,  array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "just_us read shared" on storage.objects for select to authenticated
  using (bucket_id in ('avatars','places','chat','memories','wishlist','couple')
         and (storage.foldername(name))[1] = public.my_couple_id()::text);

create policy "just_us read date images" on storage.objects for select to authenticated
  using (bucket_id = 'dates' and public.can_read_date_image(name));

create policy "just_us upload" on storage.objects for insert to authenticated
  with check (bucket_id in ('avatars','places','dates','chat','memories','wishlist','couple')
              and (storage.foldername(name))[1] = public.my_couple_id()::text
              and (storage.foldername(name))[2] = auth.uid()::text);

create policy "just_us update own" on storage.objects for update to authenticated
  using (bucket_id in ('avatars','places','dates','chat','memories','wishlist','couple')
         and (storage.foldername(name))[2] = auth.uid()::text);

create policy "just_us delete own" on storage.objects for delete to authenticated
  using (bucket_id in ('avatars','places','dates','chat','memories','wishlist','couple')
         and (storage.foldername(name))[1] = public.my_couple_id()::text
         and (storage.foldername(name))[2] = auth.uid()::text);

-- ───────────────────────── realtime ─────────────────────────
-- date_private_details, place_votes and notification_queue are intentionally NOT published.
alter publication supabase_realtime add table
  public.notifications, public.messages, public.message_reactions, public.dates,
  public.date_comments, public.places, public.matches, public.reviews, public.memory_photos;

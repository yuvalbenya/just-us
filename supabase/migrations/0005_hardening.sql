-- Just Us – 0005: hardening (Supabase advisor fixes)
alter function private.fmt_when(timestamptz) set search_path = pg_catalog;
alter function private.fmt_offset(int) set search_path = pg_catalog;
alter function private.jsonb_text_array(jsonb) set search_path = pg_catalog;
alter function private.enforce_two_members() set search_path = public;
alter function private.touch_updated_at() set search_path = pg_catalog;
alter function private.date_reveal_at(text, timestamptz, timestamptz, timestamptz) set search_path = pg_catalog;
alter function private.offsets_from(jsonb, int[]) set search_path = pg_catalog;
alter function private.on_message_edit() set search_path = pg_catalog;
-- service-only queue table: explicit deny-all policy (service_role bypasses RLS)
create policy queue_no_client_access on public.notification_queue for all to authenticated using (false) with check (false);

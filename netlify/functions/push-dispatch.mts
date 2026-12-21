/**
 * push-dispatch – sends queued Web Push notifications (VAPID).
 * Called by:  1) pg_cron every minute (header x-cron-secret)
 *             2) the app right after an action (Authorization: Bearer <user JWT>) for instant delivery
 * Uses the service role key ONLY here, on the server.
 */
import { createClient } from '@supabase/supabase-js'
import * as webpush from 'web-push'

const env = (k: string) => {
  const v = process.env[k]
  if (!v) throw new Error(`Missing env ${k}`)
  return v
}

interface QueueRow {
  queue_id: string; user_id: string; attempts: number; notification_id: string
  type: string; title: string; body: string | null; link: string | null; unread: number
}

const MAX_ATTEMPTS = 5

export default async (req: Request) => {
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405 })

  let admin
  try {
    webpush.setVapidDetails(env('VAPID_SUBJECT'), env('VAPID_PUBLIC_KEY'), env('VAPID_PRIVATE_KEY'))
    admin = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } })
  } catch (e) {
    console.error(e)
    return new Response('Server not configured', { status: 500 })
  }

  // ── authorize caller ──
  const cronSecret = req.headers.get('x-cron-secret')
  let authorized = false
  if (cronSecret && process.env.CRON_SECRET && timingSafeEqual(cronSecret, process.env.CRON_SECRET)) authorized = true
  else {
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
    if (token) {
      const { data } = await admin.auth.getUser(token)
      if (data.user) {
        const { data: member } = await admin.from('couple_members').select('user_id').eq('user_id', data.user.id).maybeSingle()
        authorized = Boolean(member)
      }
    }
  }
  if (!authorized) return new Response('Unauthorized', { status: 401 })

  // ── process queue ──
  let sent = 0, failed = 0, skipped = 0
  for (let round = 0; round < 3; round++) {
    const { data, error } = await admin.rpc('claim_push_batch', { p_limit: 50 })
    if (error) { console.error('claim error', error); return new Response('Queue error', { status: 500 }) }
    const rows = (data ?? []) as QueueRow[]
    if (!rows.length) break

    const userIds = [...new Set(rows.map((r) => r.user_id))]
    const { data: subs } = await admin.from('push_subscriptions').select('id, user_id, endpoint, p256dh, auth').in('user_id', userIds)

    await Promise.all(rows.map(async (row) => {
      const mine = (subs ?? []).filter((s) => s.user_id === row.user_id)
      if (!mine.length) {
        await admin.from('notification_queue').update({ status: 'skipped', last_error: 'no subscriptions' }).eq('id', row.queue_id)
        skipped++
        return
      }
      const payload = JSON.stringify({
        title: row.title, body: row.body ?? '', url: row.link ?? '/', badge: row.unread,
        tag: row.type === 'message' ? 'chat' : row.notification_id,
      })
      let ok = 0
      let lastErr = ''
      for (const s of mine) {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60 * 60 * 24, urgency: 'high' })
          ok++
          await admin.from('push_subscriptions').update({ last_used_at: new Date().toISOString(), failure_count: 0 }).eq('id', s.id)
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode
          lastErr = `${code ?? ''} ${(e as Error).message}`.slice(0, 300)
          if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('id', s.id) // expired device
          else await admin.from('push_subscriptions').update({ failure_count: 1 }).eq('id', s.id)
        }
      }
      if (ok > 0) {
        await admin.from('notification_queue').update({ status: 'sent', last_error: null }).eq('id', row.queue_id)
        sent++
      } else if (row.attempts >= MAX_ATTEMPTS) {
        await admin.from('notification_queue').update({ status: 'failed', last_error: lastErr }).eq('id', row.queue_id)
        failed++
      } else {
        const backoffMin = row.attempts * row.attempts // 1, 4, 9, 16 minutes
        await admin.from('notification_queue').update({
          status: 'pending', last_error: lastErr, next_attempt_at: new Date(Date.now() + backoffMin * 60_000).toISOString(),
        }).eq('id', row.queue_id)
        failed++
      }
    }))
  }

  return Response.json({ sent, failed, skipped })
}

function timingSafeEqual(a: string, b: string) {
  if (a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}

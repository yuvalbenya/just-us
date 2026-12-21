import { supabase } from './supabase'

const VAPID = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined

export const pushSupported = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

export const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true

function b64ToUint8(b64: string) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

export async function currentSubscription() {
  if (!pushSupported()) return null
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

/** Real, active state: permission granted AND a live subscription on this device. */
export async function pushIsActive() {
  if (!pushSupported() || Notification.permission !== 'granted') return false
  return Boolean(await currentSubscription())
}

export async function enablePush(userId: string) {
  if (!pushSupported()) throw new Error('הדפדפן הזה לא תומך בהתראות Push')
  if (!VAPID) throw new Error('חסר מפתח VAPID בהגדרות האתר')
  if (isIos() && !isStandalone()) throw new Error('באייפון צריך קודם להוסיף את Just Us למסך הבית ולפתוח משם')
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw new Error('ההרשאה להתראות לא אושרה')
  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(VAPID) })
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } }
  // Replace any previous row for this endpoint owned by me
  await supabase.from('push_subscriptions').delete().eq('endpoint', json.endpoint)
  const { error } = await supabase.from('push_subscriptions').insert({
    user_id: userId, endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth, user_agent: navigator.userAgent.slice(0, 200),
  })
  if (error && !String(error.message).includes('duplicate')) throw error
  if (error) {
    // Endpoint registered to the other user on this shared device → re-subscribe with a fresh endpoint
    await sub.unsubscribe()
    return enablePush(userId)
  }
  await supabase.from('user_settings').update({ push_enabled: true }).eq('user_id', userId)
}

export async function disablePushOnThisDevice() {
  const sub = await currentSubscription()
  if (sub) {
    await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
    await sub.unsubscribe().catch(() => {})
  }
}

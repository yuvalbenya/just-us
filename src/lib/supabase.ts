import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string

export const supabaseConfigured = Boolean(url && anon)

const REMEMBER_KEY = 'justus-remember'

/** "Stay signed in": tokens live in localStorage, otherwise only for this browser session. Passwords are never stored. */
const authStorage = {
  getItem: (k: string) => (localStorage.getItem(REMEMBER_KEY) === '0' ? sessionStorage : localStorage).getItem(k),
  setItem: (k: string, v: string) => (localStorage.getItem(REMEMBER_KEY) === '0' ? sessionStorage : localStorage).setItem(k, v),
  removeItem: (k: string) => {
    localStorage.removeItem(k)
    sessionStorage.removeItem(k)
  },
}

export function setRemember(remember: boolean) {
  localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0')
}

export const supabase = createClient(url || 'http://localhost', anon || 'missing', {
  auth: { persistSession: true, autoRefreshToken: true, storage: authStorage, storageKey: 'justus-auth' },
  realtime: { params: { eventsPerSecond: 5 } },
})

export const USERS = {
  yuval: {
    key: 'yuval' as const,
    name: 'יובל',
    email: (import.meta.env.VITE_YUVAL_EMAIL as string) || 'yuval@justus.local',
  },
  shani: {
    key: 'shani' as const,
    name: 'שני',
    email: (import.meta.env.VITE_SHANI_EMAIL as string) || 'shani@justus.local',
  },
}
export type UserKey = keyof typeof USERS

/** Fire-and-forget: ask the Netlify function to deliver queued pushes right now (cron is the fallback). */
export async function kickPush() {
  try {
    const { data } = await supabase.auth.getSession()
    const token = data.session?.access_token
    if (!token) return
    void fetch('/api/push-dispatch', { method: 'POST', headers: { Authorization: `Bearer ${token}` }, keepalive: true }).catch(() => {})
  } catch {
    /* ignore */
  }
}

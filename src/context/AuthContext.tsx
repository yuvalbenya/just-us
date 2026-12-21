import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import type { CoupleSettings, Profile, UserSettings } from '../lib/types'
import { clearSignedCache } from '../lib/storage'
import { disablePushOnThisDevice } from '../lib/push'

interface AuthCtx {
  session: Session | null
  loading: boolean
  me: Profile | null
  partner: Profile | null
  coupleId: string | null
  settings: UserSettings | null
  coupleSettings: CoupleSettings | null
  profileOf: (id: string | null | undefined) => Profile | null
  reload: () => Promise<void>
  updateSettings: (patch: Partial<UserSettings>) => Promise<void>
  updateCoupleSettings: (patch: Partial<CoupleSettings>) => Promise<void>
  signOut: () => Promise<void>
}

const Ctx = createContext<AuthCtx | null>(null)

export function applyTheme(theme: 'dark' | 'light') {
  const root = document.documentElement
  root.classList.toggle('dark', theme === 'dark')
  root.classList.toggle('light', theme === 'light')
  localStorage.setItem('justus-theme', theme)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#21191D' : '#FFF4ED')
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)
  const [me, setMe] = useState<Profile | null>(null)
  const [partner, setPartner] = useState<Profile | null>(null)
  const [coupleId, setCoupleId] = useState<string | null>(null)
  const [settings, setSettings] = useState<UserSettings | null>(null)
  const [coupleSettings, setCoupleSettings] = useState<CoupleSettings | null>(null)

  const load = useCallback(async (s: Session | null) => {
    if (!s) {
      setMe(null); setPartner(null); setCoupleId(null); setSettings(null); setCoupleSettings(null)
      setLoading(false)
      return
    }
    const uid = s.user.id
    const [profiles, member, us] = await Promise.all([
      supabase.from('profiles').select('id, username, display_name, gender, avatar_path'),
      supabase.from('couple_members').select('couple_id').eq('user_id', uid).maybeSingle(),
      supabase.from('user_settings').select('*').eq('user_id', uid).maybeSingle(),
    ])
    const list = (profiles.data ?? []) as Profile[]
    setMe(list.find((p) => p.id === uid) ?? null)
    setPartner(list.find((p) => p.id !== uid) ?? null)
    const cid = member.data?.couple_id ?? null
    setCoupleId(cid)
    const st = us.data as UserSettings | null
    setSettings(st)
    if (st) applyTheme(st.theme)
    if (cid) {
      const { data } = await supabase.from('couple_settings').select('*').eq('couple_id', cid).maybeSingle()
      setCoupleSettings(data as CoupleSettings | null)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      void load(data.session)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s)
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'USER_UPDATED') void load(s)
    })
    return () => sub.subscription.unsubscribe()
  }, [load])

  const profileOf = useCallback(
    (id: string | null | undefined) => (id ? (me?.id === id ? me : partner?.id === id ? partner : null) : null),
    [me, partner],
  )

  const updateSettings = useCallback(async (patch: Partial<UserSettings>) => {
    if (!session) return
    const { data, error } = await supabase.from('user_settings').update(patch).eq('user_id', session.user.id).select().single()
    if (error) throw error
    setSettings(data as UserSettings)
    if (patch.theme) applyTheme(patch.theme)
  }, [session])

  const updateCoupleSettings = useCallback(async (patch: Partial<CoupleSettings>) => {
    if (!coupleId || !session) return
    const { data, error } = await supabase
      .from('couple_settings')
      .upsert({ couple_id: coupleId, ...patch, updated_by: session.user.id })
      .select()
      .single()
    if (error) throw error
    setCoupleSettings(data as CoupleSettings)
  }, [coupleId, session])

  const signOut = useCallback(async () => {
    await disablePushOnThisDevice().catch(() => {})
    await supabase.removeAllChannels()
    await supabase.auth.signOut()
    clearSignedCache()
    sessionStorage.clear()
    if ('caches' in window) {
      const keys = await caches.keys()
      await Promise.all(keys.filter((k) => k.startsWith('justus-runtime')).map((k) => caches.delete(k)))
    }
    navigator.serviceWorker?.controller?.postMessage({ type: 'LOGOUT' })
  }, [])

  const value = useMemo<AuthCtx>(() => ({
    session, loading, me, partner, coupleId, settings, coupleSettings, profileOf,
    reload: () => load(session), updateSettings, updateCoupleSettings, signOut,
  }), [session, loading, me, partner, coupleId, settings, coupleSettings, profileOf, load, updateSettings, updateCoupleSettings, signOut])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAuth() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useAuth outside provider')
  return c
}

/** For pages inside the protected area – everything is guaranteed loaded. */
export function useMe() {
  const a = useAuth()
  return { ...a, me: a.me!, partner: a.partner!, coupleId: a.coupleId!, uid: a.session!.user.id }
}

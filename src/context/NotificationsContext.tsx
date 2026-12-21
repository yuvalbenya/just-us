import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import type { AppNotification } from '../lib/types'
import { useAuth } from './AuthContext'
import { useToast } from './ToastContext'

interface Ctx {
  items: AppNotification[]
  unread: number
  loading: boolean
  markRead: (id: string) => Promise<void>
  markAllRead: () => Promise<void>
  markTypeRead: (type: AppNotification['type']) => Promise<void>
  reload: () => Promise<void>
}
const C = createContext<Ctx | null>(null)

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  const uid = session?.user.id
  const toast = useToast()
  const navigate = useNavigate()
  const [items, setItems] = useState<AppNotification[]>([])
  const [loading, setLoading] = useState(true)

  const reload = useCallback(async () => {
    if (!uid) return
    const { data } = await supabase.from('notifications').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(100)
    setItems((data ?? []) as AppNotification[])
    setLoading(false)
  }, [uid])

  useEffect(() => {
    if (!uid) { setItems([]); return }
    void reload()
    const ch = supabase
      .channel(`notifications:${uid}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, (p) => {
        const n = p.new as AppNotification
        setItems((x) => [n, ...x.filter((y) => y.id !== n.id)])
        const onChat = location.pathname.startsWith('/chat')
        if (!(n.type === 'message' && onChat)) toast(n.title, 'info', () => n.link && navigate(n.link))
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notifications', filter: `user_id=eq.${uid}` }, (p) => {
        const n = p.new as AppNotification
        setItems((x) => x.map((y) => (y.id === n.id ? n : y)))
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'notifications' }, (p) => {
        const id = (p.old as { id: string }).id
        setItems((x) => x.filter((y) => y.id !== id))
      })
      .subscribe()
    const onFocus = () => void reload()
    window.addEventListener('focus', onFocus)
    return () => { void supabase.removeChannel(ch); window.removeEventListener('focus', onFocus) }
  }, [uid, reload, toast, navigate])

  const unread = useMemo(() => items.filter((i) => !i.read_at).length, [items])

  useEffect(() => {
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
    if (unread > 0) nav.setAppBadge?.(unread).catch(() => {})
    else nav.clearAppBadge?.().catch(() => {})
  }, [unread])

  const markRead = useCallback(async (id: string) => {
    const now = new Date().toISOString()
    setItems((x) => x.map((y) => (y.id === id && !y.read_at ? { ...y, read_at: now } : y)))
    await supabase.from('notifications').update({ read_at: now }).eq('id', id).is('read_at', null)
  }, [])

  const markAllRead = useCallback(async () => {
    const now = new Date().toISOString()
    setItems((x) => x.map((y) => (y.read_at ? y : { ...y, read_at: now })))
    await supabase.rpc('mark_all_notifications_read')
  }, [])

  const markTypeRead = useCallback(async (type: AppNotification['type']) => {
    if (!uid) return
    const now = new Date().toISOString()
    setItems((x) => x.map((y) => (y.type === type && !y.read_at ? { ...y, read_at: now } : y)))
    await supabase.from('notifications').update({ read_at: now }).eq('user_id', uid).eq('type', type).is('read_at', null)
  }, [uid])

  return <C.Provider value={{ items, unread, loading, markRead, markAllRead, markTypeRead, reload }}>{children}</C.Provider>
}

export function useNotifications() {
  const c = useContext(C)
  if (!c) throw new Error('useNotifications outside provider')
  return c
}

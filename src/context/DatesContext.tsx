import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import type { DateItem } from '../lib/types'
import { useAuth } from './AuthContext'

interface Ctx {
  dates: DateItem[]
  loading: boolean
  reload: () => Promise<void>
  byId: (id: string | undefined) => DateItem | undefined
}
const C = createContext<Ctx | null>(null)

/** All dates go through the visible_dates() RPC so surprise details are masked by the server. */
export function DatesProvider({ children }: { children: ReactNode }) {
  const { session, coupleId } = useAuth()
  const [dates, setDates] = useState<DateItem[]>([])
  const [loading, setLoading] = useState(true)
  const timer = useRef<number>()

  const reload = useCallback(async () => {
    if (!session) return
    const { data, error } = await supabase.rpc('visible_dates', { p_ids: null })
    if (!error) setDates((data ?? []) as DateItem[])
    setLoading(false)
  }, [session])

  useEffect(() => {
    if (!session || !coupleId) return
    void reload()
    const ch = supabase
      .channel(`dates:${coupleId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'dates', filter: `couple_id=eq.${coupleId}` }, () => {
        window.clearTimeout(timer.current)
        timer.current = window.setTimeout(() => void reload(), 300)
      })
      .subscribe()
    return () => { void supabase.removeChannel(ch) }
  }, [session, coupleId, reload])

  // Surprise reveal times pass without a DB change – re-ask the server when one is due.
  useEffect(() => {
    const next = dates
      .filter((d) => d.is_surprise && !d.is_revealed && d.reveal_at)
      .map((d) => new Date(d.reveal_at!).getTime())
      .filter((t) => t > Date.now())
      .sort((a, b) => a - b)[0]
    if (!next) return
    const t = window.setTimeout(() => void reload(), Math.min(next - Date.now() + 1500, 2 ** 31 - 1))
    return () => window.clearTimeout(t)
  }, [dates, reload])

  const byId = useCallback((id: string | undefined) => dates.find((d) => d.id === id), [dates])
  const value = useMemo(() => ({ dates, loading, reload, byId }), [dates, loading, reload, byId])
  return <C.Provider value={value}>{children}</C.Provider>
}

export function useDates() {
  const c = useContext(C)
  if (!c) throw new Error('useDates outside provider')
  return c
}

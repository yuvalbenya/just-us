import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronRight, Send, ImagePlus, Smile, Heart, CalendarHeart, MapPin, CheckCheck, Check, Plus, Loader2, Gift } from 'lucide-react'
import clsx from 'clsx'
import { supabase, kickPush } from '../lib/supabase'
import { useMe } from '../context/AuthContext'
import { useDates } from '../context/DatesContext'
import { useNotifications } from '../context/NotificationsContext'
import { useToast } from '../context/ToastContext'
import { uploadImage } from '../lib/storage'
import { heError } from '../lib/errors'
import type { Message, Place, Reaction } from '../lib/types'
import { formatTime, formatDate, utcToJerusalem } from '../lib/time'
import { categoryOf } from '../lib/constants'
import { Avatar, Sheet, SignedImage, Skeleton } from '../components/ui'
import { DateVisual } from '../components/DateCard'
import { PlacePickerSheet } from './NewDate'

const EMOJIS = ['❤️', '😍', '🥰', '😘', '😂', '🤣', '😊', '😉', '🙈', '🔥', '✨', '🎉', '🍷', '🍣', '🍕', '☕', '🌹', '💋', '🤗', '😴', '👍', '🙏', '💯', '🥺']

export default function Chat() {
  const { uid, partner, coupleId } = useMe()
  const { dates } = useDates()
  const { markTypeRead } = useNotifications()
  const toast = useToast()
  const nav = useNavigate()
  const [msgs, setMsgs] = useState<Message[]>([])
  const [reactions, setReactions] = useState<Reaction[]>([])
  const [loading, setLoading] = useState(true)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [plusOpen, setPlusOpen] = useState(false)
  const [shareDateOpen, setShareDateOpen] = useState(false)
  const [sharePlaceOpen, setSharePlaceOpen] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const markRead = useCallback(() => {
    if (document.visibilityState !== 'visible') return
    void supabase.rpc('mark_messages_read')
    void markTypeRead('message')
  }, [markTypeRead])

  useEffect(() => {
    let alive = true
    ;(async () => {
      const { data } = await supabase.from('messages').select('*').eq('couple_id', coupleId).order('created_at', { ascending: false }).limit(200)
      const list = ((data ?? []) as Message[]).reverse()
      const { data: r } = await supabase.from('message_reactions').select('message_id, user_id, emoji').eq('couple_id', coupleId)
      if (!alive) return
      setMsgs(list); setReactions((r ?? []) as Reaction[]); setLoading(false)
      markRead()
    })()
    const ch = supabase.channel(`chat:${coupleId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `couple_id=eq.${coupleId}` }, (p) => {
        const m = p.new as Message
        setMsgs((x) => (x.some((y) => y.id === m.id) ? x : [...x, m]))
        if (m.sender_id !== uid) markRead()
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: `couple_id=eq.${coupleId}` }, (p) => {
        const m = p.new as Message
        setMsgs((x) => x.map((y) => (y.id === m.id ? m : y)))
      })
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'messages' }, (p) => {
        setMsgs((x) => x.filter((y) => y.id !== (p.old as { id: string }).id))
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'message_reactions', filter: `couple_id=eq.${coupleId}` }, (p) => {
        if (p.eventType === 'INSERT') { const r = p.new as Reaction; setReactions((x) => [...x.filter((y) => !(y.message_id === r.message_id && y.user_id === r.user_id)), r]) }
        if (p.eventType === 'DELETE') { const o = p.old as Partial<Reaction>; if (o.message_id) setReactions((x) => x.filter((y) => !(y.message_id === o.message_id && y.user_id === o.user_id))) }
      })
      .subscribe()
    document.addEventListener('visibilitychange', markRead)
    return () => { alive = false; void supabase.removeChannel(ch); document.removeEventListener('visibilitychange', markRead) }
  }, [coupleId, uid, markRead])

  useLayoutEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }) }, [msgs.length, loading])

  const insert = async (row: Partial<Message>) => {
    if (sending) return
    setSending(true)
    try {
      const { data, error } = await supabase.from('messages').insert({ couple_id: coupleId, sender_id: uid, ...row }).select().single()
      if (error) throw error
      setMsgs((x) => (x.some((y) => y.id === data.id) ? x : [...x, data as Message]))
      void kickPush()
      return true
    } catch (e) { toast(heError(e), 'error'); return false } finally { setSending(false) }
  }

  const sendText = async () => {
    const body = text.trim()
    if (!body) return
    setText('')
    const ok = await insert({ body })
    if (!ok) setText(body)
  }

  const sendImage = async (f?: File) => {
    if (!f) return
    setSending(true)
    try {
      const path = await uploadImage('chat', coupleId, uid, f)
      setSending(false)
      await insert({ image_path: path })
    } catch { toast('העלאת התמונה נכשלה', 'error'); setSending(false) }
  }

  const toggleHeart = async (m: Message) => {
    const mine = reactions.find((r) => r.message_id === m.id && r.user_id === uid)
    if (mine) {
      setReactions((x) => x.filter((r) => r !== mine))
      await supabase.from('message_reactions').delete().eq('message_id', m.id).eq('user_id', uid)
    } else {
      setReactions((x) => [...x, { message_id: m.id, user_id: uid, emoji: '❤️' }])
      await supabase.from('message_reactions').insert({ message_id: m.id, user_id: uid, couple_id: coupleId, emoji: '❤️' })
    }
  }

  const lastMineRead = [...msgs].reverse().find((m) => m.sender_id === uid)
  let lastDay = ''

  return (
    <div className="mx-auto flex h-dvh max-w-2xl flex-col">
      <header className="flex items-center gap-3 border-b border-line/10 bg-ink/85 px-4 pb-3 pt-[calc(env(safe-area-inset-top)+12px)] backdrop-blur">
        <button onClick={() => nav(-1)} aria-label="חזרה" className="grid h-10 w-10 place-items-center rounded-2xl bg-card/70"><ChevronRight className="h-5 w-5" /></button>
        <Avatar profile={partner} size={42} />
        <div className="flex-1"><p className="font-semibold">{partner?.display_name}</p><p className="text-xs text-muted">רק שנינו ❤️</p></div>
      </header>

      <div className="flex-1 space-y-1.5 overflow-y-auto px-3 py-4">
        {loading && <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className={clsx('h-12 w-2/3', i % 2 && 'mr-auto')} />)}</div>}
        {!loading && msgs.length === 0 && <p className="py-16 text-center text-muted">תתחילו לכתוב ❤️</p>}
        {msgs.map((m) => {
          const mine = m.sender_id === uid
          const day = utcToJerusalem(m.created_at).date
          const showDay = day !== lastDay
          lastDay = day
          const hearts = reactions.filter((r) => r.message_id === m.id)
          return (
            <div key={m.id}>
              {showDay && <p className="my-3 text-center text-xs text-muted">{formatDate(m.created_at)}</p>}
              <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={clsx('flex', mine ? 'justify-start' : 'justify-end')}>
                <div onDoubleClick={() => toggleHeart(m)} className={clsx('relative max-w-[78%] rounded-3xl px-3.5 py-2.5', mine ? 'rounded-br-lg bg-gradient-to-l from-rose to-rose-deep text-white' : 'rounded-bl-lg bg-card')}>
                  {m.image_path && <SignedImage bucket="chat" path={m.image_path} className="mb-1 max-h-72 w-64 rounded-2xl" />}
                  {m.shared_date_id && <SharedDate id={m.shared_date_id} dates={dates} />}
                  {m.shared_place_id && <SharedPlace id={m.shared_place_id} />}
                  {m.body && <p className="whitespace-pre-wrap break-words text-[15px] leading-snug">{m.body}</p>}
                  <div className={clsx('mt-0.5 flex items-center gap-1 text-[10px]', mine ? 'text-white/70' : 'text-muted')}>
                    {formatTime(m.created_at)}{m.edited_at && ' · נערך'}
                    {mine && (m.read_at ? <CheckCheck className="h-3.5 w-3.5 text-peach" /> : <Check className="h-3.5 w-3.5" />)}
                  </div>
                  <button onClick={() => toggleHeart(m)} aria-label="לב"
                    className={clsx('absolute -bottom-2.5 grid h-6 min-w-[1.5rem] place-items-center rounded-full px-1 text-xs', mine ? '-left-2' : '-right-2',
                      hearts.length ? 'bg-ink ring-1 ring-rose/40' : 'opacity-0 hover:opacity-100')}>
                    {hearts.length ? <>❤️{hearts.length > 1 && <span className="mr-0.5">{hearts.length}</span>}</> : <Heart className="h-3.5 w-3.5 text-muted" />}
                  </button>
                </div>
              </motion.div>
              {mine && m.id === lastMineRead?.id && m.read_at && <p className="mt-1 text-[10px] text-muted">נקרא</p>}
            </div>
          )
        })}
        <div ref={endRef} className="h-2" />
      </div>

      <AnimatePresence>
        {emojiOpen && (
          <motion.div initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} className="overflow-hidden border-t border-line/10 bg-card">
            <div className="grid grid-cols-8 gap-1 p-3">
              {EMOJIS.map((e) => <button key={e} onClick={() => setText((t) => t + e)} className="rounded-xl py-1.5 text-2xl active:bg-line/10">{e}</button>)}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="flex items-end gap-2 border-t border-line/10 bg-ink px-3 py-3 pb-[calc(env(safe-area-inset-bottom)+12px)]">
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { void sendImage(e.target.files?.[0]); e.target.value = '' }} />
        <button onClick={() => setPlusOpen(true)} aria-label="שיתוף" className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-card"><Plus className="h-5 w-5" /></button>
        <button onClick={() => setEmojiOpen(!emojiOpen)} aria-label="אימוג׳ים" className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-card"><Smile className="h-5 w-5" /></button>
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={1} maxLength={4000} placeholder={`הודעה ל${partner?.display_name ?? ''}`}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) { e.preventDefault(); void sendText() } }}
          className="input max-h-32 min-h-[2.75rem] flex-1 resize-none py-2.5" />
        <button onClick={sendText} disabled={sending || !text.trim()} aria-label="שליחה"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-rose to-peach text-white disabled:opacity-40">
          {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5 -scale-x-100" />}
        </button>
      </div>

      <Sheet open={plusOpen} onClose={() => setPlusOpen(false)} title="שיתוף">
        <div className="grid grid-cols-3 gap-3">
          {[
            { icon: ImagePlus, label: 'תמונה', on: () => fileRef.current?.click() },
            { icon: CalendarHeart, label: 'דייט', on: () => setShareDateOpen(true) },
            { icon: MapPin, label: 'מקום', on: () => setSharePlaceOpen(true) },
          ].map((x) => (
            <button key={x.label} onClick={() => { setPlusOpen(false); x.on() }} className="card flex flex-col items-center gap-2 py-5"><x.icon className="h-6 w-6 text-peach" />{x.label}</button>
          ))}
        </div>
      </Sheet>
      <Sheet open={shareDateOpen} onClose={() => setShareDateOpen(false)} title="שיתוף דייט">
        <div className="space-y-2">
          {dates.length === 0 && <p className="py-6 text-center text-muted">אין דייטים לשתף</p>}
          {[...dates].reverse().map((d) => (
            <button key={d.id} onClick={() => { setShareDateOpen(false); void insert({ shared_date_id: d.id }) }} className="flex w-full items-center gap-3 rounded-2xl bg-card p-2.5 text-right">
              <DateVisual date={d} className="h-12 w-12 rounded-xl" />
              <div><p className="font-medium">{d.title}</p><p className="text-xs text-muted">{formatDate(d.starts_at)}</p></div>
            </button>
          ))}
        </div>
      </Sheet>
      <PlacePickerSheet open={sharePlaceOpen} onClose={() => setSharePlaceOpen(false)} onPick={(p) => { setSharePlaceOpen(false); void insert({ shared_place_id: p.id }) }} />
    </div>
  )
}

function SharedDate({ id, dates }: { id: string; dates: ReturnType<typeof useDates>['dates'] }) {
  const d = dates.find((x) => x.id === id)
  if (!d) return <p className="text-sm opacity-80">דייט שאינו זמין</p>
  return (
    <Link to={`/dates/${d.id}`} className="mb-1 block w-60 overflow-hidden rounded-2xl bg-black/20">
      <DateVisual date={d} className="h-28 w-full" />
      <div className="p-2.5">
        <p className="flex items-center gap-1 font-semibold">{d.is_surprise && !d.is_revealed && <Gift className="h-4 w-4" />}{d.title}</p>
        <p className="text-xs opacity-80">{formatDate(d.starts_at)} · {formatTime(d.starts_at)}</p>
      </div>
    </Link>
  )
}

const placeCache = new Map<string, Place | null>()
function SharedPlace({ id }: { id: string }) {
  const [p, setP] = useState<Place | null | undefined>(placeCache.get(id))
  useEffect(() => {
    if (placeCache.has(id)) return
    supabase.from('places').select('*').eq('id', id).maybeSingle().then(({ data }) => { placeCache.set(id, data as Place | null); setP(data as Place | null) })
  }, [id])
  if (p === undefined) return <Skeleton className="h-16 w-56" />
  if (!p) return <p className="text-sm opacity-80">מקום שנמחק</p>
  const c = categoryOf(p.category)
  return (
    <Link to={`/places?id=${p.id}`} className="mb-1 flex w-60 items-center gap-2.5 rounded-2xl bg-black/20 p-2">
      <SignedImage bucket="places" path={p.image_path} className="h-14 w-14 rounded-xl"
        fallback={<div className="grid h-14 w-14 place-items-center rounded-xl bg-black/20">{c && <c.icon className="h-6 w-6" />}</div>} />
      <div className="min-w-0"><p className="truncate font-semibold">{p.name}</p><p className="truncate text-xs opacity-80">{c?.label}{p.city ? ` · ${p.city}` : ''}</p></div>
    </Link>
  )
}

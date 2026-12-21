import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  Gift, MapPin, Wallet, Shirt, Map, BookOpen, Globe, CalendarPlus, Pencil, XCircle, CheckCircle2, Eye, Share2,
  MessageCircle, Send, Images, Clock, Lightbulb, Bell, CalendarClock, Ticket, Heart,
} from 'lucide-react'
import { supabase, kickPush } from '../lib/supabase'
import { useMe } from '../context/AuthContext'
import { useDates } from '../context/DatesContext'
import { useToast } from '../context/ToastContext'
import { useSubmitGuard } from '../hooks/useSubmitGuard'
import { activityOf, reminderLabel, REVEAL_MODES } from '../lib/constants'
import type { DateComment, DateItem, DateResponse } from '../lib/types'
import { formatDate, formatDateTime, formatTime, jerusalemToUtc, relativeTime, todayInIsrael, utcToJerusalem } from '../lib/time'
import { downloadIcs } from '../lib/ics'
import { g } from '../lib/g'
import { Avatar, Button, Card, EmptyState, Field, Input, PageHeader, Sheet, Skeleton, StatusBadge, Textarea } from '../components/ui'
import { Countdown, DateVisual } from '../components/DateCard'
import { FloatingHearts } from '../components/Effects'

export default function DateDetails() {
  const { id } = useParams()
  const { uid, me, partner, profileOf } = useMe()
  const { byId, loading, reload } = useDates()
  const nav = useNavigate()
  const toast = useToast()
  const { busy, run } = useSubmitGuard()
  const d = byId(id)
  const [hearts, setHearts] = useState(false)
  const [altOpen, setAltOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [declineOpen, setDeclineOpen] = useState(false)

  if (loading) return <div className="mx-auto max-w-2xl space-y-4 px-4 pt-16"><Skeleton className="h-72" /><Skeleton className="h-40" /></div>
  if (!d) return <div className="mx-auto max-w-2xl px-4"><PageHeader back title="דייט" /><EmptyState icon={Heart} title="הדייט לא נמצא" /></div>

  const creator = profileOf(d.created_by)
  const iAmCreator = d.created_by === uid
  const other = iAmCreator ? partner : creator
  const awaiting = d.status === 'pending' ? d.recipient_id : d.status === 'alternative_proposed' ? (d.proposed_by === d.recipient_id ? d.created_by : d.recipient_id) : null
  const myTurn = awaiting === uid
  const surpriseLocked = d.is_surprise && !d.is_revealed
  const act = activityOf(d.activity_type)
  const editable = ['pending', 'approved', 'alternative_proposed'].includes(d.status)
  const started = new Date(d.starts_at).getTime() <= Date.now()

  const respond = (response: 'accept' | 'decline' | 'alternative', extra: { starts?: string; ends?: string | null; message?: string } = {}) =>
    run(async () => {
      const { error } = await supabase.rpc('respond_to_date', {
        p_id: d.id, p_response: response, p_starts: extra.starts ?? null, p_ends: extra.ends ?? null, p_message: extra.message ?? null,
      })
      if (error) throw error
      void kickPush()
      await reload()
      if (response === 'accept') { setHearts(true); setTimeout(() => setHearts(false), 4000); toast('הדייט אושר! ❤️') }
      if (response === 'alternative') toast('ההצעה נשלחה')
      if (response === 'decline') toast('התשובה נשלחה')
    })

  const rpc = (fn: string, args: Record<string, unknown>, msg: string) => run(async () => {
    const { error } = await supabase.rpc(fn, args)
    if (error) throw error
    void kickPush(); await reload(); toast(msg)
  })

  const shareToChat = () => run(async () => {
    const { error } = await supabase.from('messages').insert({ couple_id: d.couple_id, sender_id: uid, shared_date_id: d.id })
    if (error) throw error
    void kickPush(); nav('/chat')
  })

  const location = [d.place_name, d.address].filter(Boolean).join(', ')

  return (
    <div className="mx-auto max-w-2xl">
      {hearts && <FloatingHearts />}
      <div className="relative h-80">
        <DateVisual date={d} className="absolute inset-0 h-full w-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/40 to-black/20" />
        <div className="absolute inset-x-0 top-0 px-4"><PageHeader back title="" action={<StatusBadge status={d.status} />} /></div>
        <div className="absolute inset-x-0 bottom-0 p-5">
          {d.is_surprise && <span className="mb-2 inline-flex items-center gap-1 rounded-full bg-peach/90 px-3 py-1 text-xs font-semibold text-ink"><Gift className="h-3.5 w-3.5" /> דייט בהפתעה</span>}
          <h1 className="text-3xl font-bold">{d.title}</h1>
          <p className="mt-1 text-muted">{formatDateTime(d.starts_at)}{d.ends_at ? ` – ${formatTime(d.ends_at)}` : ''}</p>
        </div>
      </div>

      <div className="space-y-4 px-4">
        {/* Invitation / response area */}
        {myTurn && d.status === 'pending' && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="card space-y-4 border-peach/30 bg-gradient-to-br from-rose/25 to-card p-5">
            <div className="flex items-center gap-3">
              <Avatar profile={creator} size={48} />
              <p className="text-lg font-bold">
                {surpriseLocked ? `${creator?.display_name} ${g(creator?.gender, 'הכין', 'הכינה')} לך הפתעה! 🎁` : `${creator?.display_name} ${g(creator?.gender, 'מזמין', 'מזמינה')} אותך לדייט! ❤️`}
              </p>
            </div>
            {d.personal_message && <p className="rounded-2xl bg-black/20 p-4 italic">"{d.personal_message}"</p>}
            <div className="grid gap-2">
              <Button variant="success" icon={Heart} loading={busy} onClick={() => respond('accept')}>{g(me.gender, 'ברור שאני בא!', 'ברור שאני באה!')}</Button>
              <Button variant="secondary" icon={CalendarClock} onClick={() => setAltOpen(true)}>{g(creator?.gender, 'בוא נקבע מועד אחר', 'בואי נקבע מועד אחר')}</Button>
              <Button variant="ghost" onClick={() => setDeclineOpen(true)}>הפעם לא מסתדר לי</Button>
            </div>
          </motion.div>
        )}

        {d.status === 'alternative_proposed' && d.proposed_starts_at && (
          <Card className="space-y-3 border-amber-300/30">
            <p className="font-semibold">
              {d.proposed_by === uid ? 'הצעת מועד חלופי' : `${profileOf(d.proposed_by)?.display_name} ${g(profileOf(d.proposed_by)?.gender, 'מציע', 'מציעה')} מועד אחר`}
            </p>
            <p className="text-lg">{formatDateTime(d.proposed_starts_at)}{d.proposed_ends_at ? ` – ${formatTime(d.proposed_ends_at)}` : ''}</p>
            {d.proposal_message && <p className="rounded-2xl bg-black/20 p-3 text-sm italic">"{d.proposal_message}"</p>}
            {myTurn ? (
              <div className="grid gap-2">
                <Button variant="success" icon={CheckCircle2} loading={busy} onClick={() => respond('accept')}>מתאים לי, מאשר/ת</Button>
                <Button variant="secondary" icon={CalendarClock} onClick={() => setAltOpen(true)}>הצעה אחרת</Button>
                <Button variant="ghost" onClick={() => setDeclineOpen(true)}>הפעם לא מסתדר</Button>
              </div>
            ) : <p className="text-sm text-muted">ממתין לתשובה של {other?.display_name}</p>}
          </Card>
        )}

        {d.status === 'pending' && !myTurn && (
          <Card className="flex items-center gap-3"><Clock className="h-5 w-5 text-peach" /><p className="text-sm">ממתין לאישור של {other?.display_name}</p></Card>
        )}

        {/* Countdown */}
        {['approved', 'pending', 'alternative_proposed'].includes(d.status) && !started && (
          <div className="card flex flex-col items-center gap-3 bg-gradient-to-br from-rose/40 to-card py-5">
            <p className="text-sm text-muted">עוד</p>
            <Countdown target={d.starts_at} />
          </div>
        )}

        {/* Surprise screen */}
        {surpriseLocked && (
          <Card className="space-y-3 border-peach/30 bg-gradient-to-br from-card to-rose/20 text-center">
            <motion.div animate={{ rotate: [0, -8, 8, -4, 0] }} transition={{ repeat: Infinity, repeatDelay: 2.5, duration: 0.8 }}>
              <Gift className="mx-auto h-14 w-14 text-peach" />
            </motion.div>
            <p className="text-lg font-bold">{creator?.display_name} {g(creator?.gender, 'הכין', 'הכינה')} לך הפתעה</p>
            <p className="text-sm text-muted">
              {d.reveal_at ? `הפרטים ייחשפו ב${formatDateTime(d.reveal_at)}` : `הפרטים ייחשפו ${REVEAL_MODES.find((r) => r.key === d.reveal_mode)?.label ?? ''}`}
            </p>
            {d.surprise_hints.length > 0 && (
              <div className="space-y-2 text-right">
                <p className="flex items-center gap-1 text-sm font-semibold"><Lightbulb className="h-4 w-4 text-peach" /> רמזים</p>
                {d.surprise_hints.map((h, i) => <p key={i} className="rounded-2xl bg-black/20 px-4 py-2 text-sm">{h}</p>)}
              </div>
            )}
          </Card>
        )}

        {/* Details */}
        <Card className="space-y-3">
          <Detail icon={act?.icon ?? Ticket} label="סוג הבילוי" value={act?.label} hidden={surpriseLocked && d.hidden_fields.includes('activity_type')} />
          <Detail icon={MapPin} label="מקום" value={d.place_name} hidden={surpriseLocked && d.hidden_fields.includes('place_name')} />
          <Detail icon={Map} label="כתובת" value={d.address} hidden={surpriseLocked && d.hidden_fields.includes('address')} />
          <Detail icon={Shirt} label="קוד לבוש" value={d.dress_code} />
          <Detail icon={Wallet} label="תקציב משוער" value={d.budget != null ? `₪${Number(d.budget).toLocaleString('he-IL')}` : null} hidden={surpriseLocked && d.hidden_fields.includes('budget')} />
          <Detail icon={CheckCircle2} label="הזמנת מקום" value={d.is_booked ? 'המקום כבר הוזמן' : null} />
          <Detail icon={Bell} label="תזכורות" value={d.reminder_offsets.length ? d.reminder_offsets.map(reminderLabel).join(' · ') : null} />
          {iAmCreator && d.is_surprise && d.hidden_fields.length > 0 && !d.is_revealed && (
            <p className="rounded-2xl bg-peach/10 p-3 text-xs text-peach">מוסתר מ{partner?.display_name} עד החשיפה</p>
          )}
          {(d.maps_url || d.menu_url || d.website_url) && (
            <div className="flex flex-wrap gap-2 pt-1">
              {d.maps_url && <a href={d.maps_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-line/5 px-3 py-2 text-sm"><Map className="h-4 w-4" /> ניווט</a>}
              {d.menu_url && <a href={d.menu_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-line/5 px-3 py-2 text-sm"><BookOpen className="h-4 w-4" /> תפריט</a>}
              {d.website_url && <a href={d.website_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-line/5 px-3 py-2 text-sm"><Globe className="h-4 w-4" /> אתר</a>}
            </div>
          )}
          <p className="flex items-center gap-2 pt-1 text-xs text-muted"><Avatar profile={creator} size={22} /> {iAmCreator ? 'יזמת את הדייט' : `${creator?.display_name} ${g(creator?.gender, 'יזם', 'יזמה')} את הדייט`}</p>
        </Card>

        {d.personal_message && !(myTurn && d.status === 'pending') && (
          <Card><p className="mb-1 text-xs text-muted">הודעה אישית</p><p className="italic">"{d.personal_message}"</p></Card>
        )}

        {/* Actions */}
        <div className="grid grid-cols-2 gap-2">
          {['approved', 'pending', 'alternative_proposed'].includes(d.status) && (
            <Button variant="secondary" icon={CalendarPlus} onClick={() => downloadIcs({
              uid: d.id, title: d.title, start: d.starts_at, end: d.ends_at, location: surpriseLocked ? null : location || null,
              description: d.personal_message, url: `${window.location.origin}/dates/${d.id}`,
            })}>ליומן בטלפון</Button>
          )}
          <Button variant="secondary" icon={Share2} onClick={shareToChat} loading={busy}>שיתוף בצ׳אט</Button>
          {iAmCreator && editable && <Button variant="secondary" icon={Pencil} onClick={() => nav(`/dates/${d.id}/edit`)}>עריכה</Button>}
          {d.status === 'approved' && !iAmCreator && <Button variant="secondary" icon={CalendarClock} onClick={() => setAltOpen(true)}>הצעת מועד אחר</Button>}
          {iAmCreator && d.is_surprise && (!d.reveal_at || new Date(d.reveal_at) > new Date()) && editable && (
            <Button variant="secondary" icon={Eye} onClick={() => rpc('reveal_surprise', { p_id: d.id }, 'ההפתעה נחשפה 🎁')}>לחשוף עכשיו</Button>
          )}
          {d.status === 'approved' && started && <Button variant="success" icon={CheckCircle2} onClick={() => rpc('complete_date', { p_id: d.id }, 'איזה כיף! עכשיו אפשר לדרג')}>הדייט התקיים</Button>}
          {d.status === 'completed' && <Button icon={Images} onClick={() => nav(`/memories/${d.id}`)}>דירוג וזיכרונות</Button>}
          {editable && <Button variant="danger" icon={XCircle} onClick={() => setCancelOpen(true)}>ביטול הדייט</Button>}
        </div>

        <ResponsesTimeline dateId={d.id} />
        <Comments date={d} />
      </div>

      <AlternativeSheet open={altOpen} onClose={() => setAltOpen(false)} date={d} busy={busy}
        onSubmit={(starts, ends, message) => { void respond('alternative', { starts, ends, message }).then(() => setAltOpen(false)) }} />
      <ReasonSheet open={declineOpen} onClose={() => setDeclineOpen(false)} title="הפעם לא מסתדר" cta="שליחת תשובה" busy={busy}
        onSubmit={(m) => { void respond('decline', { message: m }).then(() => setDeclineOpen(false)) }} />
      <ReasonSheet open={cancelOpen} onClose={() => setCancelOpen(false)} title="ביטול הדייט" cta="ביטול הדייט" danger busy={busy}
        onSubmit={(m) => { void rpc('cancel_date', { p_id: d.id, p_message: m || null }, 'הדייט בוטל').then(() => setCancelOpen(false)) }} />
    </div>
  )
}

function Detail({ icon: Icon, label, value, hidden }: { icon: typeof MapPin; label: string; value: string | null | undefined; hidden?: boolean }) {
  if (!value && !hidden) return null
  return (
    <div className="flex items-start gap-3">
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-rose/15"><Icon className="h-4 w-4 text-peach" /></div>
      <div className="min-w-0"><p className="text-xs text-muted">{label}</p><p className="break-words">{hidden ? '🎁 סוד עד החשיפה' : value}</p></div>
    </div>
  )
}

function AlternativeSheet({ open, onClose, date, onSubmit, busy }: { open: boolean; onClose: () => void; date: DateItem; busy: boolean; onSubmit: (s: string, e: string | null, m: string) => void }) {
  const init = utcToJerusalem(date.starts_at)
  const [day, setDay] = useState(init.date)
  const [start, setStart] = useState(init.time)
  const [end, setEnd] = useState(date.ends_at ? utcToJerusalem(date.ends_at).time : '')
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  useEffect(() => { if (open) setErr('') }, [open])
  const go = () => {
    const s = jerusalemToUtc(day, start)
    if (new Date(s) <= new Date()) return setErr('המועד חייב להיות בעתיד')
    let e: string | null = end ? jerusalemToUtc(day, end) : null
    if (e && new Date(e) <= new Date(s)) e = new Date(new Date(e).getTime() + 86400_000).toISOString()
    onSubmit(s, e, msg)
  }
  return (
    <Sheet open={open} onClose={onClose} title="הצעת מועד אחר">
      <div className="space-y-4">
        <Field label="תאריך"><Input type="date" min={todayInIsrael()} value={day} onChange={(e) => setDay(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="שעת התחלה"><Input type="time" value={start} onChange={(e) => setStart(e.target.value)} /></Field>
          <Field label="שעת סיום"><Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} /></Field>
        </div>
        <Field label="הודעה (רשות)"><Textarea maxLength={500} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="אפשר ביום שישי במקום?" /></Field>
        {err && <p className="text-sm text-red-300">{err}</p>}
        <Button className="w-full" icon={Send} loading={busy} onClick={go}>שליחת ההצעה</Button>
      </div>
    </Sheet>
  )
}

function ReasonSheet({ open, onClose, title, cta, onSubmit, danger, busy }: { open: boolean; onClose: () => void; title: string; cta: string; onSubmit: (m: string) => void; danger?: boolean; busy: boolean }) {
  const [msg, setMsg] = useState('')
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="space-y-4">
        <Field label="רוצה להוסיף כמה מילים? (רשות)"><Textarea maxLength={500} value={msg} onChange={(e) => setMsg(e.target.value)} /></Field>
        <Button className="w-full" variant={danger ? 'danger' : 'primary'} loading={busy} onClick={() => onSubmit(msg)}>{cta}</Button>
      </div>
    </Sheet>
  )
}

const RESPONSE_LABEL: Record<DateResponse['response'], string> = {
  accept: 'אישר/ה', alternative: 'הציע/ה מועד חלופי', decline: 'דחה/תה', cancel: 'ביטל/ה', edit: 'עדכן/ה פרטים',
}
function ResponsesTimeline({ dateId }: { dateId: string }) {
  const { profileOf } = useMe()
  const { dates } = useDates()
  const [items, setItems] = useState<DateResponse[]>([])
  useEffect(() => {
    supabase.from('date_responses').select('*').eq('date_id', dateId).order('created_at').then(({ data }) => setItems((data ?? []) as DateResponse[]))
  }, [dateId, dates])
  if (!items.length) return null
  return (
    <Card>
      <p className="mb-3 font-semibold">היסטוריה</p>
      <ol className="space-y-3 border-r border-line/10 pr-4">
        {items.map((r) => (
          <li key={r.id} className="relative text-sm">
            <span className="absolute -right-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-rose" />
            <span className="font-medium">{profileOf(r.user_id)?.display_name}</span> {RESPONSE_LABEL[r.response]}
            {r.proposed_starts_at && <> · {formatDate(r.proposed_starts_at)} {formatTime(r.proposed_starts_at)}</>}
            {r.message && r.response !== 'edit' && <p className="text-muted">"{r.message}"</p>}
            <p className="text-xs text-muted">{relativeTime(r.created_at)}</p>
          </li>
        ))}
      </ol>
    </Card>
  )
}

function Comments({ date }: { date: DateItem }) {
  const { uid, profileOf } = useMe()
  const [items, setItems] = useState<DateComment[]>([])
  const [text, setText] = useState('')
  const { busy, run } = useSubmitGuard()
  useEffect(() => {
    supabase.from('date_comments').select('*').eq('date_id', date.id).order('created_at').then(({ data }) => setItems((data ?? []) as DateComment[]))
    const ch = supabase.channel(`date_comments:${date.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'date_comments', filter: `date_id=eq.${date.id}` },
        (p) => setItems((x) => x.some((y) => y.id === (p.new as DateComment).id) ? x : [...x, p.new as DateComment]))
      .subscribe()
    return () => { void supabase.removeChannel(ch) }
  }, [date.id])
  const send = () => run(async () => {
    const body = text.trim()
    if (!body) return
    const { data, error } = await supabase.from('date_comments').insert({ date_id: date.id, couple_id: date.couple_id, user_id: uid, body }).select().single()
    if (error) throw error
    setItems((x) => x.some((y) => y.id === data.id) ? x : [...x, data as DateComment])
    setText('')
    void kickPush()
  })
  return (
    <Card>
      <p className="mb-3 flex items-center gap-2 font-semibold"><MessageCircle className="h-4 w-4 text-peach" /> שיחה על הדייט</p>
      <div className="space-y-2">
        {items.length === 0 && <p className="text-sm text-muted">עוד אין תגובות. מה דעתך?</p>}
        {items.map((c) => (
          <div key={c.id} className={`flex gap-2 ${c.user_id === uid ? '' : 'flex-row-reverse text-left'}`}>
            <Avatar profile={profileOf(c.user_id)} size={28} />
            <div className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm ${c.user_id === uid ? 'bg-rose/25' : 'bg-line/5'}`}>
              <p className="whitespace-pre-wrap break-words">{c.body}</p>
              <p className="mt-0.5 text-[10px] text-muted">{relativeTime(c.created_at)}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-2">
        <Input value={text} maxLength={2000} onChange={(e) => setText(e.target.value)} placeholder="כתיבת תגובה…" onKeyDown={(e) => e.key === 'Enter' && send()} />
        <Button icon={Send} loading={busy} onClick={send} aria-label="שליחה" className="px-4" />
      </div>
      <Link to="/chat" className="mt-3 block text-center text-xs text-muted">לצ׳אט הזוגי</Link>
    </Card>
  )
}

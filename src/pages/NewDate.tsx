import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Gift, Eye, Send, MapPin, Search, Check, Plus, X, Bell, Link2, Wallet, Shirt, CalendarDays, Heart } from 'lucide-react'
import clsx from 'clsx'
import { supabase, kickPush } from '../lib/supabase'
import { useMe } from '../context/AuthContext'
import { useDates } from '../context/DatesContext'
import { useToast } from '../context/ToastContext'
import { useSubmitGuard } from '../hooks/useSubmitGuard'
import { ACTIVITIES, HIDEABLE, REMINDER_OPTIONS, REVEAL_MODES, activityOf, categoryOf, reminderLabel } from '../lib/constants'
import type { ActivityType, HiddenField, Place, RevealMode } from '../lib/types'
import { jerusalemToUtc, todayInIsrael, utcToJerusalem, formatDate, formatTime } from '../lib/time'
import { g } from '../lib/g'
import { Button, Card, Chip, Field, Input, PageHeader, Sheet, SignedImage, Textarea, Toggle } from '../components/ui'
import { ImagePicker } from '../components/ImagePicker'
import { FloatingHearts } from '../components/Effects'

interface Form {
  title: string; activity_type: ActivityType; place_id: string | null; place_name: string; address: string
  date: string; start: string; end: string; image_path: string | null
  maps_url: string; menu_url: string; website_url: string; budget: string; dress_code: string; is_booked: boolean
  personal_message: string; reminder_offsets: number[]; is_surprise: boolean; hidden_fields: HiddenField[]
  reveal_mode: RevealMode; surprise_hints: string[]
}

const urlOk = (u: string) => !u || /^https?:\/\/\S+$/i.test(u.trim())

export default function NewDate() {
  const { id } = useParams()
  const editing = Boolean(id)
  const [sp] = useSearchParams()
  const nav = useNavigate()
  const toast = useToast()
  const { me, partner, uid, settings } = useMe()
  const { byId, reload, loading } = useDates()
  const { busy, run } = useSubmitGuard()
  const requestId = useRef(crypto.randomUUID())
  const [step, setStep] = useState<'form' | 'preview' | 'done'>('form')
  const [placesOpen, setPlacesOpen] = useState(false)
  const [customMin, setCustomMin] = useState({ n: '', unit: 'hours' as 'minutes' | 'hours' | 'days' })
  const [hint, setHint] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  const [f, setF] = useState<Form>(() => ({
    title: sp.get('title') ?? '', activity_type: (sp.get('activity') as ActivityType) ?? 'restaurant', place_id: null, place_name: '', address: '',
    date: '', start: '20:00', end: '', image_path: null, maps_url: '', menu_url: '', website_url: '', budget: '', dress_code: '', is_booked: false,
    personal_message: '', reminder_offsets: settings?.default_reminders ?? [1440, 180], is_surprise: false, hidden_fields: ['place_name', 'address'],
    reveal_mode: 'day_before', surprise_hints: [],
  }))
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((x) => ({ ...x, [k]: v }))

  // Prefill from place (?place=) or edit mode
  useEffect(() => {
    const placeId = sp.get('place')
    if (placeId && !editing) {
      supabase.from('places').select('*').eq('id', placeId).maybeSingle().then(({ data }) => data && applyPlace(data as Place))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const existing = id ? byId(id) : undefined
  const loadedEdit = useRef(false)
  useEffect(() => {
    if (!editing || !existing || loadedEdit.current) return
    if (existing.created_by !== uid) { toast('רק מי שיצר את הדייט יכול לערוך אותו', 'error'); nav(`/dates/${id}`, { replace: true }); return }
    loadedEdit.current = true
    const s = utcToJerusalem(existing.starts_at)
    setF({
      title: existing.title, activity_type: existing.activity_type ?? 'other', place_id: existing.place_id, place_name: existing.place_name ?? '',
      address: existing.address ?? '', date: s.date, start: s.time, end: existing.ends_at ? utcToJerusalem(existing.ends_at).time : '',
      image_path: existing.image_path, maps_url: existing.maps_url ?? '', menu_url: existing.menu_url ?? '', website_url: existing.website_url ?? '',
      budget: existing.budget?.toString() ?? '', dress_code: existing.dress_code ?? '', is_booked: existing.is_booked,
      personal_message: existing.personal_message ?? '', reminder_offsets: existing.reminder_offsets, is_surprise: existing.is_surprise,
      hidden_fields: existing.hidden_fields.length ? existing.hidden_fields : ['place_name', 'address'],
      reveal_mode: existing.reveal_mode ?? 'day_before', surprise_hints: existing.surprise_hints,
    })
  }, [editing, existing, uid, id, nav, toast])

  function applyPlace(p: Place) {
    setF((x) => ({
      ...x, place_id: p.id, place_name: p.name, address: [p.address, p.city].filter(Boolean).join(', '),
      maps_url: p.maps_url ?? '', menu_url: p.menu_url ?? '', website_url: p.website_url ?? '',
      activity_type: categoryOf(p.category)?.activity ?? x.activity_type,
      title: x.title || `דייט ב${p.name}`,
    }))
    setPlacesOpen(false)
  }

  const startIso = f.date && f.start ? jerusalemToUtc(f.date, f.start) : null
  const endIso = useMemo(() => {
    if (!f.date || !f.end || !startIso) return null
    let e = jerusalemToUtc(f.date, f.end)
    if (new Date(e) <= new Date(startIso)) e = new Date(new Date(e).getTime() + 86400_000).toISOString() // ends after midnight
    return e
  }, [f.date, f.end, startIso])

  function validate() {
    const e: Record<string, string> = {}
    if (!f.title.trim()) e.title = 'צריך לתת שם לדייט'
    if (!f.date || !f.start) e.date = 'בחרו תאריך ושעה'
    else if (startIso && new Date(startIso).getTime() < Date.now()) e.date = 'המועד חייב להיות בעתיד'
    for (const k of ['maps_url', 'menu_url', 'website_url'] as const) if (!urlOk(f[k])) e[k] = 'קישור צריך להתחיל ב-https://'
    if (f.budget && (isNaN(Number(f.budget)) || Number(f.budget) < 0)) e.budget = 'תקציב לא תקין'
    setErrors(e)
    if (Object.keys(e).length) { toast(Object.values(e)[0], 'error'); return false }
    return true
  }

  const payload = () => ({
    client_request_id: requestId.current, title: f.title.trim(), activity_type: f.activity_type, place_id: f.place_id,
    place_name: f.place_name, address: f.address, starts_at: startIso, ends_at: endIso, image_path: f.image_path,
    maps_url: f.maps_url.trim(), menu_url: f.menu_url.trim(), website_url: f.website_url.trim(), budget: f.budget,
    dress_code: f.dress_code, is_booked: f.is_booked, personal_message: f.personal_message, reminder_offsets: f.reminder_offsets,
    is_surprise: f.is_surprise, hidden_fields: f.is_surprise ? f.hidden_fields : [], reveal_mode: f.reveal_mode,
    surprise_hints: f.is_surprise ? f.surprise_hints : [],
  })

  const submit = () => run(async () => {
    if (!validate()) return
    let dateId = id
    if (editing) {
      const { error } = await supabase.rpc('update_date', { p_id: id, p: payload() })
      if (error) throw error
    } else {
      const { data, error } = await supabase.rpc('create_date', { p: payload() })
      if (error) throw error
      dateId = data as string
      const wish = sp.get('wish')
      if (wish) await supabase.from('wishlist').update({ date_id: dateId }).eq('id', wish)
    }
    void kickPush()
    await reload()
    setStep('done')
    setTimeout(() => nav(`/dates/${dateId}`, { replace: true }), 1700)
  })

  const addCustom = () => {
    const n = Number(customMin.n)
    if (!n || n <= 0) return
    const min = customMin.unit === 'days' ? n * 1440 : customMin.unit === 'hours' ? n * 60 : n
    if (min > 86400) return toast('תזכורת עד 60 יום לפני', 'error')
    if (!f.reminder_offsets.includes(min)) set('reminder_offsets', [...f.reminder_offsets, min].sort((a, b) => b - a))
    setCustomMin({ ...customMin, n: '' })
  }

  if (editing && loading) return null

  if (step === 'done') return (
    <div className="grid min-h-[80dvh] place-items-center px-6 text-center">
      <FloatingHearts />
      <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring' }}>
        <div className="mx-auto grid h-24 w-24 place-items-center rounded-full bg-gradient-to-br from-rose to-peach shadow-glow">
          <Check className="h-12 w-12 text-white" />
        </div>
        <h2 className="mt-5 text-2xl font-bold">{editing ? 'הדייט עודכן!' : 'ההזמנה נשלחה! ❤️'}</h2>
        <p className="mt-1 text-muted">{partner?.display_name} {g(partner?.gender, 'יקבל', 'תקבל')} התראה עכשיו</p>
      </motion.div>
    </div>
  )

  return (
    <div className="mx-auto max-w-2xl px-4">
      <PageHeader back title={editing ? 'עריכת דייט' : 'דייט חדש'} subtitle={partner ? `ההזמנה תישלח ל${partner.display_name}` : undefined} />

      <AnimatePresence mode="wait">
        {step === 'form' ? (
          <motion.div key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-5">
            <div>
              <span className="label">סוג הבילוי</span>
              <div className="grid grid-cols-4 gap-2">
                {ACTIVITIES.map((a) => (
                  <button key={a.key} type="button" onClick={() => set('activity_type', a.key)}
                    className={clsx('flex flex-col items-center gap-1.5 rounded-2xl border px-1 py-3 text-[12px] transition',
                      f.activity_type === a.key ? 'border-rose bg-rose/20' : 'border-line/10 bg-card/60 text-muted')}>
                    <a.icon className="h-5 w-5" />{a.label}
                  </button>
                ))}
              </div>
            </div>

            <Field label="שם הדייט"><Input value={f.title} maxLength={120} onChange={(e) => set('title', e.target.value)} placeholder="ערב איטלקי בתל אביב" className={errors.title && 'border-red-400'} /></Field>

            <Card className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-semibold"><MapPin className="h-4 w-4 text-peach" /> המקום</span>
                <button type="button" onClick={() => setPlacesOpen(true)} className="text-sm font-medium text-peach">בחירה מהמקומות שלנו</button>
              </div>
              <Field label="שם המקום"><Input value={f.place_name} maxLength={120} onChange={(e) => { set('place_name', e.target.value); set('place_id', null) }} /></Field>
              <Field label="כתובת"><Input value={f.address} maxLength={200} onChange={(e) => set('address', e.target.value)} /></Field>
              <Field label="קישור ל-Google Maps"><Input dir="ltr" inputMode="url" value={f.maps_url} onChange={(e) => set('maps_url', e.target.value)} placeholder="https://maps.app.goo.gl/…" className={errors.maps_url && 'border-red-400'} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="קישור לתפריט"><Input dir="ltr" inputMode="url" value={f.menu_url} onChange={(e) => set('menu_url', e.target.value)} placeholder="https://" /></Field>
                <Field label="אתר המקום"><Input dir="ltr" inputMode="url" value={f.website_url} onChange={(e) => set('website_url', e.target.value)} placeholder="https://" /></Field>
              </div>
            </Card>

            <Card className="space-y-4">
              <span className="flex items-center gap-2 font-semibold"><CalendarDays className="h-4 w-4 text-peach" /> מתי</span>
              <Field label="תאריך"><Input type="date" min={todayInIsrael()} value={f.date} onChange={(e) => set('date', e.target.value)} className={errors.date && 'border-red-400'} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="שעת התחלה"><Input type="time" value={f.start} onChange={(e) => set('start', e.target.value)} /></Field>
                <Field label="שעת סיום (רשות)"><Input type="time" value={f.end} onChange={(e) => set('end', e.target.value)} /></Field>
              </div>
              {errors.date && <p className="text-sm text-red-300">{errors.date}</p>}
            </Card>

            <ImagePicker bucket="dates" value={f.image_path} onChange={(p) => set('image_path', p)} label="תמונה לדייט (רשות)" />

            <div className="grid grid-cols-2 gap-3">
              <Field label="תקציב משוער לזוג (₪)"><Input inputMode="decimal" value={f.budget} onChange={(e) => set('budget', e.target.value.replace(/[^\d.]/g, ''))} /></Field>
              <Field label="קוד לבוש"><Input value={f.dress_code} maxLength={120} onChange={(e) => set('dress_code', e.target.value)} placeholder="אלגנטי, נוח…" /></Field>
            </div>
            <Card className="py-2"><Toggle checked={f.is_booked} onChange={(v) => set('is_booked', v)} label="כבר הזמנתי מקום" /></Card>

            <Field label={`הודעה אישית ל${partner?.display_name ?? ''}`}><Textarea maxLength={1000} value={f.personal_message} onChange={(e) => set('personal_message', e.target.value)} placeholder="מחכה כבר לראות אותך…" /></Field>

            <Card className="space-y-3">
              <span className="flex items-center gap-2 font-semibold"><Bell className="h-4 w-4 text-peach" /> תזכורות לשנינו</span>
              <div className="flex flex-wrap gap-2">
                {REMINDER_OPTIONS.map((r) => (
                  <Chip key={r.min} active={f.reminder_offsets.includes(r.min)}
                    onClick={() => set('reminder_offsets', f.reminder_offsets.includes(r.min) ? f.reminder_offsets.filter((x) => x !== r.min) : [...f.reminder_offsets, r.min].sort((a, b) => b - a))}>
                    {r.label}
                  </Chip>
                ))}
                {f.reminder_offsets.filter((m) => !REMINDER_OPTIONS.some((r) => r.min === m)).map((m) => (
                  <Chip key={m} active onClick={() => set('reminder_offsets', f.reminder_offsets.filter((x) => x !== m))}>{reminderLabel(m)} <X className="h-3 w-3" /></Chip>
                ))}
              </div>
              <div className="flex gap-2">
                <Input inputMode="numeric" value={customMin.n} onChange={(e) => setCustomMin({ ...customMin, n: e.target.value.replace(/\D/g, '') })} placeholder="תזכורת מותאמת" className="flex-1" />
                <select value={customMin.unit} onChange={(e) => setCustomMin({ ...customMin, unit: e.target.value as 'hours' })} className="input w-28">
                  <option value="minutes">דקות</option><option value="hours">שעות</option><option value="days">ימים</option>
                </select>
                <Button type="button" variant="secondary" icon={Plus} onClick={addCustom} aria-label="הוספת תזכורת" />
              </div>
            </Card>

            <Card className={clsx('space-y-4', f.is_surprise && 'border-peach/40 bg-gradient-to-br from-card to-rose/15')}>
              <Toggle checked={f.is_surprise} onChange={(v) => set('is_surprise', v)} label="🎁 דייט בהפתעה" desc="הפרטים שתבחרו יוסתרו עד מועד החשיפה" />
              {f.is_surprise && (
                <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="space-y-4">
                  <div>
                    <span className="label">מה להסתיר?</span>
                    <div className="flex flex-wrap gap-2">
                      {HIDEABLE.map((h) => (
                        <Chip key={h.key} active={f.hidden_fields.includes(h.key)}
                          onClick={() => set('hidden_fields', f.hidden_fields.includes(h.key) ? f.hidden_fields.filter((x) => x !== h.key) : [...f.hidden_fields, h.key])}>
                          {h.label}
                        </Chip>
                      ))}
                    </div>
                  </div>
                  <div>
                    <span className="label">מתי לחשוף?</span>
                    <div className="flex flex-wrap gap-2">
                      {REVEAL_MODES.map((r) => <Chip key={r.key} active={f.reveal_mode === r.key} onClick={() => set('reveal_mode', r.key)}>{r.label}</Chip>)}
                    </div>
                  </div>
                  <div>
                    <span className="label">רמזים שתרצו לחשוף ({f.surprise_hints.length}/5)</span>
                    <div className="flex gap-2">
                      <Input value={hint} maxLength={200} onChange={(e) => setHint(e.target.value)} placeholder="להביא בגד ים 👙" className="flex-1"
                        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (hint.trim() && f.surprise_hints.length < 5) { set('surprise_hints', [...f.surprise_hints, hint.trim()]); setHint('') } } }} />
                      <Button type="button" variant="secondary" icon={Plus} aria-label="הוספת רמז"
                        onClick={() => { if (hint.trim() && f.surprise_hints.length < 5) { set('surprise_hints', [...f.surprise_hints, hint.trim()]); setHint('') } }} />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {f.surprise_hints.map((h, i) => <Chip key={i} active onClick={() => set('surprise_hints', f.surprise_hints.filter((_, j) => j !== i))}>{h} <X className="h-3 w-3" /></Chip>)}
                    </div>
                  </div>
                </motion.div>
              )}
            </Card>

            <Button className="w-full" icon={Eye} onClick={() => validate() && setStep('preview')}>תצוגה מקדימה</Button>
          </motion.div>
        ) : (
          <motion.div key="preview" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-5">
            <p className="text-center text-sm text-muted">ככה {partner?.display_name} {g(partner?.gender, 'יראה', 'תראה')} את ההזמנה</p>
            <InvitePreview f={f} fromName={me.display_name} fromGender={me.gender} startIso={startIso!} />
            <div className="flex gap-3">
              <Button variant="secondary" className="flex-1" onClick={() => setStep('form')}>חזרה לעריכה</Button>
              <Button className="flex-[2]" icon={Send} loading={busy} onClick={submit}>{editing ? 'שמירת שינויים' : 'שליחת הזמנה לדייט ❤️'}</Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <PlacePickerSheet open={placesOpen} onClose={() => setPlacesOpen(false)} onPick={applyPlace} />
    </div>
  )
}

function InvitePreview({ f, fromName, fromGender, startIso }: { f: Form; fromName: string; fromGender: 'm' | 'f'; startIso: string }) {
  const hide = (k: HiddenField) => f.is_surprise && f.hidden_fields.includes(k)
  const act = activityOf(f.activity_type)
  return (
    <div className="overflow-hidden rounded-4xl border border-peach/20 bg-gradient-to-b from-rose/30 to-card shadow-soft">
      <div className="h-44">
        {f.image_path && !hide('image') ? <SignedImage bucket="dates" path={f.image_path} className="h-full w-full" /> : (
          <div className="grid h-full place-items-center bg-gradient-to-br from-rose/70 to-peach/40">
            {f.is_surprise ? <Gift className="h-14 w-14 text-white" /> : act ? <act.icon className="h-14 w-14 text-white" /> : <Heart className="h-14 w-14 text-white" />}
          </div>
        )}
      </div>
      <div className="space-y-3 p-5">
        <p className="text-sm text-peach">{f.is_surprise ? `${fromName} ${g(fromGender, 'הכין', 'הכינה')} לך הפתעה 🎁` : `${fromName} ${g(fromGender, 'מזמין', 'מזמינה')} אותך לדייט! ❤️`}</p>
        <h3 className="text-2xl font-bold">{f.title}</h3>
        <p className="text-muted">{formatDate(startIso)} · {formatTime(startIso)}</p>
        <div className="space-y-1.5 text-sm">
          {!hide('activity_type') && act && <p className="flex items-center gap-2"><act.icon className="h-4 w-4 text-peach" /> {act.label}</p>}
          {f.place_name && !hide('place_name') && <p className="flex items-center gap-2"><MapPin className="h-4 w-4 text-peach" /> {f.place_name}{f.address && !hide('address') ? ` · ${f.address}` : ''}</p>}
          {f.dress_code && <p className="flex items-center gap-2"><Shirt className="h-4 w-4 text-peach" /> {f.dress_code}</p>}
          {f.budget && !hide('budget') && <p className="flex items-center gap-2"><Wallet className="h-4 w-4 text-peach" /> ₪{f.budget}</p>}
          {(f.maps_url || f.menu_url) && !hide('place_name') && !hide('address') && <p className="flex items-center gap-2"><Link2 className="h-4 w-4 text-peach" /> קישורים מצורפים</p>}
        </div>
        {f.is_surprise && f.hidden_fields.length > 0 && <p className="rounded-2xl bg-black/20 p-3 text-sm text-muted">מוסתר עד החשיפה: {f.hidden_fields.map((h) => HIDEABLE.find((x) => x.key === h)?.label).join(', ')}</p>}
        {f.surprise_hints.length > 0 && <div className="flex flex-wrap gap-2">{f.surprise_hints.map((h, i) => <span key={i} className="rounded-full bg-peach/15 px-3 py-1 text-sm text-peach">💡 {h}</span>)}</div>}
        {f.personal_message && <p className="rounded-2xl bg-black/20 p-4 italic">"{f.personal_message}"</p>}
      </div>
    </div>
  )
}

export function PlacePickerSheet({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (p: Place) => void }) {
  const [places, setPlaces] = useState<Place[]>([])
  const [q, setQ] = useState('')
  useEffect(() => {
    if (open) supabase.from('places').select('*').order('created_at', { ascending: false }).then(({ data }) => setPlaces((data ?? []) as Place[]))
  }, [open])
  const list = places.filter((p) => !q || p.name.includes(q) || p.city?.includes(q))
  return (
    <Sheet open={open} onClose={onClose} title="המקומות שלנו">
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש" className="pr-11" />
      </div>
      <div className="space-y-2">
        {list.length === 0 && <p className="py-6 text-center text-sm text-muted">אין מקומות עדיין. אפשר להוסיף במסך "המקומות שלנו".</p>}
        {list.map((p) => {
          const c = categoryOf(p.category)
          return (
            <button key={p.id} onClick={() => onPick(p)} className="flex w-full items-center gap-3 rounded-2xl bg-card p-2.5 text-right">
              <SignedImage bucket="places" path={p.image_path} className="h-14 w-14 rounded-xl"
                fallback={<div className="grid h-14 w-14 place-items-center rounded-xl bg-rose/20">{c && <c.icon className="h-6 w-6 text-peach" />}</div>} />
              <div className="min-w-0 flex-1"><p className="truncate font-medium">{p.name}</p><p className="truncate text-xs text-muted">{c?.label}{p.city ? ` · ${p.city}` : ''}</p></div>
            </button>
          )
        })}
      </div>
    </Sheet>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, ChevronLeft, List, CalendarDays, Plus, Cake, Heart, Star, Trash2, CalendarPlus } from 'lucide-react'
import clsx from 'clsx'
import { supabase } from '../lib/supabase'
import { useMe } from '../context/AuthContext'
import { useDates } from '../context/DatesContext'
import { useSubmitGuard } from '../hooks/useSubmitGuard'
import { useToast } from '../context/ToastContext'
import { STATUS } from '../lib/constants'
import type { DateItem, SpecialEvent } from '../lib/types'
import { formatMonth, todayInIsrael, utcToJerusalem, jerusalemToUtc } from '../lib/time'
import { downloadIcs } from '../lib/ics'
import { Button, Chip, Field, Input, PageHeader, Sheet, Textarea, Toggle } from '../components/ui'
import { DateCard } from '../components/DateCard'

type Entry = { kind: 'date'; date: DateItem } | { kind: 'event'; ev: SpecialEvent; label: string; color: string }
const EV_STYLE = { birthday: { icon: Cake, color: '#E8B6A9', label: 'יום הולדת' }, anniversary: { icon: Heart, color: '#B66C78', label: 'יום שנה' }, special: { icon: Star, color: '#A7D9B0', label: 'אירוע מיוחד' } }
const WEEKDAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳']
const pad = (n: number) => String(n).padStart(2, '0')

export default function Calendar() {
  const { dates } = useDates()
  const { coupleSettings } = useMe()
  const today = todayInIsrael()
  const [y0, m0] = today.split('-').map(Number)
  const [ym, setYm] = useState({ y: y0, m: m0 })
  const [view, setView] = useState<'month' | 'list'>('month')
  const [selected, setSelected] = useState(today)
  const [events, setEvents] = useState<SpecialEvent[]>([])
  const [addOpen, setAddOpen] = useState(false)

  const loadEvents = () => supabase.from('special_events').select('*').order('event_date').then(({ data }) => setEvents((data ?? []) as SpecialEvent[]))
  useEffect(() => { void loadEvents() }, [])

  const allEvents = useMemo(() => {
    const list = [...events]
    if (coupleSettings?.together_since) list.push({ id: 'together', title: 'יום השנה שלנו ❤️', kind: 'anniversary', event_date: coupleSettings.together_since, recurring_yearly: true, notes: null })
    return list
  }, [events, coupleSettings])

  const byDay = useMemo(() => {
    const map: Record<string, Entry[]> = {}
    const add = (k: string, e: Entry) => (map[k] ??= []).push(e)
    for (const d of dates) if (d.status !== 'declined') add(utcToJerusalem(d.starts_at).date, { kind: 'date', date: d })
    for (const ev of allEvents) {
      const [ey, em, ed] = ev.event_date.split('-')
      if (ev.recurring_yearly) { for (const yy of [ym.y - 1, ym.y, ym.y + 1]) if (yy >= Number(ey)) add(`${yy}-${em}-${ed}`, { kind: 'event', ev, label: ev.title, color: EV_STYLE[ev.kind].color }) }
      else add(ev.event_date, { kind: 'event', ev, label: ev.title, color: EV_STYLE[ev.kind].color })
    }
    return map
  }, [dates, allEvents, ym.y])

  const first = new Date(Date.UTC(ym.y, ym.m - 1, 1))
  const daysInMonth = new Date(Date.UTC(ym.y, ym.m, 0)).getUTCDate()
  const lead = first.getUTCDay()
  const cells = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => `${ym.y}-${pad(ym.m)}-${pad(i + 1)}`)]
  const move = (d: number) => setYm(({ y, m }) => { const n = m + d; return n < 1 ? { y: y - 1, m: 12 } : n > 12 ? { y: y + 1, m: 1 } : { y, m: n } })

  const listDays = Object.keys(byDay).filter((k) => k >= today).sort().slice(0, 60)

  return (
    <div className="mx-auto max-w-2xl px-4">
      <PageHeader back title="היומן שלנו" action={
        <div className="flex gap-2">
          <button onClick={() => setView(view === 'month' ? 'list' : 'month')} aria-label="החלפת תצוגה" className="grid h-11 w-11 place-items-center rounded-2xl border border-line/10 bg-card/70">
            {view === 'month' ? <List className="h-5 w-5" /> : <CalendarDays className="h-5 w-5" />}
          </button>
          <button onClick={() => setAddOpen(true)} aria-label="אירוע חדש" className="grid h-11 w-11 place-items-center rounded-2xl bg-rose text-white"><Plus className="h-5 w-5" /></button>
        </div>
      } />

      <div className="no-scrollbar -mx-4 mb-4 flex gap-3 overflow-x-auto px-4 text-xs text-muted">
        {(['approved', 'pending', 'alternative_proposed', 'completed', 'cancelled'] as const).map((s) => (
          <span key={s} className="flex shrink-0 items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: STATUS[s].dot }} />{STATUS[s].label}</span>
        ))}
        <span className="flex shrink-0 items-center gap-1"><span className="h-2 w-2 rounded-full bg-peach" />ימי הולדת</span>
      </div>

      {view === 'month' ? (
        <>
          <div className="card p-4">
            <div className="mb-3 flex items-center justify-between">
              <button onClick={() => move(-1)} aria-label="חודש קודם" className="grid h-10 w-10 place-items-center rounded-xl bg-line/5"><ChevronRight className="h-5 w-5" /></button>
              <p className="text-lg font-semibold">{formatMonth(new Date(Date.UTC(ym.y, ym.m - 1, 15)))}</p>
              <button onClick={() => move(1)} aria-label="חודש הבא" className="grid h-10 w-10 place-items-center rounded-xl bg-line/5"><ChevronLeft className="h-5 w-5" /></button>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted">{WEEKDAYS.map((w) => <span key={w} className="py-1">{w}</span>)}</div>
            <div className="grid grid-cols-7 gap-1">
              {cells.map((c, i) => c === null ? <span key={i} /> : (
                <button key={c} onClick={() => setSelected(c)}
                  className={clsx('flex aspect-square flex-col items-center justify-center gap-1 rounded-xl text-sm transition',
                    selected === c ? 'bg-rose text-white' : c === today ? 'bg-rose/20' : 'hover:bg-line/5')}>
                  {Number(c.slice(8))}
                  <span className="flex h-1.5 gap-0.5">
                    {(byDay[c] ?? []).slice(0, 3).map((e, j) => <span key={j} className="h-1.5 w-1.5 rounded-full" style={{ background: e.kind === 'date' ? STATUS[e.date.status].dot : e.color }} />)}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="mt-4 space-y-3">
            {(byDay[selected] ?? []).length === 0 ? (
              <div className="flex items-center justify-between rounded-3xl border border-dashed border-line/15 p-4 text-sm text-muted">
                <span>אין כלום ביום הזה</span>
                <Link to="/dates/new" className="font-medium text-peach">לתכנן דייט?</Link>
              </div>
            ) : byDay[selected].map((e, i) => <EntryRow key={i} e={e} onDeleted={loadEvents} />)}
          </div>
        </>
      ) : (
        <div className="space-y-5">
          {listDays.length === 0 && <p className="py-10 text-center text-muted">אין אירועים קרובים</p>}
          {listDays.map((day) => (
            <div key={day}>
              <p className="mb-2 text-sm font-semibold text-muted">{new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(day + 'T12:00:00Z'))}</p>
              <div className="space-y-2">{byDay[day].map((e, i) => <EntryRow key={i} e={e} onDeleted={loadEvents} />)}</div>
            </div>
          ))}
        </div>
      )}

      <AddEventSheet open={addOpen} onClose={() => setAddOpen(false)} onSaved={() => { setAddOpen(false); void loadEvents() }} />
    </div>
  )
}

function EntryRow({ e, onDeleted }: { e: Entry; onDeleted: () => void }) {
  const { run } = useSubmitGuard()
  if (e.kind === 'date') return <DateCard date={e.date} />
  const st = EV_STYLE[e.ev.kind]
  return (
    <div className="card flex items-center gap-3 p-3">
      <div className="grid h-11 w-11 place-items-center rounded-2xl" style={{ background: st.color + '33' }}><st.icon className="h-5 w-5" style={{ color: st.color }} /></div>
      <div className="flex-1"><p className="font-medium">{e.label}</p><p className="text-xs text-muted">{st.label}{e.ev.recurring_yearly ? ' · כל שנה' : ''}</p></div>
      <button aria-label="הוספה ליומן" onClick={() => downloadIcs({ uid: e.ev.id, title: e.label, start: jerusalemToUtc(e.ev.event_date, '09:00'), end: jerusalemToUtc(e.ev.event_date, '10:00') })} className="p-2 text-muted"><CalendarPlus className="h-4 w-4" /></button>
      {e.ev.id !== 'together' && (
        <button aria-label="מחיקה" onClick={() => run(async () => {
          if (!confirm('למחוק את האירוע?')) return
          const { error } = await supabase.from('special_events').delete().eq('id', e.ev.id); if (error) throw error; onDeleted()
        })} className="p-2 text-muted"><Trash2 className="h-4 w-4" /></button>
      )}
    </div>
  )
}

function AddEventSheet({ open, onClose, onSaved }: { open: boolean; onClose: () => void; onSaved: () => void }) {
  const { coupleId, uid } = useMe()
  const toast = useToast()
  const { busy, run } = useSubmitGuard()
  const [f, setF] = useState({ title: '', kind: 'birthday' as SpecialEvent['kind'], event_date: '', recurring_yearly: true, notes: '' })
  const save = () => run(async () => {
    if (!f.title.trim() || !f.event_date) return toast('צריך שם ותאריך', 'error')
    const { error } = await supabase.from('special_events').insert({ ...f, title: f.title.trim(), notes: f.notes || null, couple_id: coupleId, created_by: uid })
    if (error) throw error
    setF({ title: '', kind: 'birthday', event_date: '', recurring_yearly: true, notes: '' })
    toast('נוסף ליומן'); onSaved()
  })
  return (
    <Sheet open={open} onClose={onClose} title="אירוע מיוחד">
      <div className="space-y-4">
        <div className="flex gap-2">{(Object.keys(EV_STYLE) as SpecialEvent['kind'][]).map((k) => <Chip key={k} icon={EV_STYLE[k].icon} active={f.kind === k} onClick={() => setF({ ...f, kind: k })}>{EV_STYLE[k].label}</Chip>)}</div>
        <Field label="שם"><Input value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="יום ההולדת של שני" /></Field>
        <Field label="תאריך"><Input type="date" value={f.event_date} onChange={(e) => setF({ ...f, event_date: e.target.value })} /></Field>
        <Toggle checked={f.recurring_yearly} onChange={(v) => setF({ ...f, recurring_yearly: v })} label="חוזר כל שנה" />
        <Field label="הערות"><Textarea maxLength={500} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
        <Button className="w-full" loading={busy} onClick={save}>שמירה</Button>
      </div>
    </Sheet>
  )
}

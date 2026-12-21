import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Plus, Sparkles, Check, CalendarPlus, Trash2, Link2, RotateCcw } from 'lucide-react'
import clsx from 'clsx'
import { supabase } from '../lib/supabase'
import { useMe } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useSubmitGuard } from '../hooks/useSubmitGuard'
import { WISH_CATEGORIES } from '../lib/constants'
import type { WishCategory, WishItem } from '../lib/types'
import { formatFull } from '../lib/time'
import { Button, Chip, EmptyState, Field, Input, PageHeader, Sheet, SignedImage, Skeleton, Textarea } from '../components/ui'
import { ImagePicker } from '../components/ImagePicker'
import { FloatingHearts } from '../components/Effects'

export default function Wishlist() {
  const { coupleId, uid, profileOf } = useMe()
  const nav = useNavigate()
  const toast = useToast()
  const { busy, run } = useSubmitGuard()
  const [items, setItems] = useState<WishItem[]>([])
  const [loading, setLoading] = useState(true)
  const [cat, setCat] = useState<WishCategory | 'all'>('all')
  const [showDone, setShowDone] = useState(false)
  const [open, setOpen] = useState(false)
  const [hearts, setHearts] = useState(false)
  const [f, setF] = useState({ title: '', category: 'together' as WishCategory, notes: '', url: '', image_path: null as string | null })

  const load = () => supabase.from('wishlist').select('*').order('created_at', { ascending: false }).then(({ data }) => { setItems((data ?? []) as WishItem[]); setLoading(false) })
  useEffect(() => { void load() }, [])

  const add = () => run(async () => {
    if (!f.title.trim()) return toast('מה החלום?', 'error')
    if (f.url && !/^https?:\/\/\S+$/i.test(f.url.trim())) return toast('קישור צריך להתחיל ב-https://', 'error')
    const { error } = await supabase.from('wishlist').insert({ couple_id: coupleId, created_by: uid, title: f.title.trim(), category: f.category, notes: f.notes.trim() || null, url: f.url.trim() || null, image_path: f.image_path })
    if (error) throw error
    setF({ title: '', category: 'together', notes: '', url: '', image_path: null }); setOpen(false); toast('נוסף לרשימת החלומות ✨'); void load()
  })
  const toggle = (w: WishItem) => run(async () => {
    const done = !w.completed_at
    const { error } = await supabase.from('wishlist').update({ completed_at: done ? new Date().toISOString() : null, completed_by: done ? uid : null }).eq('id', w.id)
    if (error) throw error
    if (done) { setHearts(true); setTimeout(() => setHearts(false), 3500) }
    void load()
  })
  const del = (w: WishItem) => run(async () => {
    if (!confirm('למחוק מהרשימה?')) return
    const { error } = await supabase.from('wishlist').delete().eq('id', w.id); if (error) throw error; void load()
  })

  const list = items.filter((w) => (cat === 'all' || w.category === cat) && (showDone ? !!w.completed_at : !w.completed_at))

  return (
    <div className="mx-auto max-w-2xl px-4">
      {hearts && <FloatingHearts />}
      <PageHeader back title="רשימת החלומות שלנו" action={<Button icon={Plus} className="px-4" onClick={() => setOpen(true)}>הוספה</Button>} />
      <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
        <Chip active={cat === 'all'} onClick={() => setCat('all')}>הכל</Chip>
        {WISH_CATEGORIES.map((c) => <Chip key={c.key} active={cat === c.key} onClick={() => setCat(c.key)}>{c.label}</Chip>)}
      </div>
      <div className="mb-4 grid grid-cols-2 rounded-2xl bg-card p-1">
        {[false, true].map((v) => (
          <button key={String(v)} onClick={() => setShowDone(v)} className={clsx('rounded-xl py-2 text-sm', showDone === v ? 'bg-rose text-white' : 'text-muted')}>
            {v ? `הגשמנו (${items.filter((i) => i.completed_at).length})` : `חולמים (${items.filter((i) => !i.completed_at).length})`}
          </button>
        ))}
      </div>
      {loading ? <Skeleton className="h-40" /> : list.length === 0 ? (
        <EmptyState icon={Sparkles} title={showDone ? 'עוד לא הגשמנו כלום מהרשימה' : 'הרשימה ריקה'} text={showDone ? '' : 'מסעדות, יעדים, חוויות – כל מה שנרצה לעשות יחד'} />
      ) : (
        <div className="space-y-3">
          {list.map((w) => (
            <motion.div key={w.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={clsx('card overflow-hidden p-0', w.completed_at && 'opacity-80')}>
              {w.image_path && <SignedImage bucket="wishlist" path={w.image_path} className="h-36 w-full" />}
              <div className="flex items-start gap-3 p-4">
                <button onClick={() => toggle(w)} aria-label="סימון כהושלם" disabled={busy}
                  className={clsx('mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border-2', w.completed_at ? 'border-mint bg-mint text-ink' : 'border-line/30')}>
                  {w.completed_at ? <Check className="h-4 w-4" /> : null}
                </button>
                <div className="min-w-0 flex-1">
                  <p className={clsx('font-semibold', w.completed_at && 'line-through')}>{w.title}</p>
                  <p className="text-xs text-muted">{WISH_CATEGORIES.find((c) => c.key === w.category)?.label} · {profileOf(w.created_by)?.display_name}
                    {w.completed_at && ` · הוגשם ${formatFull(w.completed_at)}`}</p>
                  {w.notes && <p className="mt-1 text-sm text-muted">{w.notes}</p>}
                  {w.url && <a href={w.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-sm text-peach"><Link2 className="h-3.5 w-3.5" /> קישור</a>}
                </div>
              </div>
              <div className="flex border-t border-line/5">
                {!w.completed_at && <button onClick={() => nav(`/dates/new?title=${encodeURIComponent(w.title)}&wish=${w.id}`)} className="flex flex-1 items-center justify-center gap-1.5 py-3 text-sm text-peach"><CalendarPlus className="h-4 w-4" /> ליצור דייט</button>}
                {w.date_id && <button onClick={() => nav(`/dates/${w.date_id}`)} className="flex flex-1 items-center justify-center gap-1.5 py-3 text-sm">לדייט</button>}
                {w.completed_at && <button onClick={() => toggle(w)} className="flex flex-1 items-center justify-center gap-1.5 py-3 text-sm text-muted"><RotateCcw className="h-4 w-4" /> החזרה</button>}
                <button onClick={() => del(w)} aria-label="מחיקה" className="px-5 py-3 text-muted"><Trash2 className="h-4 w-4" /></button>
              </div>
            </motion.div>
          ))}
        </div>
      )}

      <Sheet open={open} onClose={() => setOpen(false)} title="חלום חדש">
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">{WISH_CATEGORIES.map((c) => <Chip key={c.key} active={f.category === c.key} onClick={() => setF({ ...f, category: c.key })}>{c.label}</Chip>)}</div>
          <Field label="מה החלום?"><Input value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="סופ״ש ברומא" /></Field>
          <Field label="פרטים"><Textarea maxLength={1000} value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
          <Field label="קישור"><Input dir="ltr" inputMode="url" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://" /></Field>
          <ImagePicker bucket="wishlist" value={f.image_path} onChange={(p) => setF({ ...f, image_path: p })} className="h-36" />
          <Button className="w-full" loading={busy} onClick={add}>הוספה לרשימה</Button>
        </div>
      </Sheet>
    </div>
  )
}

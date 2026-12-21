import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Plus, MapPin, Search, Heart, Map, Camera as Instagram, BookOpen, Globe, CalendarPlus, Pencil, Trash2, CheckCircle2, Sparkles, Shuffle } from 'lucide-react'
import clsx from 'clsx'
import { supabase } from '../lib/supabase'
import { useMe } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useSubmitGuard } from '../hooks/useSubmitGuard'
import { PLACE_CATEGORIES, PRICE_LABELS, categoryOf } from '../lib/constants'
import type { Place, PlaceCategory } from '../lib/types'
import { Button, Chip, EmptyState, Field, Input, PageHeader, Select, Sheet, SignedImage, Skeleton, Textarea, Toggle } from '../components/ui'
import { ImagePicker } from '../components/ImagePicker'

type VisitFilter = 'all' | 'not_visited' | 'visited' | 'both_like'

export default function Places() {
  const { profileOf } = useMe()
  const [sp, setSp] = useSearchParams()
  const nav = useNavigate()
  const [places, setPlaces] = useState<Place[]>([])
  const [matchIds, setMatchIds] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [q, setQ] = useState('')
  const [cat, setCat] = useState<PlaceCategory | 'all'>('all')
  const [city, setCity] = useState('')
  const [price, setPrice] = useState(0)
  const [visit, setVisit] = useState<VisitFilter>('all')
  const [editing, setEditing] = useState<Place | 'new' | null>(null)
  const openId = sp.get('id')
  const open = places.find((p) => p.id === openId) ?? null

  const load = async () => {
    const [{ data }, { data: m }] = await Promise.all([
      supabase.from('places').select('*').order('created_at', { ascending: false }),
      supabase.from('matches').select('place_id'),
    ])
    setPlaces((data ?? []) as Place[])
    setMatchIds(new Set((m ?? []).map((x) => x.place_id as string)))
    setLoading(false)
  }
  useEffect(() => {
    void load()
    const ch = supabase.channel('places-list')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'places' }, () => void load())
      .subscribe()
    return () => { void supabase.removeChannel(ch) }
  }, [])

  const cities = useMemo(() => [...new Set(places.map((p) => p.city).filter(Boolean) as string[])].sort(), [places])
  const list = places.filter((p) =>
    (cat === 'all' || p.category === cat) && (!city || p.city === city) && (!price || p.price_range === price) &&
    (!q || p.name.toLowerCase().includes(q.toLowerCase()) || p.notes?.includes(q)) &&
    (visit === 'all' || (visit === 'visited' ? p.visited : visit === 'not_visited' ? !p.visited : matchIds.has(p.id))))

  return (
    <div className="mx-auto max-w-3xl px-4">
      <PageHeader title="המקומות שלנו" subtitle={`${places.length} מקומות ברשימה`}
        action={<Button icon={Plus} onClick={() => setEditing('new')} className="px-4">הוספה</Button>} />

      <div className="mb-3 grid grid-cols-2 gap-2">
        <Button variant="secondary" icon={Sparkles} onClick={() => nav('/match')}>התאמה זוגית</Button>
        <Button variant="secondary" icon={Shuffle} onClick={() => nav('/wheel')}>הגרלה</Button>
      </div>

      <div className="relative mb-3">
        <Search className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="חיפוש מקום" className="pr-11" />
      </div>
      <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
        <Chip active={cat === 'all'} onClick={() => setCat('all')}>הכל</Chip>
        {PLACE_CATEGORIES.map((c) => <Chip key={c.key} icon={c.icon} active={cat === c.key} onClick={() => setCat(c.key)}>{c.label}</Chip>)}
      </div>
      <div className="mb-4 grid grid-cols-3 gap-2">
        <Select value={city} onChange={(e) => setCity(e.target.value)}><option value="">כל הערים</option>{cities.map((c) => <option key={c}>{c}</option>)}</Select>
        <Select value={price} onChange={(e) => setPrice(Number(e.target.value))}><option value={0}>כל המחירים</option>{[1, 2, 3, 4].map((p) => <option key={p} value={p}>{PRICE_LABELS[p]}</option>)}</Select>
        <Select value={visit} onChange={(e) => setVisit(e.target.value as VisitFilter)}>
          <option value="all">הכל</option><option value="not_visited">טרם ביקרנו</option><option value="visited">ביקרנו</option><option value="both_like">ששנינו אוהבים</option>
        </Select>
      </div>

      {loading ? <div className="grid grid-cols-2 gap-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-56" />)}</div>
        : list.length === 0 ? <EmptyState icon={MapPin} title={places.length ? 'לא נמצאו מקומות' : 'עוד אין מקומות'} text={places.length ? 'נסו לשנות את הסינון' : 'הוסיפו מקום שתרצו לבקר בו יחד'}
          action={!places.length && <Button icon={Plus} onClick={() => setEditing('new')}>הוספת מקום</Button>} />
          : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {list.map((p, i) => {
                const c = categoryOf(p.category)
                return (
                  <motion.button key={p.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 12) * 0.03 }}
                    onClick={() => setSp({ id: p.id })} className="card overflow-hidden p-0 text-right">
                    <div className="relative h-32">
                      <SignedImage bucket="places" path={p.image_path} className="h-full w-full"
                        fallback={<div className="grid h-full place-items-center bg-gradient-to-br from-rose/50 to-peach/30">{c && <c.icon className="h-10 w-10 text-white/80" strokeWidth={1.4} />}</div>} />
                      {matchIds.has(p.id) && <span className="absolute left-2 top-2 rounded-full bg-rose px-2 py-0.5 text-[11px] text-white">💞 התאמה</span>}
                      {p.visited && <span className="absolute right-2 top-2 rounded-full bg-mint px-2 py-0.5 text-[11px] text-ink">ביקרנו</span>}
                    </div>
                    <div className="p-3">
                      <p className="truncate font-semibold">{p.name}</p>
                      <p className="truncate text-xs text-muted">{c?.label}{p.city ? ` · ${p.city}` : ''}{p.price_range ? ` · ${PRICE_LABELS[p.price_range]}` : ''}</p>
                    </div>
                  </motion.button>
                )
              })}
            </div>
          )}

      <Sheet open={!!open} onClose={() => setSp({})}>
        {open && <PlaceDetail place={open} matched={matchIds.has(open.id)} addedBy={profileOf(open.added_by)?.display_name}
          onEdit={() => { setEditing(open); setSp({}) }} onChanged={load} onClose={() => setSp({})} />}
      </Sheet>
      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing === 'new' ? 'מקום חדש' : 'עריכת מקום'}>
        {editing && <PlaceForm place={editing === 'new' ? null : editing} onDone={() => { setEditing(null); void load() }} />}
      </Sheet>
    </div>
  )
}

function PlaceDetail({ place: p, matched, addedBy, onEdit, onChanged, onClose }: { place: Place; matched: boolean; addedBy?: string; onEdit: () => void; onChanged: () => void; onClose: () => void }) {
  const nav = useNavigate()
  const toast = useToast()
  const { busy, run } = useSubmitGuard()
  const { uid, coupleId } = useMe()
  const c = categoryOf(p.category)
  const links = [
    { url: p.maps_url, icon: Map, label: 'מפות' }, { url: p.instagram_url, icon: Instagram, label: 'אינסטגרם' },
    { url: p.menu_url, icon: BookOpen, label: 'תפריט' }, { url: p.website_url, icon: Globe, label: 'אתר' },
  ].filter((l) => l.url)
  return (
    <div className="space-y-4">
      <div className="-mx-5 -mt-5 h-52 overflow-hidden sm:mx-0 sm:mt-0 sm:rounded-3xl">
        <SignedImage bucket="places" path={p.image_path} className="h-full w-full"
          fallback={<div className="grid h-full place-items-center bg-gradient-to-br from-rose/50 to-peach/30">{c && <c.icon className="h-14 w-14 text-white/80" />}</div>} />
      </div>
      <div>
        <h2 className="text-2xl font-bold">{p.name}</h2>
        <p className="text-muted">{c?.label}{p.city ? ` · ${p.city}` : ''}{p.price_range ? ` · ${PRICE_LABELS[p.price_range]}` : ''}</p>
        {p.address && <p className="mt-1 flex items-center gap-1 text-sm text-muted"><MapPin className="h-4 w-4" /> {p.address}</p>}
        <div className="mt-2 flex flex-wrap gap-2 text-xs">
          {matched && <span className="rounded-full bg-rose/20 px-2.5 py-1 text-peach">💞 שנינו רוצים</span>}
          {p.visited && <span className="rounded-full bg-mint/20 px-2.5 py-1 text-mint">כבר ביקרנו</span>}
          {addedBy && <span className="rounded-full bg-line/5 px-2.5 py-1 text-muted">נוסף ע״י {addedBy}</span>}
        </div>
      </div>
      {p.notes && <p className="rounded-2xl bg-card p-4 text-sm">{p.notes}</p>}
      {links.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {links.map((l) => <a key={l.label} href={l.url!} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-2 text-sm"><l.icon className="h-4 w-4" /> {l.label}</a>)}
        </div>
      )}
      <Button className="w-full" icon={CalendarPlus} onClick={() => nav(`/dates/new?place=${p.id}`)}>תכנון דייט כאן</Button>
      <div className="grid grid-cols-2 gap-2">
        <Button variant="secondary" icon={CheckCircle2} loading={busy} onClick={() => run(async () => {
          const { error } = await supabase.from('places').update({ visited: !p.visited }).eq('id', p.id); if (error) throw error; onChanged()
        })}>{p.visited ? 'עוד לא ביקרנו' : 'ביקרנו!'}</Button>
        <Button variant="secondary" icon={Heart} onClick={() => run(async () => {
          const { error } = await supabase.from('messages').insert({ couple_id: coupleId, sender_id: uid, shared_place_id: p.id }); if (error) throw error
          toast('שותף בצ׳אט'); onClose()
        })}>שיתוף בצ׳אט</Button>
        <Button variant="secondary" icon={Pencil} onClick={onEdit}>עריכה</Button>
        <Button variant="danger" icon={Trash2} onClick={() => run(async () => {
          if (!confirm(`למחוק את ${p.name}?`)) return
          const { error } = await supabase.from('places').delete().eq('id', p.id); if (error) throw error
          toast('המקום נמחק'); onClose(); onChanged()
        })}>מחיקה</Button>
      </div>
    </div>
  )
}

function PlaceForm({ place, onDone }: { place: Place | null; onDone: () => void }) {
  const { uid, coupleId } = useMe()
  const toast = useToast()
  const { busy, run } = useSubmitGuard()
  const [f, setF] = useState({
    name: place?.name ?? '', image_path: place?.image_path ?? null, category: place?.category ?? ('other' as PlaceCategory), city: place?.city ?? '',
    address: place?.address ?? '', price_range: place?.price_range ?? 0, maps_url: place?.maps_url ?? '', instagram_url: place?.instagram_url ?? '',
    menu_url: place?.menu_url ?? '', website_url: place?.website_url ?? '', notes: place?.notes ?? '', visited: place?.visited ?? false,
  })
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }))
  const save = () => run(async () => {
    if (!f.name.trim()) return toast('צריך שם למקום', 'error')
    for (const k of ['maps_url', 'instagram_url', 'menu_url', 'website_url'] as const)
      if (f[k] && !/^https?:\/\/\S+$/i.test(f[k].trim())) return toast('קישורים צריכים להתחיל ב-https://', 'error')
    const row = {
      name: f.name.trim(), image_path: f.image_path, category: f.category, city: f.city.trim() || null, address: f.address.trim() || null,
      price_range: f.price_range || null, maps_url: f.maps_url.trim() || null, instagram_url: f.instagram_url.trim() || null,
      menu_url: f.menu_url.trim() || null, website_url: f.website_url.trim() || null, notes: f.notes.trim() || null, visited: f.visited,
    }
    const { error } = place
      ? await supabase.from('places').update(row).eq('id', place.id)
      : await supabase.from('places').insert({ ...row, couple_id: coupleId, added_by: uid })
    if (error) throw error
    toast(place ? 'המקום עודכן' : 'המקום נוסף ❤️')
    onDone()
  })
  return (
    <div className="space-y-4">
      <ImagePicker bucket="places" value={f.image_path} onChange={(p) => set('image_path', p)} />
      <Field label="שם המקום"><Input value={f.name} maxLength={120} onChange={(e) => set('name', e.target.value)} /></Field>
      <div>
        <span className="label">קטגוריה</span>
        <div className="flex flex-wrap gap-2">{PLACE_CATEGORIES.map((c) => <Chip key={c.key} icon={c.icon} active={f.category === c.key} onClick={() => set('category', c.key)}>{c.label}</Chip>)}</div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="עיר"><Input value={f.city} maxLength={60} onChange={(e) => set('city', e.target.value)} /></Field>
        <div>
          <span className="label">טווח מחירים</span>
          <div className="flex gap-1">{[1, 2, 3, 4].map((p) => (
            <button key={p} type="button" onClick={() => set('price_range', f.price_range === p ? 0 : p)}
              className={clsx('flex-1 rounded-xl border py-3 text-sm', f.price_range >= p ? 'border-rose bg-rose/20' : 'border-line/10 text-muted')}>₪</button>
          ))}</div>
        </div>
      </div>
      <Field label="כתובת"><Input value={f.address} maxLength={200} onChange={(e) => set('address', e.target.value)} /></Field>
      <p className="text-xs text-muted">הדביקו קישורים מגוגל מפות, אינסטגרם או אתר המקום</p>
      <Field label="Google Maps"><Input dir="ltr" inputMode="url" value={f.maps_url} onChange={(e) => set('maps_url', e.target.value)} placeholder="https://" /></Field>
      <Field label="אינסטגרם"><Input dir="ltr" inputMode="url" value={f.instagram_url} onChange={(e) => set('instagram_url', e.target.value)} placeholder="https://instagram.com/…" /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="תפריט"><Input dir="ltr" inputMode="url" value={f.menu_url} onChange={(e) => set('menu_url', e.target.value)} placeholder="https://" /></Field>
        <Field label="אתר"><Input dir="ltr" inputMode="url" value={f.website_url} onChange={(e) => set('website_url', e.target.value)} placeholder="https://" /></Field>
      </div>
      <Field label="הערות"><Textarea maxLength={1000} value={f.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
      <Toggle checked={f.visited} onChange={(v) => set('visited', v)} label="כבר ביקרנו כאן" />
      <Button className="w-full" loading={busy} onClick={save}>{place ? 'שמירה' : 'הוספת המקום'}</Button>
    </div>
  )
}

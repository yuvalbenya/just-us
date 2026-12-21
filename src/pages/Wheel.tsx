import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, useAnimationControls } from 'framer-motion'
import { CalendarPlus, Sparkles, Dices } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useMe } from '../context/AuthContext'
import { ACTIVITIES, PLACE_CATEGORIES, PRICE_LABELS, RESTAURANT_CATEGORIES, categoryOf } from '../lib/constants'
import type { ActivityType, Place, PlaceCategory } from '../lib/types'
import { Button, Chip, EmptyState, PageHeader, Select } from '../components/ui'
import { Confetti } from '../components/Effects'

type Mode = 'restaurant' | 'cuisine' | 'activity' | 'favorites' | 'matches' | 'planner'
const MODES: { key: Mode; label: string }[] = [
  { key: 'restaurant', label: 'מסעדה' }, { key: 'cuisine', label: 'סוג אוכל' }, { key: 'activity', label: 'סוג בילוי' },
  { key: 'favorites', label: 'מהמועדפים שלי' }, { key: 'matches', label: 'ששנינו אהבנו' }, { key: 'planner', label: 'מי מתכנן?' },
]
interface Seg { id: string; label: string; place?: Place; activity?: ActivityType; category?: PlaceCategory }
const COLORS = ['#B66C78', '#E8B6A9', '#38282E', '#9A5562', '#F3D3C8', '#4A3239']
const TEXT = ['#fff', '#21191D', '#FFF4ED', '#fff', '#21191D', '#FFF4ED']

function rnd(n: number) { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] % n }
function sample<T>(arr: T[], n: number) { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]] } return a.slice(0, n) }

export default function Wheel() {
  const { uid, me, partner } = useMe()
  const nav = useNavigate()
  const controls = useAnimationControls()
  const [mode, setMode] = useState<Mode>('activity')
  const [places, setPlaces] = useState<Place[]>([])
  const [myYes, setMyYes] = useState<Set<string>>(new Set())
  const [matchIds, setMatchIds] = useState<Set<string>>(new Set())
  const [maxPrice, setMaxPrice] = useState(0)
  const [cat, setCat] = useState<PlaceCategory | ''>('')
  const [city, setCity] = useState('')
  const [spinning, setSpinning] = useState(false)
  const [rotation, setRotation] = useState(0)
  const [result, setResult] = useState<Seg | null>(null)
  const [seed, setSeed] = useState(0)

  useEffect(() => {
    Promise.all([
      supabase.from('places').select('*'),
      supabase.from('place_votes').select('place_id').eq('user_id', uid).eq('vote', 'yes'),
      supabase.from('matches').select('place_id'),
    ]).then(([p, v, m]) => {
      setPlaces((p.data ?? []) as Place[])
      setMyYes(new Set((v.data ?? []).map((x) => x.place_id as string)))
      setMatchIds(new Set((m.data ?? []).map((x) => x.place_id as string)))
    })
  }, [uid])

  const cities = useMemo(() => [...new Set(places.map((p) => p.city).filter(Boolean) as string[])], [places])
  const filtered = places.filter((p) => (!maxPrice || (p.price_range ?? 0) <= maxPrice) && (!cat || p.category === cat) && (!city || p.city === city))

  const segs: Seg[] = useMemo(() => {
    const toSeg = (p: Place): Seg => ({ id: p.id, label: p.name, place: p })
    let list: Seg[] = []
    if (mode === 'restaurant') list = filtered.filter((p) => RESTAURANT_CATEGORIES.includes(p.category)).map(toSeg)
    if (mode === 'favorites') list = filtered.filter((p) => myYes.has(p.id)).map(toSeg)
    if (mode === 'matches') list = filtered.filter((p) => matchIds.has(p.id)).map(toSeg)
    if (mode === 'cuisine') list = PLACE_CATEGORIES.filter((c) => RESTAURANT_CATEGORIES.includes(c.key)).map((c) => ({ id: c.key, label: c.label, category: c.key }))
    if (mode === 'activity') list = ACTIVITIES.filter((a) => a.key !== 'other').map((a) => ({ id: a.key, label: a.label, activity: a.key }))
    if (mode === 'planner') list = [{ id: me.id, label: me.display_name }, { id: partner?.id ?? 'p', label: partner?.display_name ?? '' }]
    return list.length > 12 ? sample(list, 12) : list
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, places, myYes, matchIds, maxPrice, cat, city, seed])

  const usesPlaces = ['restaurant', 'favorites', 'matches'].includes(mode)
  const seg = segs.length ? 360 / segs.length : 360

  const spin = async () => {
    if (spinning || segs.length < 2) return
    setSpinning(true); setResult(null)
    const i = rnd(segs.length)
    const current = ((rotation % 360) + 360) % 360
    const target = 360 - (i + 0.5) * seg + (rnd(100) / 100 - 0.5) * seg * 0.6
    const next = rotation + 360 * 6 + ((target - current + 360) % 360)
    await controls.start({ rotate: next, transition: { duration: 4.6, ease: [0.12, 0.8, 0.18, 1] } })
    setRotation(next)
    setResult(segs[i])
    setSpinning(false)
    navigator.vibrate?.(60)
  }

  const createFrom = (r: Seg) => {
    if (r.place) return nav(`/dates/new?place=${r.place.id}`)
    if (r.activity) return nav(`/dates/new?activity=${r.activity}`)
    if (r.category) return nav(`/places`)
    return nav('/dates/new')
  }

  const R = 150
  const arc = (i: number) => {
    const a0 = ((i * seg - 90) * Math.PI) / 180, a1 = (((i + 1) * seg - 90) * Math.PI) / 180
    const large = seg > 180 ? 1 : 0
    return `M ${R} ${R} L ${R + R * Math.cos(a0)} ${R + R * Math.sin(a0)} A ${R} ${R} 0 ${large} 1 ${R + R * Math.cos(a1)} ${R + R * Math.sin(a1)} Z`
  }

  return (
    <div className="mx-auto max-w-lg px-4">
      {result && !spinning && <Confetti count={40} />}
      <PageHeader back title="גלגל ההחלטות" subtitle="כשקשה להחליט – נותנים לגלגל" />
      <div className="no-scrollbar -mx-4 mb-3 flex gap-2 overflow-x-auto px-4">
        {MODES.map((m) => <Chip key={m.key} active={mode === m.key} onClick={() => { setMode(m.key); setResult(null) }}>{m.label}</Chip>)}
      </div>
      {usesPlaces && (
        <div className="mb-4 grid grid-cols-3 gap-2">
          <Select value={maxPrice} onChange={(e) => setMaxPrice(Number(e.target.value))}><option value={0}>כל תקציב</option>{[1, 2, 3, 4].map((p) => <option key={p} value={p}>עד {PRICE_LABELS[p]}</option>)}</Select>
          <Select value={cat} onChange={(e) => setCat(e.target.value as PlaceCategory)}><option value="">כל הקטגוריות</option>{PLACE_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</Select>
          <Select value={city} onChange={(e) => setCity(e.target.value)}><option value="">כל הערים</option>{cities.map((c) => <option key={c}>{c}</option>)}</Select>
        </div>
      )}

      {segs.length < 2 ? (
        <EmptyState icon={Dices} title="אין מספיק אפשרויות להגרלה" text={usesPlaces ? 'הוסיפו מקומות, הצביעו במסך ההתאמות או שנו את הסינון' : ''}
          action={usesPlaces && <Button onClick={() => nav('/places')}>למקומות</Button>} />
      ) : (
        <>
          <div className="relative mx-auto mt-2 aspect-square w-full max-w-[340px]">
            <div className="absolute left-1/2 top-[-6px] z-10 h-0 w-0 -translate-x-1/2 border-x-[14px] border-t-[26px] border-x-transparent border-t-cream drop-shadow" />
            <motion.svg viewBox="0 0 300 300" animate={controls} initial={{ rotate: rotation }} className="h-full w-full drop-shadow-2xl">
              {segs.map((s, i) => {
                const mid = (i + 0.5) * seg
                return (
                  <g key={s.id}>
                    <path d={arc(i)} fill={COLORS[i % COLORS.length]} stroke="#21191D" strokeWidth={1.5} />
                    <text x={R} y={R} fill={TEXT[i % TEXT.length]} fontSize={segs.length > 8 ? 11 : 13} fontWeight={600} fontFamily="Heebo, sans-serif"
                      textAnchor="middle" transform={`rotate(${mid} ${R} ${R}) translate(0 ${-R * 0.62})`} direction="rtl">
                      {s.label.length > 14 ? s.label.slice(0, 13) + '…' : s.label}
                    </text>
                  </g>
                )
              })}
              <circle cx={R} cy={R} r={26} fill="#21191D" stroke="#E8B6A9" strokeWidth={3} />
            </motion.svg>
            <button onClick={spin} disabled={spinning} aria-label="סיבוב"
              className="absolute left-1/2 top-1/2 z-10 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-gradient-to-br from-rose to-peach text-white shadow-glow disabled:opacity-70">
              <Sparkles className="h-6 w-6" />
            </button>
          </div>
          <div className="mt-6 grid gap-2">
            <Button onClick={spin} loading={spinning} icon={Dices}>{spinning ? 'מסתובב…' : 'סובבו!'}</Button>
            {usesPlaces && segs.length === 12 && <Button variant="ghost" onClick={() => setSeed(seed + 1)}>ערבוב אפשרויות</Button>}
          </div>
          {result && !spinning && (
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="card mt-6 space-y-3 border-peach/30 bg-gradient-to-br from-rose/25 to-card p-5 text-center">
              <p className="text-sm text-muted">{mode === 'planner' ? 'את הדייט הבא מתכנן/ת…' : 'הגלגל בחר:'}</p>
              <p className="text-3xl font-bold">{result.label}</p>
              {result.place && <p className="text-sm text-muted">{categoryOf(result.place.category)?.label}{result.place.city ? ` · ${result.place.city}` : ''}</p>}
              {mode === 'planner' ? (
                result.id === uid ? <Button icon={CalendarPlus} onClick={() => nav('/dates/new')}>יאללה, לתכנן</Button> : <p className="text-sm">{partner?.display_name}, התור שלך ❤️</p>
              ) : <Button icon={CalendarPlus} onClick={() => createFrom(result)}>{result.category ? 'למקומות מהסוג הזה' : 'יצירת דייט מזה'}</Button>}
            </motion.div>
          )}
        </>
      )}
    </div>
  )
}

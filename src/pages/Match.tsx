import { useCallback, useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion, useMotionValue, useTransform, type PanInfo } from 'framer-motion'
import { Heart, X, Clock, Sparkles, CalendarPlus, MapPin, RotateCcw } from 'lucide-react'
import clsx from 'clsx'
import { supabase } from '../lib/supabase'
import { useMe } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { heError } from '../lib/errors'
import { categoryOf, PRICE_LABELS } from '../lib/constants'
import type { Place } from '../lib/types'
import { Button, EmptyState, PageHeader, SignedImage, Skeleton } from '../components/ui'
import { Confetti } from '../components/Effects'

type Vote = 'yes' | 'maybe' | 'no'

export default function Match() {
  const { uid, coupleId, partner } = useMe()
  const [sp, setSp] = useSearchParams()
  const nav = useNavigate()
  const toast = useToast()
  const [tab, setTab] = useState<'swipe' | 'matches'>(sp.get('matched') ? 'matches' : 'swipe')
  const [deck, setDeck] = useState<Place[]>([])
  const [matches, setMatches] = useState<(Place & { matched_at: string })[]>([])
  const [loading, setLoading] = useState(true)
  const [celebrate, setCelebrate] = useState<Place | null>(null)

  const load = useCallback(async () => {
    const [{ data: d }, { data: m }] = await Promise.all([
      supabase.rpc('places_to_vote'),
      supabase.from('matches').select('created_at, place:places(*)').order('created_at', { ascending: false }),
    ])
    setDeck((d ?? []) as Place[])
    const ms = ((m ?? []) as unknown as { created_at: string; place: Place | null }[]).filter((x) => x.place).map((x) => ({ ...x.place!, matched_at: x.created_at }))
    setMatches(ms)
    setLoading(false)
    const matched = sp.get('matched')
    if (matched) { const p = ms.find((x) => x.id === matched); if (p) setCelebrate(p); setSp({}, { replace: true }) }
  }, [sp, setSp])

  useEffect(() => { void load() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Live: a match created by the partner's vote
  useEffect(() => {
    const ch = supabase.channel(`matches:${coupleId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'matches', filter: `couple_id=eq.${coupleId}` }, async (p) => {
        const { data } = await supabase.from('places').select('*').eq('id', (p.new as { place_id: string }).place_id).single()
        if (data) { setCelebrate(data as Place); setMatches((x) => [{ ...(data as Place), matched_at: new Date().toISOString() }, ...x.filter((y) => y.id !== data.id)]) }
      })
      .subscribe()
    return () => { void supabase.removeChannel(ch) }
  }, [coupleId])

  const vote = async (p: Place, v: Vote) => {
    setDeck((x) => x.filter((y) => y.id !== p.id))
    const { error } = await supabase.from('place_votes').upsert({ place_id: p.id, user_id: uid, couple_id: coupleId, vote: v }, { onConflict: 'place_id,user_id' })
    if (error) { toast(heError(error), 'error'); setDeck((x) => [p, ...x]) }
  }

  const resetMaybes = async () => {
    await supabase.from('place_votes').delete().eq('user_id', uid).eq('vote', 'maybe')
    void load()
  }

  return (
    <div className="mx-auto max-w-lg px-4">
      {celebrate && <Confetti />}
      <PageHeader back title="התאמה זוגית" subtitle={`ההצבעות שלך נשארות סודיות עד שיש התאמה עם ${partner?.display_name ?? ''}`} />
      <div className="mb-5 grid grid-cols-2 rounded-2xl bg-card p-1">
        {(['swipe', 'matches'] as const).map((t) => (
          <button key={t} onClick={() => setTab(t)} className={clsx('rounded-xl py-2.5 text-sm font-medium', tab === t ? 'bg-rose text-white' : 'text-muted')}>
            {t === 'swipe' ? 'להחליק' : `ההתאמות שלנו (${matches.length})`}
          </button>
        ))}
      </div>

      {loading ? <Skeleton className="h-[28rem] rounded-4xl" /> : tab === 'swipe' ? (
        deck.length === 0 ? (
          <EmptyState icon={Sparkles} title="עברת על כל המקומות" text="הוסיפו עוד מקומות או החזירו את ה״אולי״ לחפיסה"
            action={<div className="flex gap-2"><Button onClick={() => nav('/places')}>למקומות</Button><Button variant="secondary" icon={RotateCcw} onClick={resetMaybes}>החזרת ה״אולי״</Button></div>} />
        ) : (
          <>
            <div className="relative h-[28rem]">
              <AnimatePresence>
                {deck.slice(0, 2).reverse().map((p, i, arr) => (
                  <SwipeCard key={p.id} place={p} top={i === arr.length - 1} onVote={(v) => vote(p, v)} />
                ))}
              </AnimatePresence>
            </div>
            <div className="mt-6 flex items-center justify-center gap-5">
              <button onClick={() => vote(deck[0], 'no')} aria-label="פחות מתאים לי" className="grid h-16 w-16 place-items-center rounded-full border border-line/10 bg-card text-red-300 shadow-soft active:scale-90"><X className="h-7 w-7" /></button>
              <button onClick={() => vote(deck[0], 'maybe')} aria-label="אולי בהמשך" className="grid h-12 w-12 place-items-center rounded-full border border-line/10 bg-card text-peach active:scale-90"><Clock className="h-5 w-5" /></button>
              <button onClick={() => vote(deck[0], 'yes')} aria-label="רוצה ללכת" className="grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-rose to-peach text-white shadow-glow active:scale-90"><Heart className="h-7 w-7 fill-white" /></button>
            </div>
            <div className="mt-3 flex justify-center gap-8 text-xs text-muted"><span>פחות מתאים לי</span><span>אולי בהמשך</span><span>רוצה ללכת</span></div>
          </>
        )
      ) : matches.length === 0 ? (
        <EmptyState icon={Heart} title="עוד אין התאמות" text="כששניכם תבחרו ״רוצה ללכת״ באותו מקום – תהיה התאמה" />
      ) : (
        <div className="space-y-3">
          {matches.map((p) => (
            <div key={p.id} className="card flex items-center gap-3 p-2.5">
              <SignedImage bucket="places" path={p.image_path} className="h-16 w-16 rounded-2xl" fallback={<div className="grid h-16 w-16 place-items-center rounded-2xl bg-rose/20"><Heart className="h-6 w-6 text-peach" /></div>} />
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{p.name}</p><p className="truncate text-xs text-muted">{categoryOf(p.category)?.label}{p.city ? ` · ${p.city}` : ''}</p></div>
              <Button className="px-3 text-sm" icon={CalendarPlus} onClick={() => nav(`/dates/new?place=${p.id}`)}>דייט</Button>
            </div>
          ))}
        </div>
      )}

      <AnimatePresence>
        {celebrate && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 grid place-items-center bg-ink/90 px-6 backdrop-blur" onClick={() => setCelebrate(null)}>
            <motion.div initial={{ scale: 0.5, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', damping: 12 }} className="text-center" onClick={(e) => e.stopPropagation()}>
              <p className="text-gradient text-5xl font-extrabold">It's a Match!</p>
              <p className="mt-2 text-lg">שניכם רוצים ללכת ל{celebrate.name} 💞</p>
              <div className="mx-auto mt-6 h-48 w-48 overflow-hidden rounded-4xl ring-4 ring-rose shadow-glow">
                <SignedImage bucket="places" path={celebrate.image_path} className="h-full w-full" fallback={<div className="grid h-full place-items-center bg-gradient-to-br from-rose to-peach"><Heart className="h-16 w-16 fill-white text-white" /></div>} />
              </div>
              <div className="mt-8 grid gap-2">
                <Button icon={CalendarPlus} onClick={() => nav(`/dates/new?place=${celebrate.id}`)}>תכנון דייט במקום</Button>
                <Button variant="ghost" onClick={() => setCelebrate(null)}>להמשיך להחליק</Button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function SwipeCard({ place: p, top, onVote }: { place: Place; top: boolean; onVote: (v: Vote) => void }) {
  const x = useMotionValue(0)
  const rotate = useTransform(x, [-200, 200], [-14, 14])
  const yesOp = useTransform(x, [-150, -40], [1, 0])
  const noOp = useTransform(x, [40, 150], [0, 1])
  const c = categoryOf(p.category)
  // RTL: swiping left = yes (toward the heart button), right = no
  const end = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -110) onVote('yes')
    else if (info.offset.x > 110) onVote('no')
  }
  return (
    <motion.div
      className={clsx('absolute inset-0 overflow-hidden rounded-4xl shadow-soft', top ? 'z-10 cursor-grab' : 'z-0 scale-95 opacity-70')}
      style={{ x, rotate }} drag={top ? 'x' : false} dragConstraints={{ left: 0, right: 0 }} dragElastic={0.9} onDragEnd={end}
      initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: top ? 1 : 0.95, opacity: 1 }}
      exit={{ x: x.get() > 0 ? 400 : -400, opacity: 0, transition: { duration: 0.25 } }}>
      <SignedImage bucket="places" path={p.image_path} className="pointer-events-none h-full w-full"
        fallback={<div className="grid h-full place-items-center bg-gradient-to-br from-rose to-peach/60">{c && <c.icon className="h-24 w-24 text-white/80" strokeWidth={1.2} />}</div>} />
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/20 to-transparent" />
      <motion.div style={{ opacity: yesOp }} className="absolute right-6 top-8 rotate-12 rounded-2xl border-4 border-mint px-4 py-1 text-3xl font-black text-mint">רוצה!</motion.div>
      <motion.div style={{ opacity: noOp }} className="absolute left-6 top-8 -rotate-12 rounded-2xl border-4 border-red-300 px-4 py-1 text-3xl font-black text-red-300">פחות</motion.div>
      <div className="absolute inset-x-0 bottom-0 p-6 text-white">
        <h2 className="text-3xl font-bold">{p.name}</h2>
        <p className="mt-1 flex items-center gap-1 text-white/80"><MapPin className="h-4 w-4" />{c?.label}{p.city ? ` · ${p.city}` : ''}{p.price_range ? ` · ${PRICE_LABELS[p.price_range]}` : ''}</p>
        {p.notes && <p className="mt-2 line-clamp-2 text-sm text-white/70">{p.notes}</p>}
      </div>
    </motion.div>
  )
}

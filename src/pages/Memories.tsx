import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Images, Star, Heart, UtensilsCrossed, Trophy, Sparkles, CalendarHeart } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useMe } from '../context/AuthContext'
import { useDates } from '../context/DatesContext'
import { activityOf } from '../lib/constants'
import type { CoupleStats, MemoryPhoto, Review } from '../lib/types'
import { formatFull } from '../lib/time'
import { EmptyState, PageHeader, SignedImage, Skeleton } from '../components/ui'
import { DateVisual } from '../components/DateCard'

export default function Memories() {
  const { me, partner } = useMe()
  const { dates, loading } = useDates()
  const [stats, setStats] = useState<CoupleStats | null>(null)
  const [reviews, setReviews] = useState<Review[]>([])
  const [covers, setCovers] = useState<Record<string, string>>({})

  const done = useMemo(() => dates.filter((d) => d.status === 'completed').sort((a, b) => b.starts_at.localeCompare(a.starts_at)), [dates])

  useEffect(() => {
    supabase.rpc('couple_stats').then(({ data }) => setStats(data as CoupleStats))
    supabase.from('reviews').select('*').then(({ data }) => setReviews((data ?? []) as Review[]))
    supabase.from('memories').select('date_id, memory_photos(path, created_at)').then(({ data }) => {
      const m: Record<string, string> = {}
      for (const row of (data ?? []) as unknown as { date_id: string; memory_photos: Pick<MemoryPhoto, 'path' | 'created_at'>[] }[]) {
        const first = [...row.memory_photos].sort((a, b) => a.created_at.localeCompare(b.created_at))[0]
        if (first) m[row.date_id] = first.path
      }
      setCovers(m)
    })
  }, [dates])

  const avg = (id: string) => { const r = reviews.filter((x) => x.date_id === id); return r.length ? r.reduce((s, x) => s + x.rating, 0) / r.length : null }

  return (
    <div className="mx-auto max-w-2xl px-4">
      <PageHeader back title="הזיכרונות שלנו" />

      {stats && stats.total_dates > 0 ? (
        <div className="mb-6 grid grid-cols-2 gap-3">
          <Stat icon={CalendarHeart} label="דייטים שהיו לנו" value={stats.total_dates} />
          <Stat icon={UtensilsCrossed} label="מסעדות שונות" value={stats.distinct_restaurants} />
          <Stat icon={Sparkles} label="הבילוי האהוב" value={activityOf(stats.favorite_activity)?.label ?? '—'} />
          <Stat icon={Trophy} label="המסעדה המובילה" value={stats.top_restaurant ? `${stats.top_restaurant.name} (${stats.top_restaurant.avg}★)` : 'עוד אין דירוגים'} small />
          <Stat icon={Heart} label="התאמות זוגיות" value={stats.matches} />
          <Stat icon={CalendarHeart} label="החודש / השנה" value={`${stats.this_month} / ${stats.this_year}`} />
          <div className="card col-span-2 flex items-center justify-around p-4 text-center">
            <div><p className="text-2xl font-bold">{stats.initiated[me.id] ?? 0}</p><p className="text-xs text-muted">{me.display_name} יזם/ה</p></div>
            <div className="h-10 w-px bg-line/10" />
            <div><p className="text-2xl font-bold">{partner ? stats.initiated[partner.id] ?? 0 : 0}</p><p className="text-xs text-muted">{partner?.display_name} יזם/ה</p></div>
          </div>
        </div>
      ) : stats && <p className="mb-6 rounded-3xl bg-card p-4 text-center text-sm text-muted">הסטטיסטיקות יופיעו אחרי הדייט הראשון שהתקיים ❤️</p>}

      {loading ? <div className="space-y-3"><Skeleton className="h-48" /><Skeleton className="h-48" /></div>
        : done.length === 0 ? <EmptyState icon={Images} title="עוד אין זיכרונות" text="אחרי כל דייט אפשר להוסיף תמונות ודירוגים, והם יופיעו כאן" />
          : (
            <ol className="relative space-y-6 border-r-2 border-rose/30 pr-5">
              {done.map((d, i) => {
                const a = avg(d.id)
                return (
                  <motion.li key={d.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: Math.min(i, 8) * 0.05 }} className="relative">
                    <span className="absolute -right-[29px] top-3 h-4 w-4 rounded-full border-4 border-ink bg-rose" />
                    <p className="mb-2 text-xs text-muted">{formatFull(d.starts_at)}</p>
                    <Link to={`/memories/${d.id}`} className="card block overflow-hidden p-0">
                      {covers[d.id] ? <SignedImage bucket="memories" path={covers[d.id]} className="h-44 w-full" /> : <DateVisual date={d} className="h-44 w-full" />}
                      <div className="flex items-center justify-between p-4">
                        <div><p className="font-semibold">{d.title}</p><p className="text-sm text-muted">{d.place_name ?? activityOf(d.activity_type)?.label}</p></div>
                        {a ? <span className="flex items-center gap-1 text-peach"><Star className="h-4 w-4 fill-peach" />{a.toFixed(1)}</span> : <span className="text-xs text-peach">לדרג ←</span>}
                      </div>
                    </Link>
                  </motion.li>
                )
              })}
            </ol>
          )}
    </div>
  )
}

function Stat({ icon: Icon, label, value, small }: { icon: typeof Star; label: string; value: string | number; small?: boolean }) {
  return (
    <div className="card p-4">
      <Icon className="mb-2 h-5 w-5 text-peach" />
      <p className={small ? 'text-sm font-semibold' : 'text-2xl font-bold'}>{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  )
}

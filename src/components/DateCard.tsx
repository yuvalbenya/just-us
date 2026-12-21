import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Calendar, Gift, MapPin } from 'lucide-react'
import clsx from 'clsx'
import { supabase } from '../lib/supabase'
import type { DateItem } from '../lib/types'
import { activityOf } from '../lib/constants'
import { formatDate, formatTime } from '../lib/time'
import { useAuth } from '../context/AuthContext'
import { useCountdown } from '../hooks/useCountdown'
import { SignedImage, StatusBadge } from './ui'

const placeImageCache = new Map<string, string | null>()
function usePlaceImage(placeId: string | null) {
  const [path, setPath] = useState<string | null>(placeId ? placeImageCache.get(placeId) ?? null : null)
  useEffect(() => {
    if (!placeId || placeImageCache.has(placeId)) return
    supabase.from('places').select('image_path').eq('id', placeId).maybeSingle().then(({ data }) => {
      placeImageCache.set(placeId, data?.image_path ?? null)
      setPath(data?.image_path ?? null)
    })
  }, [placeId])
  return path
}

/** Date image → place image → elegant gradient with the activity icon (or a gift for hidden surprises). */
export function DateVisual({ date, className }: { date: DateItem; className?: string }) {
  const imageHidden = date.hidden_fields.includes('image') && !date.is_revealed
  const placeImg = usePlaceImage(imageHidden ? null : date.place_id)
  const act = activityOf(date.activity_type)
  const Icon = date.is_surprise && !date.is_revealed ? Gift : act?.icon ?? Calendar
  const fallback = (
    <div className="grid h-full w-full place-items-center bg-gradient-to-br from-rose/70 via-rose-deep/60 to-peach/50">
      <Icon className="h-14 w-14 text-white/85" strokeWidth={1.4} />
    </div>
  )
  return (
    <div className={clsx('relative overflow-hidden', className)}>
      {date.image_path ? <SignedImage bucket="dates" path={date.image_path} className="h-full w-full" />
        : placeImg ? <SignedImage bucket="places" path={placeImg} className="h-full w-full" /> : fallback}
    </div>
  )
}

export function Countdown({ target, compact }: { target: string; compact?: boolean }) {
  const c = useCountdown(target)
  if (!c) return null
  if (c.done) return <span className="text-sm font-semibold text-mint">עכשיו! ❤️</span>
  const cells = [
    { v: c.days, l: 'ימים' }, { v: c.hours, l: 'שעות' }, { v: c.minutes, l: 'דקות' }, { v: c.seconds, l: 'שניות' },
  ]
  if (compact) return <span className="tabular-nums">{c.days > 0 ? `${c.days} ימים ` : ''}{String(c.hours).padStart(2, '0')}:{String(c.minutes).padStart(2, '0')}:{String(c.seconds).padStart(2, '0')}</span>
  return (
    <div className="flex gap-2" dir="rtl">
      {cells.map((x) => (
        <div key={x.l} className="min-w-[3.6rem] rounded-2xl bg-black/30 px-2 py-2 text-center backdrop-blur">
          <div className="text-xl font-bold tabular-nums text-white">{String(x.v).padStart(2, '0')}</div>
          <div className="text-[10px] text-white/70">{x.l}</div>
        </div>
      ))}
    </div>
  )
}

export function DateCard({ date }: { date: DateItem }) {
  const { profileOf } = useAuth()
  const act = activityOf(date.activity_type)
  const surpriseHidden = date.is_surprise && !date.is_revealed
  return (
    <Link to={`/dates/${date.id}`} className="card flex gap-3 overflow-hidden p-2.5 transition active:scale-[.99]">
      <DateVisual date={date} className="h-24 w-24 shrink-0 rounded-2xl" />
      <div className="min-w-0 flex-1 py-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="truncate font-semibold">{date.title}</h3>
          <StatusBadge status={date.status} />
        </div>
        <p className="mt-1 text-sm text-muted">{formatDate(date.starts_at)} · {formatTime(date.starts_at)}</p>
        <p className="mt-1 flex items-center gap-1 truncate text-sm text-muted">
          {surpriseHidden && !date.place_name ? (<><Gift className="h-3.5 w-3.5 text-peach" /> הפתעה מ{profileOf(date.created_by)?.display_name}</>)
            : (<><MapPin className="h-3.5 w-3.5" /> {date.place_name ?? act?.label ?? '—'}</>)}
        </p>
      </div>
    </Link>
  )
}

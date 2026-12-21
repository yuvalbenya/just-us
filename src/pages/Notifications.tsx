import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Bell, CheckCheck, Heart, CalendarCheck, CalendarX, CalendarClock, Pencil, XCircle, MessageCircle, MapPin, Sparkles, Gift, Clock, Star, BellRing, type LucideIcon } from 'lucide-react'
import clsx from 'clsx'
import { useNotifications } from '../context/NotificationsContext'
import type { NotificationType } from '../lib/types'
import { relativeTime } from '../lib/time'
import { Button, EmptyState, PageHeader, Skeleton } from '../components/ui'

const ICONS: Record<NotificationType, LucideIcon> = {
  date_invite: Heart, date_accepted: CalendarCheck, date_declined: CalendarX, date_alternative: CalendarClock, date_updated: Pencil,
  date_cancelled: XCircle, message: MessageCircle, date_comment: MessageCircle, place_added: MapPin, match: Sparkles,
  surprise_revealed: Gift, date_start: Clock, review_request: Star, reminder: BellRing,
}

export default function Notifications() {
  const { items, unread, loading, markRead, markAllRead } = useNotifications()
  const nav = useNavigate()
  return (
    <div className="mx-auto max-w-2xl px-4">
      <PageHeader back title="התראות" subtitle={unread ? `${unread} שלא נקראו` : 'הכל נקרא'}
        action={unread > 0 && <Button variant="ghost" icon={CheckCheck} onClick={markAllRead} className="px-3 text-sm">סימון הכל</Button>} />
      {loading ? <div className="space-y-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div>
        : items.length === 0 ? <EmptyState icon={Bell} title="אין התראות עדיין" text="כשמשהו יקרה – הזמנה, הודעה או התאמה – זה יופיע כאן" />
          : (
            <div className="space-y-2">
              {items.map((n, i) => {
                const Icon = ICONS[n.type] ?? Bell
                return (
                  <motion.button key={n.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 10) * 0.02 }}
                    onClick={() => { void markRead(n.id); if (n.link) nav(n.link) }}
                    className={clsx('card flex w-full items-start gap-3 p-4 text-right', !n.read_at && 'border-rose/40 bg-gradient-to-l from-rose/10 to-card')}>
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-rose/15"><Icon className="h-5 w-5 text-peach" /></div>
                    <div className="min-w-0 flex-1">
                      <p className={clsx('text-[15px]', !n.read_at && 'font-semibold')}>{n.title}</p>
                      {n.body && <p className="mt-0.5 line-clamp-2 text-sm text-muted">{n.body}</p>}
                      <p className="mt-1 text-xs text-muted">{relativeTime(n.created_at)}</p>
                    </div>
                    {!n.read_at && <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-rose" />}
                  </motion.button>
                )
              })}
            </div>
          )}
    </div>
  )
}

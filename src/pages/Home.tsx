import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Bell, CalendarPlus, Inbox, MapPin, Dices, Images, MessageCircle, Gift, ChevronLeft, Sparkles, Clock } from 'lucide-react'
import { useMe } from '../context/AuthContext'
import { useDates } from '../context/DatesContext'
import { useNotifications } from '../context/NotificationsContext'
import { greeting, formatDate, formatTime, relativeTime } from '../lib/time'
import { activityOf } from '../lib/constants'
import { g } from '../lib/g'
import { Logo } from '../components/Logo'
import { Avatar, Button, IconButton, SectionTitle, Skeleton, StatusBadge } from '../components/ui'
import { Countdown, DateCard, DateVisual } from '../components/DateCard'
import { InstallHint } from '../components/InstallHint'

export default function Home() {
  const { me, partner, uid, profileOf } = useMe()
  const { dates, loading } = useDates()
  const { unread, items } = useNotifications()
  const nav = useNavigate()
  const [, tick] = useState(0)
  useEffect(() => { const t = setInterval(() => tick((x) => x + 1), 60_000); return () => clearInterval(t) }, [])

  const now = Date.now()
  const upcoming = useMemo(() => dates.filter((d) =>
    ['approved', 'pending', 'alternative_proposed'].includes(d.status) && new Date(d.ends_at ?? d.starts_at).getTime() + 3 * 3600_000 > now), [dates, now])
  const next = upcoming.find((d) => d.status === 'approved') ?? upcoming[0]
  const waitingForMe = dates.filter((d) =>
    (d.status === 'pending' && d.recipient_id === uid) ||
    (d.status === 'alternative_proposed' && d.proposed_by !== uid && new Date(d.proposed_starts_at ?? d.starts_at).getTime() > now))
  const partnerActivity = items.filter((n) => n.actor_id === partner?.id && n.type !== 'message').slice(0, 4)

  const quick = [
    { to: '/dates/new', label: 'תכנון דייט', icon: CalendarPlus },
    { to: '/invitations', label: 'ההזמנות שלי', icon: Inbox, badge: waitingForMe.length },
    { to: '/places', label: 'המקומות שלנו', icon: MapPin },
    { to: '/wheel', label: 'הגרלת בילוי', icon: Dices },
    { to: '/memories', label: 'הזיכרונות', icon: Images },
    { to: '/chat', label: 'הודעות', icon: MessageCircle },
  ]

  return (
    <div className="mx-auto max-w-2xl px-4">
      <header className="flex items-center justify-between pt-[calc(env(safe-area-inset-top)+14px)]">
        <Logo size="sm" />
        <div className="flex items-center gap-2">
          <IconButton icon={Bell} label="התראות" badge={unread} onClick={() => nav('/notifications')} />
          <Link to="/settings" aria-label="פרופיל"><Avatar profile={me} size={44} /></Link>
        </div>
      </header>

      <motion.h1 initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-6 text-3xl font-bold">
        {greeting()}, {me.display_name} ❤️
      </motion.h1>
      <p className="mt-1 text-muted">{partner ? `${partner.display_name} ${g(partner.gender, 'מחכה', 'מחכה')} לדייט הבא שלכם` : ''}</p>

      <div className="mt-5"><InstallHint /></div>

      {loading ? <Skeleton className="h-80 w-full rounded-4xl" /> : next ? (
        <Link to={`/dates/${next.id}`} className="block">
          <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }}
            className="relative h-[22rem] overflow-hidden rounded-4xl shadow-soft">
            <DateVisual date={next} className="absolute inset-0 h-full w-full" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/10" />
            <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4">
              <span className="rounded-full bg-black/40 px-3 py-1 text-xs text-white backdrop-blur">הדייט הבא</span>
              <StatusBadge status={next.status} />
            </div>
            <div className="absolute inset-x-0 bottom-0 space-y-3 p-5 text-white">
              <div>
                <h2 className="text-2xl font-bold">{next.title}</h2>
                <p className="mt-1 text-sm text-white/80">{formatDate(next.starts_at)} · {formatTime(next.starts_at)}</p>
                <p className="mt-0.5 flex items-center gap-1 text-sm text-white/80">
                  {next.is_surprise && !next.is_revealed && !next.place_name
                    ? <><Gift className="h-4 w-4" /> מקום סודי</>
                    : <><MapPin className="h-4 w-4" /> {next.place_name ?? activityOf(next.activity_type)?.label}</>}
                  <span className="mx-1">·</span>
                  {next.created_by === uid ? 'יזמת את הדייט' : `${profileOf(next.created_by)?.display_name} ${g(profileOf(next.created_by)?.gender, 'יזם', 'יזמה')}`}
                </p>
              </div>
              <Countdown target={next.starts_at} />
              <span className="inline-flex items-center gap-1 text-sm font-semibold text-peach">לפרטים <ChevronLeft className="h-4 w-4" /></span>
            </div>
          </motion.div>
        </Link>
      ) : (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
          className="relative overflow-hidden rounded-4xl bg-gradient-to-br from-rose/40 via-card to-peach/20 p-7 text-center shadow-soft">
          <Sparkles className="mx-auto h-10 w-10 text-peach" />
          <h2 className="mt-3 text-2xl font-bold">אז מה עושים בדייט הבא שלנו?</h2>
          <p className="mt-1 text-sm text-muted">אין כרגע דייט מתוכנן</p>
          <div className="mt-5 flex justify-center gap-2">
            <Button icon={CalendarPlus} onClick={() => nav('/dates/new')}>תכנון דייט</Button>
            <Button variant="secondary" icon={Dices} onClick={() => nav('/wheel')}>הגרלה</Button>
          </div>
        </motion.div>
      )}

      <div className="mt-6 grid grid-cols-3 gap-3">
        {quick.map((q, i) => (
          <motion.div key={q.to} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.04 * i }}>
            <Link to={q.to} className="card relative flex flex-col items-center gap-2 px-2 py-4 text-center transition active:scale-95">
              <q.icon className="h-6 w-6 text-peach" />
              <span className="text-[13px] font-medium">{q.label}</span>
              {!!q.badge && <span className="absolute left-2 top-2 grid h-5 min-w-[1.25rem] place-items-center rounded-full bg-rose px-1 text-[11px] font-bold text-white">{q.badge}</span>}
            </Link>
          </motion.div>
        ))}
      </div>

      {waitingForMe.length > 0 && (
        <>
          <SectionTitle>ממתינות לתגובה שלך</SectionTitle>
          <div className="space-y-3">{waitingForMe.map((d) => <DateCard key={d.id} date={d} />)}</div>
        </>
      )}

      {upcoming.filter((d) => d.id !== next?.id).length > 0 && (
        <>
          <SectionTitle action={<Link to="/calendar" className="text-sm text-peach">ליומן</Link>}>בהמשך</SectionTitle>
          <div className="space-y-3">{upcoming.filter((d) => d.id !== next?.id && !waitingForMe.includes(d)).slice(0, 4).map((d) => <DateCard key={d.id} date={d} />)}</div>
        </>
      )}

      {partner && (
        <>
          <SectionTitle>מה {partner.display_name} {g(partner.gender, 'עשה', 'עשתה')} לאחרונה</SectionTitle>
          {partnerActivity.length === 0 ? <p className="text-sm text-muted">אין עדיין פעילות חדשה.</p> : (
            <div className="card divide-y divide-line/5 p-0">
              {partnerActivity.map((n) => (
                <Link key={n.id} to={n.link ?? '/notifications'} className="flex items-center gap-3 p-4">
                  <Avatar profile={partner} size={36} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{n.title}</p>
                    {n.body && <p className="truncate text-xs text-muted">{n.body}</p>}
                  </div>
                  <span className="flex items-center gap-1 text-xs text-muted"><Clock className="h-3 w-3" />{relativeTime(n.created_at)}</span>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

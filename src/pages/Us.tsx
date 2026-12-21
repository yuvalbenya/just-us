import { Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { CalendarDays, Images, Sparkles, Gamepad2, Settings, Bell, Inbox, Heart, Dices, Star } from 'lucide-react'
import { useMe } from '../context/AuthContext'
import { useNotifications } from '../context/NotificationsContext'
import { daysBetween, formatFull, todayInIsrael } from '../lib/time'
import { Avatar, SignedImage } from '../components/ui'

export default function Us() {
  const { me, partner, coupleSettings } = useMe()
  const { unread } = useNotifications()
  const since = coupleSettings?.together_since
  const today = todayInIsrael()
  let together: { days: number; years: number; months: number } | null = null
  if (since && since <= today) {
    const [y1, m1, d1] = since.split('-').map(Number)
    const [y2, m2, d2] = today.split('-').map(Number)
    let months = (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0)
    const years = Math.floor(months / 12); months -= years * 12
    together = { days: daysBetween(since, today), years, months }
  }
  const links = [
    { to: '/calendar', label: 'היומן שלנו', icon: CalendarDays },
    { to: '/memories', label: 'הזיכרונות שלנו', icon: Images },
    { to: '/wishlist', label: 'רשימת החלומות', icon: Star },
    { to: '/match', label: 'התאמה זוגית', icon: Sparkles },
    { to: '/wheel', label: 'גלגל ההחלטות', icon: Dices },
    { to: '/games', label: 'משחקים זוגיים', icon: Gamepad2 },
    { to: '/invitations', label: 'ההזמנות שלי', icon: Inbox },
    { to: '/notifications', label: `התראות${unread ? ` (${unread})` : ''}`, icon: Bell },
    { to: '/settings', label: 'הגדרות', icon: Settings },
  ]
  return (
    <div className="mx-auto max-w-2xl px-4 pt-[calc(env(safe-area-inset-top)+14px)]">
      <div className="relative overflow-hidden rounded-4xl shadow-soft">
        <SignedImage bucket="couple" path={coupleSettings?.couple_photo_path} className="h-64 w-full"
          fallback={<div className="h-64 w-full bg-gradient-to-br from-rose via-rose-deep to-peach/60" />} />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-5 text-white">
          <div className="mb-3 flex items-center">
            <Avatar profile={me} size={52} className="ring-white/80" />
            <Heart className="-mx-1 z-10 h-6 w-6 fill-rose text-rose" />
            <Avatar profile={partner} size={52} className="ring-white/80" />
          </div>
          <h1 className="text-2xl font-bold">{me.display_name} ו{partner?.display_name}</h1>
          {together ? (
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-1 text-white/85">
              ביחד {together.days.toLocaleString('he-IL')} ימים
              {together.years > 0 && ` · ${together.years} שנים`}{together.months > 0 && ` ו-${together.months} חודשים`}
              <span className="block text-xs text-white/60">מאז {formatFull(since + 'T12:00:00Z')}</span>
            </motion.p>
          ) : <Link to="/settings" className="mt-1 block text-sm text-peach">הוסיפו את תאריך תחילת הזוגיות בהגדרות ←</Link>}
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {links.map((l, i) => (
          <motion.div key={l.to} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
            <Link to={l.to} className="card flex items-center gap-3 p-4 active:scale-[.98]"><l.icon className="h-5 w-5 text-peach" /><span className="font-medium">{l.label}</span></Link>
          </motion.div>
        ))}
      </div>
    </div>
  )
}

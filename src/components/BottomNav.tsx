import { NavLink } from 'react-router-dom'
import { Home, MapPin, Plus, MessageCircle, HeartHandshake } from 'lucide-react'
import clsx from 'clsx'
import { useNotifications } from '../context/NotificationsContext'

export function BottomNav() {
  const { items } = useNotifications()
  const unreadMsgs = items.filter((n) => n.type === 'message' && !n.read_at).length
  const item = (to: string, label: string, Icon: typeof Home, badge?: number) => (
    <NavLink to={to} end={to === '/'} className={({ isActive }) => clsx('relative flex flex-1 flex-col items-center gap-1 py-2 text-[11px] transition', isActive ? 'text-cream' : 'text-muted')}>
      {({ isActive }) => (
        <>
          <Icon className={clsx('h-6 w-6', isActive && 'text-rose')} />
          <span>{label}</span>
          {!!badge && <span className="absolute right-[calc(50%-20px)] top-1 h-2.5 w-2.5 rounded-full bg-rose ring-2 ring-ink" />}
        </>
      )}
    </NavLink>
  )
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line/10 bg-ink/85 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden">
      <div className="mx-auto flex max-w-lg items-end px-2">
        {item('/', 'בית', Home)}
        {item('/places', 'מקומות', MapPin)}
        <NavLink to="/dates/new" aria-label="דייט חדש" className="relative -mt-7 flex flex-1 justify-center">
          <span className="grid h-16 w-16 place-items-center rounded-full bg-gradient-to-br from-rose to-peach text-white shadow-glow ring-4 ring-ink">
            <Plus className="h-8 w-8" />
          </span>
        </NavLink>
        {item('/chat', 'הודעות', MessageCircle, unreadMsgs)}
        {item('/us', 'אנחנו', HeartHandshake)}
      </div>
    </nav>
  )
}

/** Desktop side navigation */
export function SideNav() {
  const links = [
    ['/', 'בית'], ['/dates/new', 'דייט חדש'], ['/invitations', 'ההזמנות שלי'], ['/places', 'המקומות שלנו'], ['/match', 'התאמה זוגית'],
    ['/wheel', 'גלגל ההחלטות'], ['/calendar', 'יומן'], ['/memories', 'זיכרונות'], ['/wishlist', 'רשימת חלומות'],
    ['/games', 'משחקים'], ['/chat', 'הודעות'], ['/notifications', 'התראות'], ['/us', 'אנחנו'], ['/settings', 'הגדרות'],
  ]
  return (
    <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-1 border-l border-line/10 p-5 lg:flex">
      {links.map(([to, label]) => (
        <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => clsx('rounded-2xl px-4 py-2.5 text-[15px] transition', isActive ? 'bg-rose/20 text-cream' : 'text-muted hover:bg-line/5')}>
          {label}
        </NavLink>
      ))}
    </aside>
  )
}

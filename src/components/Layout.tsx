import { Outlet, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { BottomNav, SideNav } from './BottomNav'
import { OfflineBanner } from './OfflineBanner'

export function Layout() {
  const loc = useLocation()
  const hideNav = loc.pathname.startsWith('/chat')
  return (
    <div className="flex min-h-dvh">
      <SideNav />
      <main className="min-w-0 flex-1">
        <OfflineBanner />
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={loc.pathname}
            initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 14 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className={hideNav ? '' : 'safe-bottom lg:pb-10'}>
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>
      {!hideNav && <BottomNav />}
    </div>
  )
}

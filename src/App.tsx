import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import { NotificationsProvider } from './context/NotificationsContext'
import { DatesProvider } from './context/DatesContext'
import { Layout } from './components/Layout'
import { Splash } from './components/Logo'
import { EmptyState, Button } from './components/ui'
import { HeartCrack } from 'lucide-react'
import Login from './pages/Login'
import Home from './pages/Home'

const NewDate = lazy(() => import('./pages/NewDate'))
const DateDetails = lazy(() => import('./pages/DateDetails'))
const Invitations = lazy(() => import('./pages/Invitations'))
const Notifications = lazy(() => import('./pages/Notifications'))
const Chat = lazy(() => import('./pages/Chat'))
const Places = lazy(() => import('./pages/Places'))
const Match = lazy(() => import('./pages/Match'))
const Wheel = lazy(() => import('./pages/Wheel'))
const Calendar = lazy(() => import('./pages/Calendar'))
const Memories = lazy(() => import('./pages/Memories'))
const MemoryDetail = lazy(() => import('./pages/MemoryDetail'))
const Wishlist = lazy(() => import('./pages/Wishlist'))
const Games = lazy(() => import('./pages/Games'))
const Us = lazy(() => import('./pages/Us'))
const Settings = lazy(() => import('./pages/Settings'))

function Protected() {
  const { session, loading, me, coupleId, signOut } = useAuth()
  if (loading) return <Splash />
  if (!session) return <Navigate to="/login" replace />
  if (!me || !coupleId) {
    return (
      <div className="grid min-h-dvh place-items-center px-6">
        <EmptyState icon={HeartCrack} title="החשבון עוד לא משויך למרחב הזוגי" text="הריצו את סקריפט יצירת המשתמשים (ראו README)"
          action={<Button variant="secondary" onClick={signOut}>התנתקות</Button>} />
      </div>
    )
  }
  return (
    <NotificationsProvider>
      <DatesProvider>
        <Suspense fallback={<Splash />}>
          <Layout />
        </Suspense>
      </DatesProvider>
    </NotificationsProvider>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Protected />}>
        <Route index element={<Home />} />
        <Route path="dates/new" element={<NewDate />} />
        <Route path="dates/:id" element={<DateDetails />} />
        <Route path="dates/:id/edit" element={<NewDate />} />
        <Route path="invitations" element={<Invitations />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="chat" element={<Chat />} />
        <Route path="places" element={<Places />} />
        <Route path="match" element={<Match />} />
        <Route path="wheel" element={<Wheel />} />
        <Route path="calendar" element={<Calendar />} />
        <Route path="memories" element={<Memories />} />
        <Route path="memories/:dateId" element={<MemoryDetail />} />
        <Route path="wishlist" element={<Wishlist />} />
        <Route path="games" element={<Games />} />
        <Route path="us" element={<Us />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

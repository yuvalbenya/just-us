import { useEffect, useState } from 'react'
import { WifiOff } from 'lucide-react'

export function OfflineBanner() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])
  if (online) return null
  return (
    <div className="sticky top-0 z-30 flex items-center justify-center gap-2 bg-peach/90 px-4 py-2 pt-[calc(env(safe-area-inset-top)+8px)] text-sm font-medium text-ink">
      <WifiOff className="h-4 w-4" /> אין חיבור לאינטרנט – נחזור ברגע שהחיבור יחזור
    </div>
  )
}

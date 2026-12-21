import { useEffect, useState } from 'react'
import { Share, PlusSquare, X } from 'lucide-react'
import { isIos, isStandalone } from '../lib/push'

/** iPhone users must add the app to the Home Screen before Web Push can work. */
export function InstallHint({ force }: { force?: boolean }) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (isIos() && !isStandalone() && (force || localStorage.getItem('justus-install-hint') !== 'dismissed')) setShow(true)
  }, [force])
  if (!show) return null
  return (
    <div className="card relative mb-4 border-peach/30 bg-gradient-to-br from-card to-rose/20 p-4">
      {!force && (
        <button className="absolute left-3 top-3 text-muted" aria-label="סגירה"
          onClick={() => { localStorage.setItem('justus-install-hint', 'dismissed'); setShow(false) }}><X className="h-4 w-4" /></button>
      )}
      <p className="font-semibold">להתקנה באייפון ולקבלת התראות</p>
      <ol className="mt-2 space-y-1.5 text-sm text-muted">
        <li className="flex items-center gap-2">1. פתחו את האתר ב-Safari ולחצו על <Share className="inline h-4 w-4 text-cream" /> שיתוף</li>
        <li className="flex items-center gap-2">2. בחרו <PlusSquare className="inline h-4 w-4 text-cream" /> "הוספה למסך הבית"</li>
        <li>3. פתחו את Just Us מהאייקון החדש והפעילו התראות בהגדרות</li>
      </ol>
      <p className="mt-2 text-xs text-muted/80">נדרש iOS 16.4 ומעלה.</p>
    </div>
  )
}

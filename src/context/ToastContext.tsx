import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, AlertCircle, Bell } from 'lucide-react'

type Kind = 'success' | 'error' | 'info'
interface Toast { id: number; kind: Kind; text: string; onClick?: () => void }
const Ctx = createContext<(text: string, kind?: Kind, onClick?: () => void) => void>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const push = useCallback((text: string, kind: Kind = 'success', onClick?: () => void) => {
    const id = Date.now() + Math.random()
    setToasts((t) => [...t.slice(-2), { id, kind, text, onClick }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000)
  }, [])
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+12px)] z-[100] flex flex-col items-center gap-2 px-4">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.button
              key={t.id}
              initial={{ opacity: 0, y: -20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -20 }}
              onClick={() => { t.onClick?.(); setToasts((x) => x.filter((y) => y.id !== t.id)) }}
              className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl border border-line bg-card/95 px-4 py-3 text-right text-sm text-cream shadow-soft backdrop-blur"
            >
              {t.kind === 'success' && <CheckCircle2 className="h-5 w-5 shrink-0 text-mint" />}
              {t.kind === 'error' && <AlertCircle className="h-5 w-5 shrink-0 text-red-300" />}
              {t.kind === 'info' && <Bell className="h-5 w-5 shrink-0 text-peach" />}
              <span className="flex-1">{t.text}</span>
            </motion.button>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  )
}
export const useToast = () => useContext(Ctx)

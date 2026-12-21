import { forwardRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronRight, Loader2, Star, X, type LucideIcon } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import clsx from 'clsx'
import { useSignedUrl } from '../hooks/useSignedUrl'
import type { Bucket } from '../lib/storage'
import type { DateStatus, Profile } from '../lib/types'
import { STATUS } from '../lib/constants'

type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success'
export function Button({
  variant = 'primary', loading, icon: Icon, className, children, disabled, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; loading?: boolean; icon?: LucideIcon }) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={clsx(
        'inline-flex min-h-[3rem] items-center justify-center gap-2 rounded-2xl px-5 text-[15px] font-semibold transition active:scale-[.98] disabled:opacity-50',
        variant === 'primary' && 'bg-gradient-to-l from-rose to-rose-deep text-white shadow-glow',
        variant === 'secondary' && 'border border-line/10 bg-card text-cream',
        variant === 'ghost' && 'text-cream hover:bg-line/5',
        variant === 'danger' && 'border border-red-400/30 bg-red-400/10 text-red-300',
        variant === 'success' && 'bg-mint text-ink',
        className,
      )}
    >
      {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : Icon && <Icon className="h-5 w-5" />}
      {children}
    </button>
  )
}

export function IconButton({ icon: Icon, label, className, badge, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; badge?: number }) {
  return (
    <button aria-label={label} title={label} {...rest}
      className={clsx('relative grid h-11 w-11 place-items-center rounded-2xl border border-line/10 bg-card/70 text-cream transition active:scale-95', className)}>
      <Icon className="h-5 w-5" />
      {!!badge && badge > 0 && (
        <span className="absolute -left-1 -top-1 grid h-5 min-w-[1.25rem] place-items-center rounded-full bg-rose px-1 text-[11px] font-bold text-white">
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </button>
  )
}

export function Card({ className, children, onClick }: { className?: string; children: ReactNode; onClick?: () => void }) {
  return <div onClick={onClick} className={clsx('card p-4', onClick && 'cursor-pointer transition active:scale-[.99]', className)}>{children}</div>
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-muted/80">{hint}</span>}
    </label>
  )
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, ...p }, ref) => (
  <input ref={ref} {...p} className={clsx('input', className)} />
))
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, ...p }, ref) => (
  <textarea ref={ref} rows={3} {...p} className={clsx('input resize-none', className)} />
))
export function Select({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={clsx('input appearance-none', className)}>{children}</select>
}

export function Chip({ active, children, onClick, icon: Icon }: { active?: boolean; children: ReactNode; onClick?: () => void; icon?: LucideIcon }) {
  return (
    <button type="button" onClick={onClick}
      className={clsx('inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm transition',
        active ? 'border-rose bg-rose/20 text-cream' : 'border-line/10 bg-card/60 text-muted')}>
      {Icon && <Icon className="h-4 w-4" />}
      {children}
    </button>
  )
}

export function Toggle({ checked, onChange, label, desc }: { checked: boolean; onChange: (v: boolean) => void; label: string; desc?: string }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="flex w-full items-center justify-between gap-4 py-2 text-right">
      <span>
        <span className="block text-[15px]">{label}</span>
        {desc && <span className="block text-xs text-muted">{desc}</span>}
      </span>
      <span className={clsx('relative h-7 w-12 shrink-0 rounded-full transition', checked ? 'bg-rose' : 'bg-line/15')}>
        <motion.span layout className={clsx('absolute top-1 h-5 w-5 rounded-full bg-white shadow', checked ? 'left-1' : 'right-1')} />
      </span>
    </button>
  )
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('skeleton rounded-2xl', className)} />
}

export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-4 grid h-16 w-16 place-items-center rounded-3xl bg-gradient-to-br from-rose/30 to-peach/20">
        <Icon className="h-8 w-8 text-peach" />
      </div>
      <h3 className="text-lg font-semibold">{title}</h3>
      {text && <p className="mt-1 max-w-xs text-sm text-muted">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </motion.div>
  )
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title?: string; children: ReactNode }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-t-4xl border border-line/10 bg-ink p-5 pb-[calc(env(safe-area-inset-bottom)+1.25rem)] sm:rounded-4xl"
          >
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-line/15 sm:hidden" />
            {title && (
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-xl font-bold">{title}</h2>
                <button onClick={onClose} aria-label="סגירה" className="grid h-9 w-9 place-items-center rounded-full bg-line/5"><X className="h-5 w-5" /></button>
              </div>
            )}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

export function SignedImage({ bucket, path, className, alt = '', fallback }: { bucket: Bucket; path: string | null | undefined; className?: string; alt?: string; fallback?: ReactNode }) {
  const url = useSignedUrl(bucket, path)
  if (!path) return <>{fallback ?? null}</>
  if (!url) return <div className={clsx('skeleton', className)} />
  return <img src={url} alt={alt} loading="lazy" className={clsx('object-cover', className)} />
}

export function Avatar({ profile, size = 44, className }: { profile: Profile | null | undefined; size?: number; className?: string }) {
  const initial = profile?.display_name?.[0] ?? '?'
  return (
    <div style={{ width: size, height: size }} className={clsx('shrink-0 overflow-hidden rounded-full ring-2 ring-rose/40', className)}>
      <SignedImage bucket="avatars" path={profile?.avatar_path} className="h-full w-full"
        fallback={<div className="grid h-full w-full place-items-center bg-gradient-to-br from-rose to-peach font-bold text-white" style={{ fontSize: size * 0.42 }}>{initial}</div>} />
    </div>
  )
}

export function PageHeader({ title, subtitle, back, action }: { title: string; subtitle?: string; back?: boolean; action?: ReactNode }) {
  const nav = useNavigate()
  return (
    <header className="mb-5 flex items-center gap-3 pt-[calc(env(safe-area-inset-top)+12px)]">
      {back && (
        <button onClick={() => (history.length > 1 ? nav(-1) : nav('/'))} aria-label="חזרה"
          className="grid h-11 w-11 place-items-center rounded-2xl border border-line/10 bg-card/70"><ChevronRight className="h-5 w-5" /></button>
      )}
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-2xl font-bold">{title}</h1>
        {subtitle && <p className="truncate text-sm text-muted">{subtitle}</p>}
      </div>
      {action}
    </header>
  )
}

export function StatusBadge({ status }: { status: DateStatus }) {
  const s = STATUS[status]
  return <span className={clsx('inline-flex items-center rounded-full px-2.5 py-1 text-xs font-medium', s.cls)}>{s.label}</span>
}

export function Stars({ value, onChange, size = 28 }: { value: number | null; onChange?: (v: number) => void; size?: number }) {
  return (
    <div className="flex gap-1" dir="ltr">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" disabled={!onChange} onClick={() => onChange?.(n)} aria-label={`${n} כוכבים`}>
          <Star style={{ width: size, height: size }} className={clsx('transition', (value ?? 0) >= n ? 'fill-peach text-peach' : 'text-line/25')} />
        </button>
      ))}
    </div>
  )
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={clsx('h-6 w-6 animate-spin text-rose', className)} />
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-3 mt-7 flex items-center justify-between">
      <h2 className="text-lg font-bold">{children}</h2>
      {action}
    </div>
  )
}

import { Heart } from 'lucide-react'
import clsx from 'clsx'

export function Logo({ size = 'md', className }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const s = { sm: 'text-xl', md: 'text-2xl', lg: 'text-5xl' }[size]
  const h = { sm: 'h-4 w-4', md: 'h-5 w-5', lg: 'h-10 w-10' }[size]
  return (
    <div dir="ltr" className={clsx('inline-flex items-center gap-1.5 font-semibold tracking-tight', s, className)}>
      <span className="text-gradient" style={{ fontFamily: 'Georgia, "Times New Roman", serif', fontStyle: 'italic' }}>Just</span>
      <Heart className={clsx(h, 'fill-rose text-rose')} />
      <span className="text-gradient" style={{ fontFamily: 'Georgia, "Times New Roman", serif', fontStyle: 'italic' }}>Us</span>
    </div>
  )
}

export function Splash() {
  return (
    <div className="fixed inset-0 grid place-items-center bg-ink">
      <div className="flex flex-col items-center gap-4 animate-pulse">
        <Logo size="lg" />
        <p className="text-sm text-muted">רק שנינו</p>
      </div>
    </div>
  )
}

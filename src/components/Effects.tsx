import { motion } from 'framer-motion'
import { Heart } from 'lucide-react'
import { useMemo } from 'react'

/** Soft floating hearts – used when a date is approved. */
export function FloatingHearts({ count = 18 }: { count?: number }) {
  const hearts = useMemo(() => Array.from({ length: count }, (_, i) => ({
    id: i, x: Math.random() * 100, size: 14 + Math.random() * 22, delay: Math.random() * 0.8, dur: 2.2 + Math.random() * 1.6,
    color: ['#B66C78', '#E8B6A9', '#FFF4ED'][i % 3],
  })), [count])
  return (
    <div className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
      {hearts.map((h) => (
        <motion.div key={h.id} className="absolute bottom-[-40px]" style={{ left: `${h.x}%` }}
          initial={{ y: 0, opacity: 0, scale: 0.6 }}
          animate={{ y: '-110vh', opacity: [0, 1, 1, 0], scale: 1, x: [0, 12, -12, 0] }}
          transition={{ duration: h.dur, delay: h.delay, ease: 'easeOut' }}>
          <Heart style={{ width: h.size, height: h.size, color: h.color, fill: h.color }} />
        </motion.div>
      ))}
    </div>
  )
}

/** Celebration burst – used for matches. */
export function Confetti({ count = 60 }: { count?: number }) {
  const parts = useMemo(() => Array.from({ length: count }, (_, i) => {
    const a = (Math.PI * 2 * i) / count + Math.random() * 0.3
    const r = 140 + Math.random() * 220
    return { id: i, x: Math.cos(a) * r, y: Math.sin(a) * r, rot: Math.random() * 720, color: ['#B66C78', '#E8B6A9', '#A7D9B0', '#FFF4ED'][i % 4], w: 6 + Math.random() * 6 }
  }), [count])
  return (
    <div className="pointer-events-none fixed inset-0 z-[60] grid place-items-center">
      {parts.map((p) => (
        <motion.span key={p.id} className="absolute rounded-sm" style={{ width: p.w, height: p.w * 1.6, background: p.color }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
          animate={{ x: p.x, y: [0, p.y, p.y + 260], opacity: [1, 1, 0], rotate: p.rot }}
          transition={{ duration: 2.2, ease: 'easeOut' }} />
      ))}
    </div>
  )
}

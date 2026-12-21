import { useEffect, useState } from 'react'
import { countdownParts } from '../lib/time'

export function useCountdown(target: string | null | undefined) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!target) return
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [target])
  return target ? countdownParts(target, now) : null
}

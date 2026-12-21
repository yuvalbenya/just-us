import { useCallback, useRef, useState } from 'react'
import { useToast } from '../context/ToastContext'
import { heError } from '../lib/errors'

/** Prevents double-submits and shows Hebrew errors. */
export function useSubmitGuard() {
  const busyRef = useRef(false)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const run = useCallback(async <T,>(fn: () => Promise<T>): Promise<T | undefined> => {
    if (busyRef.current) return
    busyRef.current = true
    setBusy(true)
    try {
      return await fn()
    } catch (e) {
      console.error(e)
      toast(heError(e), 'error')
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }, [toast])
  return { busy, run }
}

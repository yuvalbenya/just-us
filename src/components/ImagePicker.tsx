import { useRef, useState } from 'react'
import { ImagePlus, Loader2, X } from 'lucide-react'
import { uploadImage, type Bucket } from '../lib/storage'
import { useMe } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { SignedImage } from './ui'

export function ImagePicker({ bucket, value, onChange, label = 'הוספת תמונה', className = 'h-44' }: {
  bucket: Bucket; value: string | null; onChange: (path: string | null) => void; label?: string; className?: string
}) {
  const ref = useRef<HTMLInputElement>(null)
  const { coupleId, uid } = useMe()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const pick = async (f: File | undefined) => {
    if (!f) return
    setBusy(true)
    try { onChange(await uploadImage(bucket, coupleId, uid, f)) } catch { toast('העלאת התמונה נכשלה', 'error') } finally { setBusy(false) }
  }
  return (
    <div className={`relative overflow-hidden rounded-3xl border border-dashed border-line/20 bg-ink/40 ${className}`}>
      <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
      {value ? (
        <>
          <SignedImage bucket={bucket} path={value} className="h-full w-full" />
          <button type="button" onClick={() => onChange(null)} aria-label="הסרת תמונה"
            className="absolute left-3 top-3 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white"><X className="h-5 w-5" /></button>
        </>
      ) : (
        <button type="button" onClick={() => ref.current?.click()} className="flex h-full w-full flex-col items-center justify-center gap-2 text-muted">
          {busy ? <Loader2 className="h-7 w-7 animate-spin text-rose" /> : <ImagePlus className="h-7 w-7" />}
          <span className="text-sm">{label}</span>
        </button>
      )}
    </div>
  )
}

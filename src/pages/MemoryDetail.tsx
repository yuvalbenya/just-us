import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ImagePlus, Loader2, Trash2, CheckCircle2, Heart, X } from 'lucide-react'
import clsx from 'clsx'
import { supabase } from '../lib/supabase'
import { useMe } from '../context/AuthContext'
import { useDates } from '../context/DatesContext'
import { useToast } from '../context/ToastContext'
import { useSubmitGuard } from '../hooks/useSubmitGuard'
import { uploadImage, signedUrl } from '../lib/storage'
import type { MemoryPhoto, Review } from '../lib/types'
import { formatFull } from '../lib/time'
import { activityOf } from '../lib/constants'
import { g } from '../lib/g'
import { Avatar, Button, Card, EmptyState, Field, PageHeader, SignedImage, Skeleton, Stars, Textarea } from '../components/ui'
import { DateVisual } from '../components/DateCard'

const ASPECTS = [
  { key: 'food', label: 'אוכל' }, { key: 'atmosphere', label: 'אווירה' }, { key: 'service', label: 'שירות' }, { key: 'experience', label: 'החוויה הכללית' },
] as const

export default function MemoryDetail() {
  const { dateId } = useParams()
  const { uid, coupleId, partner, profileOf } = useMe()
  const { byId, loading, reload } = useDates()
  const nav = useNavigate()
  const toast = useToast()
  const d = byId(dateId)
  const [memoryId, setMemoryId] = useState<string | null>(null)
  const [photos, setPhotos] = useState<MemoryPhoto[]>([])
  const [reviews, setReviews] = useState<Review[]>([])
  const [uploading, setUploading] = useState(0)
  const [lightbox, setLightbox] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const { busy, run } = useSubmitGuard()
  const [mine, setMine] = useState<Partial<Review>>({})

  useEffect(() => {
    if (!d || d.status !== 'completed') return
    ;(async () => {
      const { data: mid, error } = await supabase.rpc('ensure_memory', { p_date: d.id })
      if (error) return
      setMemoryId(mid as string)
      const [{ data: ph }, { data: rv }] = await Promise.all([
        supabase.from('memory_photos').select('*').eq('memory_id', mid).order('created_at'),
        supabase.from('reviews').select('*').eq('date_id', d.id),
      ])
      setPhotos((ph ?? []) as MemoryPhoto[])
      const list = (rv ?? []) as Review[]
      setReviews(list)
      setMine(list.find((r) => r.user_id === uid) ?? {})
    })()
  }, [d?.id, d?.status, uid]) // eslint-disable-line react-hooks/exhaustive-deps

  if (loading) return <div className="px-4 pt-16"><Skeleton className="h-64" /></div>
  if (!d) return <div className="px-4"><PageHeader back title="זיכרון" /><EmptyState icon={Heart} title="הדייט לא נמצא" /></div>

  if (d.status !== 'completed') {
    const canComplete = d.status === 'approved' && new Date(d.starts_at) <= new Date()
    return (
      <div className="mx-auto max-w-2xl px-4">
        <PageHeader back title={d.title} />
        <EmptyState icon={Heart} title="הדייט עוד לא סומן כהתקיים" text="אחרי הדייט אפשר להוסיף דירוג ותמונות"
          action={canComplete && <Button icon={CheckCircle2} onClick={() => run(async () => {
            const { error } = await supabase.rpc('complete_date', { p_id: d.id }); if (error) throw error; await reload()
          })}>הדייט התקיים</Button>} />
      </div>
    )
  }

  const addPhotos = async (files: FileList | null) => {
    if (!files || !memoryId) return
    const arr = Array.from(files).slice(0, 10)
    setUploading(arr.length)
    for (const f of arr) {
      try {
        const path = await uploadImage('memories', coupleId, uid, f)
        const { data, error } = await supabase.from('memory_photos').insert({ memory_id: memoryId, couple_id: coupleId, uploaded_by: uid, path }).select().single()
        if (error) throw error
        setPhotos((x) => [...x, data as MemoryPhoto])
      } catch { toast('אחת התמונות לא עלתה', 'error') }
      setUploading((n) => n - 1)
    }
  }

  const delPhoto = (p: MemoryPhoto) => run(async () => {
    if (!confirm('למחוק את התמונה?')) return
    const { error } = await supabase.from('memory_photos').delete().eq('id', p.id)
    if (error) throw error
    await supabase.storage.from('memories').remove([p.path])
    setPhotos((x) => x.filter((y) => y.id !== p.id))
  })

  const saveReview = () => run(async () => {
    if (!mine.rating) return toast('בחרו דירוג אישי', 'error')
    const row = {
      date_id: d.id, couple_id: coupleId, user_id: uid, rating: mine.rating, food: mine.food ?? null, atmosphere: mine.atmosphere ?? null,
      service: mine.service ?? null, experience: mine.experience ?? null, notes: mine.notes?.trim() || null, would_return: mine.would_return ?? null,
    }
    const { data, error } = await supabase.from('reviews').upsert(row, { onConflict: 'date_id,user_id' }).select().single()
    if (error) throw error
    setReviews((x) => [...x.filter((r) => r.user_id !== uid), data as Review])
    toast('הדירוג נשמר ⭐')
  })

  const theirs = reviews.find((r) => r.user_id !== uid)

  return (
    <div className="mx-auto max-w-2xl">
      <div className="relative h-56">
        <DateVisual date={d} className="absolute inset-0 h-full w-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink to-black/20" />
        <div className="absolute inset-x-0 top-0 px-4"><PageHeader back title="" /></div>
        <div className="absolute bottom-0 p-5">
          <h1 className="text-2xl font-bold">{d.title}</h1>
          <p className="text-sm text-muted">{formatFull(d.starts_at)} · {d.place_name ?? activityOf(d.activity_type)?.label}</p>
        </div>
      </div>

      <div className="space-y-4 px-4">
        <Card>
          <div className="mb-3 flex items-center justify-between">
            <p className="font-semibold">התמונות שלנו ({photos.length})</p>
            <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { void addPhotos(e.target.files); e.target.value = '' }} />
            <Button variant="secondary" icon={uploading ? Loader2 : ImagePlus} className={clsx('px-3 text-sm', uploading && '[&>svg]:animate-spin')} onClick={() => fileRef.current?.click()} disabled={!!uploading}>
              {uploading ? `מעלה ${uploading}…` : 'הוספה'}
            </Button>
          </div>
          {photos.length === 0 ? <p className="py-6 text-center text-sm text-muted">עוד אין תמונות מהדייט הזה</p> : (
            <div className="grid grid-cols-3 gap-2">
              {photos.map((p) => (
                <div key={p.id} className="group relative aspect-square overflow-hidden rounded-2xl">
                  <button className="h-full w-full" onClick={async () => setLightbox(await signedUrl('memories', p.path))}><SignedImage bucket="memories" path={p.path} className="h-full w-full" /></button>
                  {p.uploaded_by === uid && (
                    <button onClick={() => delPhoto(p)} aria-label="מחיקה" className="absolute left-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white"><Trash2 className="h-3.5 w-3.5" /></button>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="space-y-4">
          <p className="font-semibold">הדירוג שלי</p>
          <div className="flex items-center justify-between"><span>דירוג אישי</span><Stars value={mine.rating ?? null} onChange={(v) => setMine({ ...mine, rating: v })} /></div>
          {ASPECTS.map((a) => (
            <div key={a.key} className="flex items-center justify-between">
              <span className="text-sm text-muted">{a.label}</span>
              <Stars size={22} value={(mine[a.key] as number | null) ?? null} onChange={(v) => setMine({ ...mine, [a.key]: v })} />
            </div>
          ))}
          <div>
            <span className="label">נרצה לחזור לשם?</span>
            <div className="grid grid-cols-2 gap-2">
              {[true, false].map((v) => (
                <button key={String(v)} type="button" onClick={() => setMine({ ...mine, would_return: v })}
                  className={clsx('rounded-2xl border py-3 text-sm', mine.would_return === v ? 'border-rose bg-rose/20' : 'border-line/10 text-muted')}>{v ? 'בטח! 😍' : 'פעם אחת הספיקה'}</button>
              ))}
            </div>
          </div>
          <Field label="הערות אישיות"><Textarea maxLength={2000} value={mine.notes ?? ''} onChange={(e) => setMine({ ...mine, notes: e.target.value })} placeholder="מה הכי אהבתי…" /></Field>
          <Button className="w-full" loading={busy} onClick={saveReview}>שמירת הדירוג</Button>
        </Card>

        <Card>
          <div className="mb-3 flex items-center gap-2"><Avatar profile={partner} size={32} /><p className="font-semibold">הדירוג של {partner?.display_name}</p></div>
          {!theirs ? <p className="text-sm text-muted">{partner?.display_name} עוד לא {g(partner?.gender, 'דירג', 'דירגה')}</p> : (
            <div className="space-y-2">
              <Stars value={theirs.rating} size={22} />
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-muted">
                {ASPECTS.map((a) => theirs[a.key] ? <span key={a.key}>{a.label}: {theirs[a.key]}★</span> : null)}
                {theirs.would_return != null && <span>{theirs.would_return ? 'רוצה לחזור' : 'לא בהכרח לחזור'}</span>}
              </div>
              {theirs.notes && <p className="rounded-2xl bg-black/20 p-3 text-sm italic">"{theirs.notes}" — {profileOf(theirs.user_id)?.display_name}</p>}
            </div>
          )}
        </Card>
        <Button variant="ghost" className="w-full" onClick={() => nav(`/dates/${d.id}`)}>לפרטי הדייט</Button>
      </div>

      {lightbox && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/95 p-4" onClick={() => setLightbox(null)}>
          <button className="absolute left-4 top-[calc(env(safe-area-inset-top)+16px)] text-white" aria-label="סגירה"><X className="h-7 w-7" /></button>
          <img src={lightbox} alt="" className="max-h-full max-w-full rounded-2xl object-contain" />
        </div>
      )}
    </div>
  )
}

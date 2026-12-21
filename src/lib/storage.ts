import { supabase } from './supabase'

export type Bucket = 'avatars' | 'places' | 'dates' | 'chat' | 'memories' | 'wishlist' | 'couple'

/** Resize to max 1600px & re-encode as JPEG – keeps us well inside the free Storage quota. */
export async function compressImage(file: File, maxSide = 1600, quality = 0.82): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('not_image')
  if (file.type === 'image/gif') return file
  const bitmap = await createImageBitmap(file).catch(() => null)
  if (!bitmap) return file
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return await new Promise((res) => canvas.toBlob((b) => res(b ?? file), 'image/jpeg', quality))
}

export async function uploadImage(bucket: Bucket, coupleId: string, userId: string, file: File) {
  const blob = await compressImage(file)
  const ext = blob.type === 'image/gif' ? 'gif' : 'jpg'
  const path = `${coupleId}/${userId}/${crypto.randomUUID()}.${ext}`
  const { error } = await supabase.storage.from(bucket).upload(path, blob, { contentType: blob.type || 'image/jpeg', upsert: false })
  if (error) throw error
  return path
}

const cache = new Map<string, { url: string; exp: number }>()
const inflight = new Map<string, Promise<string | null>>()

export async function signedUrl(bucket: Bucket, path: string): Promise<string | null> {
  const key = `${bucket}/${path}`
  const c = cache.get(key)
  if (c && c.exp > Date.now()) return c.url
  if (inflight.has(key)) return inflight.get(key)!
  const p = supabase.storage
    .from(bucket)
    .createSignedUrl(path, 3600)
    .then(({ data }) => {
      inflight.delete(key)
      if (!data?.signedUrl) return null
      cache.set(key, { url: data.signedUrl, exp: Date.now() + 50 * 60_000 })
      return data.signedUrl
    })
  inflight.set(key, p)
  return p
}

export const clearSignedCache = () => cache.clear()

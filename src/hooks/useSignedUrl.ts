import { useEffect, useState } from 'react'
import { signedUrl, type Bucket } from '../lib/storage'

export function useSignedUrl(bucket: Bucket, path: string | null | undefined) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    setUrl(null)
    if (path) signedUrl(bucket, path).then((u) => alive && setUrl(u))
    return () => { alive = false }
  }, [bucket, path])
  return url
}

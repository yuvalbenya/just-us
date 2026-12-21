import { useEffect, useRef, useState } from 'react'
import { Camera, Moon, Sun, Bell, BellOff, LogOut, KeyRound, Heart, Clock, Loader2, Send } from 'lucide-react'
import clsx from 'clsx'
import { supabase, kickPush } from '../lib/supabase'
import { useMe } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useSubmitGuard } from '../hooks/useSubmitGuard'
import { uploadImage } from '../lib/storage'
import { disablePushOnThisDevice, enablePush, isIos, isStandalone, pushIsActive, pushSupported } from '../lib/push'
import { NOTIFICATION_TYPES, REMINDER_OPTIONS } from '../lib/constants'
import { heError } from '../lib/errors'
import { Avatar, Button, Card, Chip, Field, Input, PageHeader, SectionTitle, Toggle } from '../components/ui'
import { ImagePicker } from '../components/ImagePicker'
import { InstallHint } from '../components/InstallHint'

export default function Settings() {
  const { me, uid, coupleId, settings, coupleSettings, updateSettings, updateCoupleSettings, reload, signOut } = useMe()
  const toast = useToast()
  const { busy, run } = useSubmitGuard()
  const fileRef = useRef<HTMLInputElement>(null)
  const [avatarBusy, setAvatarBusy] = useState(false)
  const [pushOn, setPushOn] = useState<boolean | null>(null)
  const [pushBusy, setPushBusy] = useState(false)
  const [pw, setPw] = useState({ a: '', b: '' })
  const [since, setSince] = useState(coupleSettings?.together_since ?? '')

  useEffect(() => { void pushIsActive().then(setPushOn) }, [])

  const save = (patch: Parameters<typeof updateSettings>[0]) => updateSettings(patch).catch((e) => toast(heError(e), 'error'))

  const changeAvatar = async (f?: File) => {
    if (!f) return
    setAvatarBusy(true)
    try {
      const path = await uploadImage('avatars', coupleId, uid, f)
      const { error } = await supabase.from('profiles').update({ avatar_path: path }).eq('id', uid)
      if (error) throw error
      await reload(); toast('התמונה עודכנה')
    } catch (e) { toast(heError(e), 'error') } finally { setAvatarBusy(false) }
  }

  const togglePush = async () => {
    setPushBusy(true)
    try {
      if (pushOn) { await disablePushOnThisDevice(); setPushOn(false); toast('ההתראות במכשיר הזה כובו') }
      else { await enablePush(uid); setPushOn(await pushIsActive()); await reload(); toast('ההתראות הופעלו 🔔') }
    } catch (e) { toast(e instanceof Error && /[\u0590-\u05FF]/.test(e.message) ? e.message : heError(e), 'error') } finally { setPushBusy(false) }
  }

  const changePassword = () => run(async () => {
    if (pw.a.length < 6) return toast('הסיסמה חייבת להכיל לפחות 6 תווים', 'error')
    if (pw.a !== pw.b) return toast('הסיסמאות לא תואמות', 'error')
    const { error } = await supabase.auth.updateUser({ password: pw.a })
    if (error) throw error
    setPw({ a: '', b: '' }); toast('הסיסמה שונתה')
  })

  const types = settings?.notification_types ?? {}
  const quietOn = Boolean(settings?.quiet_start && settings?.quiet_end)

  return (
    <div className="mx-auto max-w-2xl px-4">
      <PageHeader back title="פרופיל והגדרות" />

      <Card className="flex items-center gap-4">
        <div className="relative">
          <Avatar profile={me} size={76} />
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void changeAvatar(e.target.files?.[0])} />
          <button onClick={() => fileRef.current?.click()} aria-label="החלפת תמונת פרופיל" className="absolute -bottom-1 -left-1 grid h-8 w-8 place-items-center rounded-full bg-rose text-white">
            {avatarBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
          </button>
        </div>
        <div><p className="text-xl font-bold">{me.display_name}</p><p className="text-sm text-muted">@{me.username}</p></div>
      </Card>

      <SectionTitle>מראה</SectionTitle>
      <Card className="grid grid-cols-2 gap-2 p-2">
        {(['dark', 'light'] as const).map((t) => (
          <button key={t} onClick={() => void save({ theme: t })} className={clsx('flex items-center justify-center gap-2 rounded-2xl py-3', settings?.theme === t ? 'bg-rose text-white' : 'text-muted')}>
            {t === 'dark' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}{t === 'dark' ? 'כהה' : 'בהיר'}
          </button>
        ))}
      </Card>

      <SectionTitle>התראות</SectionTitle>
      {isIos() && !isStandalone() && <InstallHint force />}
      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="font-medium">התראות Push במכשיר הזה</p>
            <p className="text-xs text-muted">
              {!pushSupported() ? 'הדפדפן לא תומך בהתראות Push' : pushOn === null ? 'בודק…' : pushOn ? 'פעיל – תקבל/י התראות גם כשהאפליקציה סגורה' : Notification.permission === 'denied' ? 'ההרשאה נחסמה בהגדרות הדפדפן' : 'כבוי'}
            </p>
          </div>
          <Button variant={pushOn ? 'secondary' : 'primary'} icon={pushOn ? BellOff : Bell} loading={pushBusy} disabled={!pushSupported() || pushOn === null} onClick={togglePush} className="px-4 text-sm">
            {pushOn ? 'כיבוי' : 'הפעלה'}
          </Button>
        </div>
        {pushOn && (
          <Button variant="ghost" icon={Send} className="w-full text-sm" onClick={async () => {
            const reg = await navigator.serviceWorker.ready
            await reg.showNotification('Just Us', { body: 'ככה ייראו ההתראות ❤️', icon: '/icons/icon-192.png', badge: '/icons/badge-72.png', dir: 'rtl', lang: 'he' })
            void kickPush()
          }}>התראת בדיקה</Button>
        )}
      </Card>

      <Card className="mt-3">
        <p className="mb-1 font-medium">אילו התראות Push לקבל</p>
        <p className="mb-2 text-xs text-muted">כל ההתראות נשמרות גם במרכז ההתראות באפליקציה</p>
        {NOTIFICATION_TYPES.map((t) => (
          <Toggle key={t.key} label={t.label} checked={types[t.key] !== false}
            onChange={(v) => void save({ notification_types: { ...types, [t.key]: v } })} />
        ))}
      </Card>

      <Card className="mt-3 space-y-3">
        <Toggle label="שעות שקטות" desc="התראות יישלחו בסוף השעות השקטות (חוץ מ״הגיע הזמן לדייט״)" checked={quietOn}
          onChange={(v) => void save(v ? { quiet_start: '23:00', quiet_end: '07:00' } : { quiet_start: null, quiet_end: null })} />
        {quietOn && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="מ־"><Input type="time" value={settings!.quiet_start!.slice(0, 5)} onChange={(e) => void save({ quiet_start: e.target.value })} /></Field>
            <Field label="עד"><Input type="time" value={settings!.quiet_end!.slice(0, 5)} onChange={(e) => void save({ quiet_end: e.target.value })} /></Field>
          </div>
        )}
      </Card>

      <Card className="mt-3">
        <p className="mb-2 flex items-center gap-2 font-medium"><Clock className="h-4 w-4 text-peach" /> תזכורות ברירת מחדל לדייט חדש</p>
        <div className="flex flex-wrap gap-2">
          {REMINDER_OPTIONS.map((r) => {
            const cur = settings?.default_reminders ?? []
            const on = cur.includes(r.min)
            return <Chip key={r.min} active={on} onClick={() => void save({ default_reminders: on ? cur.filter((x) => x !== r.min) : [...cur, r.min].sort((a, b) => b - a) })}>{r.label}</Chip>
          })}
        </div>
      </Card>

      <SectionTitle>אנחנו</SectionTitle>
      <Card className="space-y-4">
        <Field label="תאריך תחילת הזוגיות">
          <div className="flex gap-2">
            <Input type="date" value={since} onChange={(e) => setSince(e.target.value)} className="flex-1" />
            <Button variant="secondary" icon={Heart} onClick={() => run(async () => { await updateCoupleSettings({ together_since: since || null }); toast('נשמר ❤️') })}>שמירה</Button>
          </div>
        </Field>
        <div>
          <span className="label">תמונה זוגית</span>
          <ImagePicker bucket="couple" value={coupleSettings?.couple_photo_path ?? null} className="h-44"
            onChange={(p) => void updateCoupleSettings({ couple_photo_path: p }).catch((e) => toast(heError(e), 'error'))} />
        </div>
      </Card>

      <SectionTitle>אבטחה</SectionTitle>
      <Card className="space-y-3">
        <Field label="סיסמה חדשה"><Input type="password" autoComplete="new-password" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} /></Field>
        <Field label="אימות סיסמה"><Input type="password" autoComplete="new-password" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} /></Field>
        <Button variant="secondary" icon={KeyRound} loading={busy} onClick={changePassword} className="w-full">שינוי סיסמה</Button>
      </Card>

      <Button variant="danger" icon={LogOut} className="mt-6 w-full" onClick={() => void signOut()}>התנתקות</Button>
      <p className="mt-6 text-center text-xs text-muted">Just Us · נבנה באהבה, רק לשנינו</p>
    </div>
  )
}

import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { Eye, EyeOff, Heart, Lock } from 'lucide-react'
import clsx from 'clsx'
import { supabase, setRemember, USERS, supabaseConfigured, type UserKey } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { Logo } from '../components/Logo'
import { Button } from '../components/ui'

export default function Login() {
  const { session } = useAuth()
  const [who, setWho] = useState<UserKey | null>(null)
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [remember, setRem] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  if (session) return <Navigate to="/" replace />

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!who || !password || busy) return
    setBusy(true); setError('')
    setRemember(remember)
    const { error } = await supabase.auth.signInWithPassword({ email: USERS[who].email, password })
    setBusy(false)
    if (error) {
      setError(error.message.includes('Invalid login') ? 'הסיסמה שגויה, נסו שוב' : error.message.includes('fetch') ? 'אין חיבור לשרת' : 'ההתחברות נכשלה, נסו שוב')
      setPassword('')
    }
  }

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-6 py-10">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-sm">
        <div className="mb-10 text-center">
          <Logo size="lg" />
          <p className="mt-3 text-muted">המקום הפרטי שלנו לתכנן את הדייט הבא</p>
        </div>

        {!supabaseConfigured && (
          <p className="mb-4 rounded-2xl bg-red-400/10 p-3 text-center text-sm text-red-300">חסרים משתני הסביבה של Supabase (ראו README)</p>
        )}

        <form onSubmit={submit} className="space-y-5">
          <div className="grid grid-cols-2 gap-3">
            {(Object.keys(USERS) as UserKey[]).map((k) => (
              <button type="button" key={k} onClick={() => { setWho(k); setError('') }}
                className={clsx('card flex flex-col items-center gap-3 py-6 transition',
                  who === k ? 'border-rose bg-gradient-to-b from-rose/25 to-card ring-2 ring-rose/50' : 'opacity-80')}>
                <div className={clsx('grid h-16 w-16 place-items-center rounded-full text-2xl font-bold text-white',
                  k === 'yuval' ? 'bg-gradient-to-br from-rose-deep to-rose' : 'bg-gradient-to-br from-rose to-peach')}>
                  {USERS[k].name[0]}
                </div>
                <span className="text-lg font-semibold">{USERS[k].name}</span>
                {who === k && <Heart className="h-4 w-4 fill-rose text-rose" />}
              </button>
            ))}
          </div>

          <motion.div animate={{ opacity: who ? 1 : 0.4 }} className="space-y-4">
            <div className="relative">
              <Lock className="pointer-events-none absolute right-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
              <input type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)}
                disabled={!who} placeholder="סיסמה" autoComplete="current-password" className="input pr-12 pl-12" />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'הסתרת סיסמה' : 'הצגת סיסמה'}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-muted">{show ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button>
            </div>
            <label className="flex items-center gap-2 text-sm text-muted">
              <input type="checkbox" checked={remember} onChange={(e) => setRem(e.target.checked)} className="h-4 w-4 accent-rose" />
              להישאר מחובר/ת במכשיר הזה
            </label>
            {error && <motion.p initial={{ x: -6 }} animate={{ x: [6, -6, 4, 0] }} className="text-center text-sm text-red-300">{error}</motion.p>}
            <Button type="submit" className="w-full" loading={busy} disabled={!who || !password}>
              {who ? `כניסה בתור ${USERS[who].name}` : 'בחרו מי אתם'}
            </Button>
          </motion.div>
        </form>
      </motion.div>
    </div>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Plus, Shuffle, Trash2, Gamepad2, ChevronRight } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { useMe } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { useSubmitGuard } from '../hooks/useSubmitGuard'
import { GAMES } from '../lib/constants'
import { GAME_BANK } from '../lib/gameBank'
import type { CustomQuestion, GameKey } from '../lib/types'
import { Button, Field, PageHeader, Sheet, Textarea } from '../components/ui'

export default function Games() {
  const { coupleId, uid } = useMe()
  const toast = useToast()
  const { busy, run } = useSubmitGuard()
  const [game, setGame] = useState<GameKey | null>(null)
  const [custom, setCustom] = useState<CustomQuestion[]>([])
  const [card, setCard] = useState<{ text: string; n: number } | null>(null)
  const [used, setUsed] = useState<Set<string>>(new Set())
  const [addOpen, setAddOpen] = useState(false)
  const [newText, setNewText] = useState('')

  const load = () => supabase.from('custom_questions').select('*').order('created_at', { ascending: false }).then(({ data }) => setCustom((data ?? []) as CustomQuestion[]))
  useEffect(() => { void load() }, [])

  const pool = useMemo(() => (game ? [...GAME_BANK[game], ...custom.filter((c) => c.game === game).map((c) => c.text)] : []), [game, custom])

  const draw = () => {
    let left = pool.filter((q) => !used.has(q))
    if (!left.length) { setUsed(new Set()); left = pool }
    const a = new Uint32Array(1); crypto.getRandomValues(a)
    const text = left[a[0] % left.length]
    setUsed((u) => new Set(u).add(text))
    setCard((c) => ({ text, n: (c?.n ?? 0) + 1 }))
  }

  const add = () => run(async () => {
    if (!game || newText.trim().length < 2) return
    const { error } = await supabase.from('custom_questions').insert({ couple_id: coupleId, created_by: uid, game, text: newText.trim() })
    if (error) throw error
    setNewText(''); setAddOpen(false); toast('נוסף למשחק'); void load()
  })

  if (!game) return (
    <div className="mx-auto max-w-2xl px-4">
      <PageHeader back title="משחקים זוגיים" subtitle="לערב קליל ביחד" />
      <div className="grid grid-cols-2 gap-3">
        {GAMES.map((g, i) => (
          <motion.button key={g.key} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
            onClick={() => { setGame(g.key); setCard(null); setUsed(new Set()) }}
            className="card flex min-h-[8rem] flex-col justify-between bg-gradient-to-br from-card to-rose/20 p-4 text-right">
            <Gamepad2 className="h-6 w-6 text-peach" />
            <div><p className="font-semibold">{g.label}</p><p className="text-xs text-muted">{g.desc}</p></div>
          </motion.button>
        ))}
      </div>
    </div>
  )

  const meta = GAMES.find((g) => g.key === game)!
  const mine = custom.filter((c) => c.game === game)
  return (
    <div className="mx-auto max-w-lg px-4">
      <PageHeader title={meta.label} subtitle={`${pool.length} שאלות ומשימות`}
        action={<button onClick={() => setGame(null)} aria-label="חזרה" className="grid h-11 w-11 place-items-center rounded-2xl border border-line/10 bg-card/70"><ChevronRight className="h-5 w-5" /></button>} />
      <div className="relative h-80">
        <AnimatePresence mode="wait">
          <motion.div key={card?.n ?? 0} initial={{ rotateY: 90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} exit={{ rotateY: -90, opacity: 0 }} transition={{ duration: 0.35 }}
            className="absolute inset-0 grid place-items-center rounded-4xl bg-gradient-to-br from-rose via-rose-deep to-peach/70 p-8 text-center shadow-glow">
            <p className="text-2xl font-bold leading-snug text-white">{card ? card.text : 'לחצו על ״קלף חדש״ כדי להתחיל'}</p>
          </motion.div>
        </AnimatePresence>
      </div>
      <div className="mt-6 grid gap-2">
        <Button icon={Shuffle} onClick={draw}>קלף חדש</Button>
        <Button variant="secondary" icon={Plus} onClick={() => setAddOpen(true)}>הוספת שאלה משלנו</Button>
      </div>
      {mine.length > 0 && (
        <div className="mt-6">
          <p className="mb-2 text-sm font-semibold text-muted">השאלות שלנו</p>
          <div className="space-y-2">
            {mine.map((q) => (
              <div key={q.id} className="card flex items-center gap-2 p-3 text-sm">
                <span className="flex-1">{q.text}</span>
                <button aria-label="מחיקה" onClick={() => run(async () => { const { error } = await supabase.from('custom_questions').delete().eq('id', q.id); if (error) throw error; void load() })} className="p-1 text-muted"><Trash2 className="h-4 w-4" /></button>
              </div>
            ))}
          </div>
        </div>
      )}
      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title={`הוספה ל${meta.label}`}>
        <div className="space-y-4">
          <Field label="השאלה או המשימה"><Textarea maxLength={300} value={newText} onChange={(e) => setNewText(e.target.value)} /></Field>
          <Button className="w-full" loading={busy} onClick={add}>הוספה</Button>
        </div>
      </Sheet>
    </div>
  )
}

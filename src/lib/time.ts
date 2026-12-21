export const TZ = 'Asia/Jerusalem'

const partsFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

function parts(d: Date) {
  const o: Record<string, number> = {}
  for (const p of partsFmt.formatToParts(d)) if (p.type !== 'literal') o[p.type] = Number(p.value)
  return o as { year: number; month: number; day: number; hour: number; minute: number; second: number }
}

/** Offset (ms) of Asia/Jerusalem from UTC at a given instant – handles DST. */
function tzOffset(t: number) {
  const p = parts(new Date(t))
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000
}

/** "2026-12-24" + "20:30" (Israel wall time) → UTC ISO string */
export function jerusalemToUtc(date: string, time: string): string {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = time.split(':').map(Number)
  const guess = Date.UTC(y, m - 1, d, hh, mm)
  let ts = guess - tzOffset(guess)
  ts = guess - tzOffset(ts)
  return new Date(ts).toISOString()
}

/** UTC ISO → { date: 'YYYY-MM-DD', time: 'HH:mm' } in Israel */
export function utcToJerusalem(iso: string) {
  const p = parts(new Date(iso))
  const pad = (n: number) => String(n).padStart(2, '0')
  return { date: `${p.year}-${pad(p.month)}-${pad(p.day)}`, time: `${pad(p.hour)}:${pad(p.minute)}` }
}

export const todayInIsrael = () => utcToJerusalem(new Date().toISOString()).date
export const hourInIsrael = () => parts(new Date()).hour

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('he-IL', { timeZone: TZ, ...o })
const fDate = fmt({ weekday: 'long', day: 'numeric', month: 'long' })
const fShort = fmt({ day: 'numeric', month: 'numeric' })
const fTime = fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const fMonth = fmt({ month: 'long', year: 'numeric' })
const fFull = fmt({ day: 'numeric', month: 'long', year: 'numeric' })

export const formatDate = (iso: string) => fDate.format(new Date(iso))
export const formatShort = (iso: string) => fShort.format(new Date(iso))
export const formatTime = (iso: string) => fTime.format(new Date(iso))
export const formatFull = (iso: string) => fFull.format(new Date(iso))
export const formatMonth = (d: Date) => fMonth.format(d)
export const formatDateTime = (iso: string) => `${formatDate(iso)} · ${formatTime(iso)}`

export function greeting() {
  const h = hourInIsrael()
  if (h >= 5 && h < 12) return 'בוקר טוב'
  if (h >= 12 && h < 17) return 'צהריים טובים'
  if (h >= 17 && h < 21) return 'ערב טוב'
  return 'לילה טוב'
}

export function relativeTime(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  if (diff < 60) return 'עכשיו'
  if (diff < 3600) return `לפני ${Math.floor(diff / 60)} דק׳`
  if (diff < 86400) return `לפני ${Math.floor(diff / 3600)} שע׳`
  if (diff < 86400 * 7) return `לפני ${Math.floor(diff / 86400)} ימים`
  return formatShort(iso)
}

export function countdownParts(target: string, now = Date.now()) {
  let s = Math.max(0, Math.floor((new Date(target).getTime() - now) / 1000))
  const days = Math.floor(s / 86400); s -= days * 86400
  const hours = Math.floor(s / 3600); s -= hours * 3600
  const minutes = Math.floor(s / 60)
  const seconds = s - minutes * 60
  return { days, hours, minutes, seconds, done: new Date(target).getTime() <= now }
}

/** Days between two YYYY-MM-DD dates */
export function daysBetween(a: string, b: string) {
  const [y1, m1, d1] = a.split('-').map(Number)
  const [y2, m2, d2] = b.split('-').map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000)
}

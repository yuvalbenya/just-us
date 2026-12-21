/**
 * Secure one-time admin script: creates Yuval & Shani in Supabase Auth, their profiles and the couple space.
 * Passwords are typed interactively (hidden) or read from env – they are never stored in code, Git or the DB as plain text
 * (Supabase Auth stores only a bcrypt hash).
 *
 * Usage (from your computer, NOT from the browser):
 *   SUPABASE_URL=https://xxx.supabase.co SUPABASE_SERVICE_ROLE_KEY=... npm run create-users
 */
import { createClient } from '@supabase/supabase-js'
import readline from 'node:readline'

const url = process.env.SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
if (!url || !key) { console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your shell first.'); process.exit(1) }
const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

const USERS = [
  { username: 'yuval', display_name: 'יובל', gender: 'm', email: process.env.YUVAL_EMAIL || 'yuval@justus.local', envPw: 'YUVAL_PASSWORD' },
  { username: 'shani', display_name: 'שני', gender: 'f', email: process.env.SHANI_EMAIL || 'shani@justus.local', envPw: 'SHANI_PASSWORD' },
]

function askHidden(q) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true })
    rl._writeToOutput = (s) => { if (s.includes(q)) rl.output.write(s) }
    rl.question(q, (a) => { rl.close(); process.stdout.write('\n'); resolve(a) })
  })
}

async function findUserByEmail(email) {
  for (let page = 1; page < 10; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
    if (error) throw error
    const u = data.users.find((x) => x.email?.toLowerCase() === email.toLowerCase())
    if (u) return u
    if (data.users.length < 200) return null
  }
  return null
}

const ids = []
for (const u of USERS) {
  let user = await findUserByEmail(u.email)
  if (user) {
    console.log(`✓ ${u.display_name} already exists (${u.email})`)
  } else {
    const password = process.env[u.envPw] || (await askHidden(`Initial password for ${u.username}: `))
    if (!password || password.length < 6) { console.error('Password must be at least 6 characters'); process.exit(1) }
    const { data, error } = await admin.auth.admin.createUser({ email: u.email, password, email_confirm: true, user_metadata: { username: u.username } })
    if (error) { console.error(`✗ Could not create ${u.username}:`, error.message); process.exit(1) }
    user = data.user
    console.log(`✓ Created ${u.display_name} (${u.email})`)
  }
  const { error: pErr } = await admin.from('profiles').upsert({ id: user.id, username: u.username, display_name: u.display_name, gender: u.gender })
  if (pErr) { console.error('profile error', pErr.message); process.exit(1) }
  ids.push(user.id)
}

// couple space
const { data: existing } = await admin.from('couple_members').select('couple_id, user_id').in('user_id', ids)
let coupleId = existing?.[0]?.couple_id
if (!coupleId) {
  const { data, error } = await admin.from('couples').insert({ name: 'Just Us' }).select().single()
  if (error) { console.error(error.message); process.exit(1) }
  coupleId = data.id
}
for (const id of ids) {
  if (!existing?.some((m) => m.user_id === id)) {
    const { error } = await admin.from('couple_members').insert({ couple_id: coupleId, user_id: id })
    if (error) { console.error(error.message); process.exit(1) }
  }
}
console.log(`✓ Couple space ready (${coupleId}). You can log in now ❤️`)

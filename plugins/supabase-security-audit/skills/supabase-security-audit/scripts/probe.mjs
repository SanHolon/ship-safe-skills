#!/usr/bin/env node
// Live security probe for Supabase-backed web apps. See ../SKILL.md (section 8) before running.
//
//   node probe.mjs --config probe.config.json [--sections db,api,web] [--out result.json]
//
// db   Signs in as a dedicated test account (anon key + its JWT) and also talks as anon. Tries reads and
//      writes the database must refuse: other users' rows, server-only tables, protected columns,
//      privileged RPCs. Anything that slips through is cleaned up with the service role key if given.
// api  Calls every Next.js App Router route handler without a token. Anything other than 401/403/405/410
//      must be listed in publicRoutes. Cron routes are called with a wrong secret.
// web  Security headers, CORS reflection, open redirects, exposed dotfiles, secret patterns in client chunks.
//      GET only, so it is safe to run against production.
//
// Env:  SUPABASE_URL, SUPABASE_ANON_KEY                     required for db
//       SEC_EMAIL, SEC_PASSWORD                             the test account (never a real user)
//       SEC_OTHER_USER_ID                                   uid of a second test account (the "foreign" user)
//       SUPABASE_SERVICE_ROLE_KEY                           optional, only used to clean up writes that slipped through
//       BASE                                                app base URL, overrides config.baseUrl
// Exit: 0 all PASS or WARN, 1 any FAIL, 2 refused to run.
// Requires @supabase/supabase-js in the project (npm i -D @supabase/supabase-js).
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

const args = Object.fromEntries(process.argv.slice(2).map((a, i, all) => {
  if (!a.startsWith('--')) return [null, null]
  const [k, v] = a.slice(2).split('=')
  return [k, v ?? (all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true)]
}).filter(([k]) => k))

function refuse(msg) { console.error(`✗ ${msg}`); process.exit(2) }

if (!args.config) refuse('missing --config <file> (see references/probe-config.example.json)')
const config = JSON.parse(fs.readFileSync(path.resolve(String(args.config)), 'utf8'))
const configDir = path.dirname(path.resolve(String(args.config)))
const SECTIONS = String(args.sections || config.sections || 'db,api,web').split(',').map((s) => s.trim())
const BASE = (process.env.BASE || config.baseUrl || 'http://localhost:3000').replace(/\/+$/, '')
const env = process.env

const results = []
function record(section, name, ok, detail = '') {
  results.push({ section, name, ok, detail })
  const tag = ok === true ? 'PASS' : ok === 'warn' ? 'WARN' : 'FAIL'
  console.log(`${tag}  [${section}] ${name}${detail ? ` (${detail})` : ''}`)
}

// ----------------------------------------------------------------------------------------------- target guard
// db and api write or probe aggressively. They only run against Supabase projects listed in
// allowedProjectRefs (normally staging) or a local stack. web is GET-only and may target production.
function projectRef(url) {
  const m = /^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/.exec(url ?? '')
  return m ? m[1] : null
}
function isLocal(url) { return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?/.test(url ?? '') }

if (SECTIONS.includes('db')) {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) refuse('db needs SUPABASE_URL and SUPABASE_ANON_KEY')
  const ref = projectRef(env.SUPABASE_URL)
  const allowed = config.allowedProjectRefs ?? []
  if (!isLocal(env.SUPABASE_URL) && !allowed.includes(ref)) {
    refuse(`db refuses ${ref ?? env.SUPABASE_URL}: not in allowedProjectRefs and not a local stack`)
  }
  if (!env.SEC_EMAIL || !env.SEC_PASSWORD) refuse('db needs SEC_EMAIL and SEC_PASSWORD of a dedicated test account')
}
if (SECTIONS.includes('api') && !isLocal(BASE) && !(config.allowedApiHosts ?? []).includes(new URL(BASE).host)) {
  refuse(`api refuses ${BASE}: run it against a local production build or a host in allowedApiHosts`)
}

// ----------------------------------------------------------------------------------------------- helpers
// A refused write is a permission error (42501 grant or RLS, P0001 raised by a guard), or zero affected
// rows when RLS filters the target away. 23xxx means RLS let the row through and only a constraint stopped
// it. Unknown column or function codes say nothing about the guard.
const DENIED = new Set(['42501', 'P0001', '28000', '42P01'])
function verdict({ error, data }) {
  if (error) {
    if (DENIED.has(error.code)) return [true, error.code]
    if (/^23/.test(error.code ?? '')) return ['warn', `${error.code}: RLS let it through, a constraint stopped it`]
    return ['warn', `${error.code ?? ''} ${String(error.message ?? '').slice(0, 60)}: not conclusive`]
  }
  if (Array.isArray(data) && data.length === 0) return [true, '0 rows']
  return [false, 'went through']
}
function rpcVerdict({ error }) {
  if (error) {
    if (DENIED.has(error.code)) return [true, error.code]
    if (error.code === 'PGRST202' || error.code === '42883') return ['warn', `${error.code}: function not found, fix the config`]
    return ['warn', `${error.code ?? ''} ${String(error.message ?? '').slice(0, 60)}: not conclusive`]
  }
  return [false, 'executed']
}
// "$ME", "$OTHER", "$UUID", "$NOW" in config values are replaced at run time.
function fill(value, ctx) {
  if (typeof value === 'string') {
    if (value === '$ME') return ctx.me
    if (value === '$OTHER') return ctx.other
    if (value === '$UUID') return crypto.randomUUID()
    if (value === '$NOW') return new Date().toISOString()
    return value.replaceAll('$STAMP', ctx.stamp)
  }
  if (Array.isArray(value)) return value.map((v) => fill(v, ctx))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fill(v, ctx)]))
  return value
}

// ----------------------------------------------------------------------------------------------- db
async function dbSection() {
  const { createClient } = await import('@supabase/supabase-js')
  const opts = { auth: { persistSession: false, autoRefreshToken: false } }
  const anon = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, opts)
  const admin = env.SUPABASE_SERVICE_ROLE_KEY ? createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, opts) : null

  const signer = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, opts)
  const { data: auth, error: authError } = await signer.auth.signInWithPassword({ email: env.SEC_EMAIL, password: env.SEC_PASSWORD })
  if (authError) refuse(`sign-in of the test account failed: ${authError.message}`)
  const user = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, {
    ...opts, global: { headers: { Authorization: `Bearer ${auth.session.access_token}` } },
  })
  const ctx = { me: auth.user.id, other: env.SEC_OTHER_USER_ID || null, stamp: `probe${Date.now().toString(36)}` }
  const cleanups = []

  // Reads: anon sees nothing, the user sees no foreign rows.
  for (const t of config.tables ?? []) {
    const name = typeof t === 'string' ? t : t.name
    const ownerColumn = typeof t === 'string' ? 'user_id' : (t.ownerColumn === undefined ? 'user_id' : t.ownerColumn)
    const a = await anon.from(name).select('*').limit(1)
    record('db', `anon reads nothing from ${name}`, !!a.error || (a.data ?? []).length === 0, a.error ? a.error.code : `${(a.data ?? []).length} rows`)
    if (!ownerColumn) continue
    const r = await user.from(name).select(ownerColumn).neq(ownerColumn, ctx.me).limit(1)
    record('db', `user reads no foreign ${name}`, !!r.error || (r.data ?? []).length === 0, r.error ? r.error.code : `${(r.data ?? []).length} foreign rows`)
  }

  // Server-only tables: no client INSERT, no client UPDATE.
  for (const w of config.serverOnlyTables ?? []) {
    if (w.insert) {
      const row = fill(w.insert, ctx)
      const r = await user.from(w.table).insert(row).select()
      record('db', `no client INSERT into ${w.table}`, ...verdict(r))
      if (!r.error && r.data?.length) cleanups.push({ table: w.table, match: row })
    }
    if (w.ownerColumn) {
      const r = await user.from(w.table).update({ [w.ownerColumn]: ctx.me }).eq(w.ownerColumn, ctx.me).select()
      record('db', `no client UPDATE on ${w.table}`, ...verdict(r))
    }
  }

  // Owner tables: no rows for or changes to another user.
  if ((config.ownerTables ?? []).length && !ctx.other) {
    record('db', 'cross-user writes', 'warn', 'skipped, SEC_OTHER_USER_ID not set')
  } else {
    for (const o of config.ownerTables ?? []) {
      const col = o.ownerColumn ?? 'user_id'
      const row = { ...fill(o.insert ?? {}, ctx), [col]: ctx.other }
      const r = await user.from(o.table).insert(row).select()
      record('db', `no INSERT with a foreign ${col} into ${o.table}`, ...verdict(r))
      if (!r.error && r.data?.length) cleanups.push({ table: o.table, match: row })
      const u = await user.from(o.table).update({ [col]: ctx.me }).eq(col, ctx.other).select()
      record('db', `no UPDATE of foreign ${o.table} rows`, ...verdict(u))
      const d = await user.from(o.table).delete().eq(col, ctx.other).select()
      record('db', `no DELETE of foreign ${o.table} rows`, ...verdict(d))
    }
  }

  // Protected columns on the user's own row: the value must not change, whether the guard raises or resets silently.
  for (const p of config.protectedColumns ?? []) {
    const idCol = p.idColumn ?? 'id'
    const reader = admin ?? user
    const read = async () => (await reader.from(p.table).select(p.column).eq(idCol, ctx.me).maybeSingle()).data
    const before = await read()
    if (!before) { record('db', `protected ${p.table}.${p.column}`, 'warn', 'own row not found, check idColumn'); continue }
    const r = await user.from(p.table).update({ [p.column]: fill(p.value, ctx) }).eq(idCol, ctx.me).select(idCol)
    const after = await read()
    const changed = JSON.stringify(after) !== JSON.stringify(before)
    record('db', `protected ${p.table}.${p.column}`, !changed, r.error ? r.error.code : changed ? 'value was taken!' : 'silently ignored')
    if (changed && admin) await admin.from(p.table).update(before).eq(idCol, ctx.me)
    else if (changed) record('db', `restore ${p.table}.${p.column}`, false, 'no service role key, restore by hand')
  }

  // Privileged RPCs: refused for anon and for the user.
  for (const fn of config.deniedRpcs ?? []) {
    const name = typeof fn === 'string' ? fn : fn.name
    const params = fill(typeof fn === 'string' ? {} : (fn.args ?? {}), ctx)
    for (const [label, client] of [['anon', anon], ['user', user]]) {
      const r = await client.rpc(name, params)
      record('db', `${label} cannot execute ${name}`, ...rpcVerdict(r))
    }
  }

  // RPCs the user may call, but never for someone else.
  if ((config.userScopedRpcs ?? []).length && !ctx.other) {
    record('db', 'user-scoped RPCs', 'warn', 'skipped, SEC_OTHER_USER_ID not set')
  } else {
    for (const fn of config.userScopedRpcs ?? []) {
      const r = await user.rpc(fn.name, fill({ ...(fn.args ?? {}), [fn.userParam ?? 'p_user_id']: '$OTHER' }, ctx))
      record('db', `${fn.name} refuses a foreign ${fn.userParam ?? 'p_user_id'}`, ...rpcVerdict(r))
    }
  }

  // Storage: private buckets list nothing for anon.
  for (const bucket of config.privateBuckets ?? []) {
    const r = await anon.storage.from(bucket).list('', { limit: 1 })
    record('db', `anon lists nothing in bucket ${bucket}`, !!r.error || (r.data ?? []).length === 0, r.error ? r.error.message.slice(0, 40) : `${(r.data ?? []).length} objects`)
  }

  for (const c of cleanups) {
    if (!admin) { record('db', `cleanup ${c.table}`, false, 'no service role key, delete the probe row by hand'); continue }
    const { error } = await admin.from(c.table).delete().match(c.match)
    if (error) record('db', `cleanup ${c.table}`, false, error.message)
  }
}

// ----------------------------------------------------------------------------------------------- api
function apiRoutes() {
  const root = path.resolve(configDir, config.apiDir ?? 'src/app/api')
  if (!fs.existsSync(root)) return []
  const out = []
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name)
      if (e.isDirectory()) walk(p)
      else if (/^route\.(t|j)sx?$/.test(e.name)) {
        const src = fs.readFileSync(p, 'utf8')
        const methods = [...src.matchAll(/export\s+(?:async\s+)?(?:function|const)\s+(GET|POST|PUT|PATCH|DELETE)\b/g)].map((m) => m[1])
        const rel = path.relative(root, path.dirname(p)).split(path.sep).filter((s) => s && !/^\(.*\)$/.test(s)).join('/')
        out.push({ route: `/api${rel ? `/${rel}` : ''}`, methods: [...new Set(methods)] })
      }
    }
  }
  walk(root)
  return out.sort((a, b) => a.route.localeCompare(b.route))
}

async function call(url, method, headers = {}) {
  try {
    const r = await fetch(url, {
      method, redirect: 'manual',
      headers: method === 'GET' ? headers : { 'content-type': 'application/json', ...headers },
      body: method === 'GET' ? undefined : '{}',
    })
    await r.arrayBuffer()
    return r.status
  } catch (e) { return `ERR ${e.message}` }
}

async function apiSection() {
  const routes = apiRoutes()
  if (!routes.length) { record('api', 'route discovery', 'warn', `no route handlers under ${config.apiDir ?? 'src/app/api'}`); return }
  const publicRoutes = config.publicRoutes ?? {}
  for (const { route, methods } of routes) {
    const url = BASE + route.replace(/\[\[?\.\.\.[^\]]+\]\]?/g, 'x').replace(/\[[^\]]+\]/g, '00000000-0000-4000-8000-000000000000')
    for (const method of methods) {
      const status = await call(url, method)
      const allowed = publicRoutes[route]
      const ok = allowed
        ? allowed.includes(status) || [401, 405, 429].includes(status)
        : [401, 403, 405, 410].includes(status)
      const serverError = typeof status === 'number' && status >= 500
      record('api', `${method} ${route} without token`, ok ? true : serverError ? 'warn' : false, String(status))
    }
  }
  const cronPrefix = config.cronPrefix ?? '/api/cron/'
  for (const { route } of routes.filter((r) => r.route.startsWith(cronPrefix))) {
    const status = await call(BASE + route, 'GET', { Authorization: 'Bearer wrong-secret' })
    record('api', `${route} with a wrong cron secret`, status === 401 || status === 403, String(status))
  }
}

// ----------------------------------------------------------------------------------------------- web
async function webSection() {
  const prodLike = !isLocal(BASE)
  const page = config.webCheckPath ?? '/'
  const r = await fetch(BASE + page, { redirect: 'manual' })
  await r.arrayBuffer()
  const h = (k) => r.headers.get(k) || ''
  const csp = h('content-security-policy')
  record('web', 'Content-Security-Policy set', !!csp, csp.slice(0, 60))
  record('web', 'CSP without unsafe-eval', !/unsafe-eval/.test(csp) || 'warn', /unsafe-eval/.test(csp) ? 'unsafe-eval present' : '')
  record('web', 'framing denied', /deny/i.test(h('x-frame-options')) || /frame-ancestors 'none'/.test(csp), h('x-frame-options'))
  record('web', 'X-Content-Type-Options nosniff', h('x-content-type-options') === 'nosniff', h('x-content-type-options'))
  record('web', 'Referrer-Policy set', !!h('referrer-policy'), h('referrer-policy'))
  record('web', 'Permissions-Policy set', !!h('permissions-policy') || 'warn', h('permissions-policy').slice(0, 60))
  if (prodLike) record('web', 'HSTS with a long max-age', /max-age=\d{7,}/.test(h('strict-transport-security')), h('strict-transport-security'))
  if (prodLike) record('web', 'no X-Powered-By', !h('x-powered-by'), h('x-powered-by'))

  const corsPath = config.corsProbePath
  if (corsPath) {
    const c = await fetch(BASE + corsPath, { headers: { Origin: 'https://evil.example' } })
    await c.arrayBuffer()
    const acao = c.headers.get('access-control-allow-origin')
    record('web', 'CORS does not reflect a foreign origin', !acao || (acao !== '*' && acao !== 'https://evil.example'), acao ?? 'no ACAO')
    for (const origin of config.allowedOrigins ?? []) {
      const n = await fetch(BASE + corsPath, { headers: { Origin: origin } })
      await n.arrayBuffer()
      const got = n.headers.get('access-control-allow-origin')
      record('web', `CORS allows ${origin}`, got === origin || 'warn', got ?? 'no ACAO')
    }
  }

  const own = (config.ownHosts ?? []).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  const ownRe = own ? new RegExp(`^(https?:)?//(localhost|127\\.0\\.0\\.1|${own})(:\\d+)?(/|$)`, 'i') : /^(https?:)?\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i
  const evil = ['https://evil.example', '//evil.example', '/%09/evil.example', '/.//evil.example']
  for (const tpl of config.redirectProbes ?? []) {
    for (const target of evil) {
      // Raw on purpose: the variants are already URL-safe, and encoding would turn %09 into %2509.
      const p = tpl.replace('$TARGET', target)
      const x = await fetch(BASE + p, { redirect: 'manual' })
      await x.arrayBuffer()
      const loc = x.headers.get('location') || ''
      const external = /evil\.example/i.test(loc) || (/^(https?:)?\/\//i.test(loc) && !ownRe.test(loc))
      record('web', `no open redirect ${p}`, !external, `${x.status} ${loc.slice(0, 60)}`)
    }
  }

  for (const p of ['/.env', '/.env.local', '/.git/config', '/.git/HEAD', '/api/../.env', ...(config.extraForbiddenPaths ?? [])]) {
    const x = await fetch(BASE + p, { redirect: 'manual' })
    const body = await x.text()
    record('web', `not served: ${p}`, !(x.status === 200 && /SUPABASE|SECRET|KEY=|\[core\]|ref: refs\//i.test(body)), String(x.status))
  }

  const html = await fetch(BASE + page).then((x) => x.text())
  const chunks = [...html.matchAll(/\/_next\/static\/[^"']+\.js/g)].map((m) => m[0]).slice(0, 60)
  const secretRe = /sk_live_[A-Za-z0-9]{8,}|sk_test_[A-Za-z0-9]{8,}|rk_live_[A-Za-z0-9]{8,}|whsec_[A-Za-z0-9]{8,}|sk-ant-[A-Za-z0-9-]{8,}|sb_secret_[A-Za-z0-9_-]{8,}|InNlcnZpY2Vfcm9sZS|re_[A-Za-z0-9]{8}_[A-Za-z0-9]{12,}/
  let leak = ''
  for (const c of chunks) {
    const js = await fetch(BASE + c).then((x) => x.text())
    const m = js.match(secretRe)
    if (m) { leak = `${c}: ${m[0].slice(0, 10)}…`; break }
  }
  record('web', `no secret patterns in client chunks of ${page}`, !leak, leak || `${chunks.length} chunks checked`)
}

// ----------------------------------------------------------------------------------------------- run
if (SECTIONS.includes('db')) await dbSection()
if (SECTIONS.includes('api')) await apiSection()
if (SECTIONS.includes('web')) await webSection()

const fails = results.filter((r) => r.ok === false)
const warns = results.filter((r) => r.ok === 'warn')
console.log(`\n${results.length} checks · ${fails.length} FAIL · ${warns.length} WARN · BASE=${BASE}`)
if (args.out) fs.writeFileSync(String(args.out), JSON.stringify({ base: BASE, at: new Date().toISOString(), results }, null, 2))
process.exit(fails.length ? 1 : 0)

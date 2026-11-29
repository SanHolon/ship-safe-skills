#!/usr/bin/env node
// Release test runner. Place at scripts/release-test.mjs inside the web app and add
//   "release-test": "node scripts/release-test.mjs"
// to package.json. Needs Node 22.18+ (built-in TypeScript type stripping for the .ts imports) or run it with tsx.
//
//   A  type-check, lint, unit tests (the manifest guard runs here)
//   build into .next-test, own server on --port (default 3100)
//   B  public pages   C  every signed-in page   D  every feature on its own, fresh server each   X  journeys
//   residue check, report section prepended to RESULTS_FILE
//
//   npm run release-test
//   npm run release-test -- --only=todos,notes      these features only (journeys only with --cross)
//   flags: --no-static --no-build --no-report --cross --port=3100
//
// Playwright projects expected in playwright.config.ts: "public", "routes", "features", "cross".
// Staging only: every key comes from e2e/target.ts, which refuses production. One run at a time.
import { spawn, spawnSync, execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const WEB = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ROOT = process.env.REPO_ROOT ? path.resolve(process.env.REPO_ROOT) : WEB
const OUT = path.join(WEB, 'release-test-results') // not test-results/: Playwright empties that at every start
const RESULTS_FILE = path.join(ROOT, process.env.RESULTS_FILE ?? 'release-test-results.md')
const { FEATURES, JOURNEYS } = await import(path.join(WEB, 'e2e/features.ts'))
const { e2eEnv, supabaseRef, STAGING_REF } = await import(path.join(WEB, 'e2e/target.ts'))
const { STAMP_PATTERN_SQL } = await import(path.join(WEB, 'e2e/stamp.ts'))

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const [k, v] = a.replace(/^--/, '').split('=')
  return [k, v ?? true]
}))
const PORT = Number(args.port || 3100)
const BASE = `http://localhost:${PORT}`
const only = typeof args.only === 'string' ? args.only.split(',') : null
const unknown = (only ?? []).filter((id) => !FEATURES.some((f) => f.id === id))
if (unknown.length) fail(`unknown feature: ${unknown.join(', ')}`)
const features = only ? FEATURES.filter((f) => only.includes(f.id)) : FEATURES
const runCross = !only || !!args.cross

let TARGET
try { TARGET = e2eEnv({ webDir: WEB, baseUrl: BASE, allowProd: false }) } catch (e) { fail(e.message) }
if (supabaseRef(TARGET.NEXT_PUBLIC_SUPABASE_URL) !== STAGING_REF) fail('target is not staging')

fs.mkdirSync(OUT, { recursive: true })
const started = new Date()
const results = { static: [], stages: [], features: [], journeys: [], residue: [] }
const slug = (s) => s.replace(/\W+/g, '-')

function fail(msg) { console.error(`\n✗ ${msg}`); process.exit(2) }
function log(msg) { console.log(`\n━━ ${msg}`) }
function sh(cmd, cwd, env = {}) {
  const t = Date.now()
  const r = spawnSync(cmd, { cwd, shell: true, encoding: 'utf8', env: { ...process.env, ...env }, maxBuffer: 64 * 1024 * 1024 })
  return { ok: r.status === 0, out: `${r.stdout ?? ''}${r.stderr ?? ''}`, secs: Math.round((Date.now() - t) / 1000) }
}

// ── A: static ──────────────────────────────────────────────────────────────
function staticChecks() {
  log('A  type-check, lint, unit tests')
  for (const [name, cmd] of [['Type-check', 'npm run type-check'], ['Lint', 'npm run lint'], ['Unit tests', 'npm test']]) {
    const r = sh(cmd, ROOT)
    console.log(`   ${r.ok ? '✓' : '✗'} ${name} · ${r.secs}s`)
    if (!r.ok) fs.writeFileSync(path.join(OUT, `${slug(name)}.log`), r.out)
    results.static.push({ name, ok: r.ok })
  }
}

// ── server: only our own process saying Ready counts ───────────────────────
let server = null
let serverExit = null
async function startServer() {
  await stopServer()
  try { await fetch(`${BASE}/`); fail(`port ${PORT} is taken by another server, pass --port=`) } catch { /* free */ }
  serverExit = null
  let ready = false
  const own = spawn('npx', ['next', 'start', '-p', String(PORT)], {
    cwd: WEB, env: { ...process.env, ...TARGET, NEXT_DIST_DIR: '.next-test' }, stdio: ['ignore', 'pipe', 'pipe'], detached: true,
  })
  server = own
  own.stdout.on('data', (d) => { if (/\bReady\b/.test(String(d))) ready = true })
  own.stderr.on('data', (d) => fs.appendFileSync(path.join(OUT, 'server.log'), d))
  own.on('exit', (code) => { if (server === own) serverExit = code ?? -1 })
  for (let i = 0; i < 120; i++) {
    if (serverExit !== null) fail(`server exited (${serverExit}) before it was ready, see release-test-results/server.log`)
    if (ready) { try { if ((await fetch(`${BASE}/`)).status < 500) return } catch { /* not up yet */ } }
    await new Promise((r) => setTimeout(r, 500))
  }
  fail('server did not come up, see release-test-results/server.log')
}
async function stopServer() {
  if (!server) return
  try { process.kill(-server.pid, 'SIGTERM') } catch { /* gone */ }
  server = null
  for (let i = 0; i < 40; i++) {
    try { await fetch(`${BASE}/`) } catch { return }
    await new Promise((r) => setTimeout(r, 250))
  }
}
process.on('exit', () => { if (server) try { process.kill(-server.pid, 'SIGTERM') } catch { /* gone */ } })
process.on('SIGINT', () => process.exit(130))

// ── Playwright ─────────────────────────────────────────────────────────────
function collect(json) {
  const tests = []
  const walk = (s, file) => {
    for (const sp of s.specs ?? []) for (const t of sp.tests) {
      const last = t.results.at(-1)
      tests.push({
        title: sp.title, project: t.projectName, status: last?.status ?? 'skipped',
        error: (last?.error?.message ?? '').replace(/\x1b\[[0-9;]*m/g, '').split('\n').find((l) => l.trim()) ?? '',
      })
    }
    for (const c of s.suites ?? []) walk(c, s.file ?? file)
  }
  for (const s of json.suites ?? []) walk(s, s.file)
  return tests
}

async function playwright(label, selector) {
  await startServer() // fresh server per stage and per feature: fresh in-memory limiters, no shared state
  const jsonFile = path.join(OUT, `${slug(label)}.json`)
  const r = sh(`npx playwright test ${selector} --workers=1 --reporter=list,json`, WEB, {
    ...TARGET, E2E_BASE_URL: BASE, PLAYWRIGHT_JSON_OUTPUT_NAME: jsonFile,
  })
  fs.writeFileSync(path.join(OUT, `${slug(label)}.log`), r.out)
  if (serverExit !== null) fail(`server exited (${serverExit}) during ${label}: its results do not count`)
  let tests = []
  try { tests = collect(JSON.parse(fs.readFileSync(jsonFile, 'utf8'))) } catch { /* crashed before writing json */ }
  const passed = tests.filter((t) => t.status === 'passed').length
  const failed = tests.filter((t) => ['failed', 'timedOut', 'interrupted'].includes(t.status))
  const ok = r.ok && failed.length === 0 && passed > 0 // nothing passed proves nothing
  console.log(`   ${ok ? '✓' : '✗'} ${label}: ${passed}/${tests.length} · ${r.secs}s`)
  for (const t of failed) console.log(`      ✗ ${t.title}: ${t.error.slice(0, 200)}`)
  return { label, ok, passed, total: tests.length, failed }
}

// ── residue ────────────────────────────────────────────────────────────────
async function residueCheck() {
  log('Residue check')
  const { createClient } = await import('@supabase/supabase-js')
  const admin = createClient(TARGET.NEXT_PUBLIC_SUPABASE_URL, TARGET.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } })
  const seen = new Set()
  for (const f of features) for (const { table, column } of f.residue ?? []) {
    const key = `${table}.${column}`
    if (seen.has(key)) continue
    seen.add(key)
    const { count, error } = await admin.from(table).select('*', { count: 'exact', head: true }).filter(column, 'match', STAMP_PATTERN_SQL)
    const n = error ? null : count
    console.log(`   ${n === 0 ? '✓' : '✗'} ${key}: ${error ? error.message : n}`)
    results.residue.push({ key, count: n })
  }
}

// ── report ─────────────────────────────────────────────────────────────────
function report() {
  const git = (c) => { try { return execSync(c, { cwd: ROOT, encoding: 'utf8' }).trim() } catch { return '?' } }
  const mark = (ok) => (ok ? '✓' : '✗')
  const all = [...results.static, ...results.stages, ...results.features, ...results.journeys]
  const allOk = all.every((r) => r.ok) && results.residue.every((r) => r.count === 0)
  const fails = [...results.stages, ...results.features, ...results.journeys]
    .flatMap((r) => r.failed.map((t) => `| ${r.label} | ${t.title} | ${t.error.replace(/\|/g, '\\|').slice(0, 180)} |`))
  const manual = features.filter((f) => f.manual).map((f) => `- ${f.title}: ${f.manual}`)
  const md = [
    `## Run ${started.toISOString().slice(0, 10)}${only ? ` (only ${only.join(', ')})` : ''}`,
    '',
    `**State:** branch \`${git('git rev-parse --abbrev-ref HEAD')}\`, commit \`${git('git rev-parse --short HEAD')}\`, staging \`${STAGING_REF}\`, ${Math.round((Date.now() - started) / 60000)} min.`,
    `**Result:** ${allOk ? '**green**' : '**red**'}`,
    '',
    '| Stage | Result |', '|---|---|',
    ...results.static.map((r) => `| A ${r.name} | ${mark(r.ok)} |`),
    ...[...results.stages, ...results.features, ...results.journeys].map((r) => `| ${r.label} | ${mark(r.ok)} ${r.passed}/${r.total} |`),
    `| Residue | ${results.residue.every((r) => r.count === 0) ? '✓ 0' : '✗ ' + results.residue.filter((r) => r.count !== 0).map((r) => `${r.key}: ${r.count ?? 'error'}`).join(', ')} |`,
    '',
    ...(fails.length ? ['### Failures', '', '| Part | Test | Error |', '|---|---|---|', ...fails, '', 'Classify each failure (app, test, environment) under "Findings".', ''] : []),
    ...(manual.length ? ['### Still manual', '', ...manual, ''] : []),
    '### Findings', '', '_fill in by hand_', '', '---', '',
  ].join('\n')
  const prev = fs.existsSync(RESULTS_FILE) ? fs.readFileSync(RESULTS_FILE, 'utf8') : '# Release test results\n\n'
  const [head, ...rest] = prev.split(/\n(?=## )/)
  fs.writeFileSync(RESULTS_FILE, `${head.trimEnd()}\n\n${md}${rest.join('\n')}`)
  console.log(`\nReport prepended to ${path.relative(ROOT, RESULTS_FILE)}`)
  return allOk
}

// ── run ────────────────────────────────────────────────────────────────────
if (!args['no-static']) staticChecks()
if (!args['no-build']) {
  log('Build into .next-test')
  const b = sh('npx next build', WEB, { ...TARGET, NEXT_DIST_DIR: '.next-test' })
  if (!b.ok) { fs.writeFileSync(path.join(OUT, 'build.log'), b.out); fail('build failed, see release-test-results/build.log') }
}
if (!only) {
  log('B  public pages'); results.stages.push(await playwright('B public', '--project=public'))
  log('C  every signed-in page'); results.stages.push(await playwright('C routes', '--project=routes'))
}
log('D  features, each on its own')
// Features whose specs all live outside e2e/features/ (for example the public pages) are covered by stage B.
for (const f of features.filter((x) => x.specs.some((s) => s.startsWith('features/')))) {
  const specs = f.specs.filter((s) => s.startsWith('features/')).map((s) => `e2e/${s}`).join(' ')
  results.features.push(await playwright(`D ${f.id}`, `--project=features ${specs}`))
}
if (runCross) {
  log('X  journeys')
  for (const j of JOURNEYS) results.journeys.push(await playwright(`X ${j.id}`, `--project=cross e2e/${j.spec}`))
}
await stopServer()
await residueCheck()
const green = args['no-report'] ? true : report()
process.exit(green && [...results.static, ...results.stages, ...results.features, ...results.journeys].every((r) => r.ok) && results.residue.every((r) => r.count === 0) ? 0 : 1)

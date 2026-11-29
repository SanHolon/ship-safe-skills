// Guard of the release test: every page belongs to a feature of the manifest (e2e/features.ts) or is listed
// as untested with a reason, every feature and journey has a spec with tests, and no spec runs outside the
// manifest. A new page without a test fails here, in `npm test`, before the push.
// Place at src/__tests__/feature-manifest.test.ts (adjust the relative paths below).
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { FEATURES, JOURNEYS, UNTESTED_ROUTES } from '../../e2e/features'

const WEB = path.resolve(__dirname, '../..')
const E2E = path.join(WEB, 'e2e')
const APP = path.join(WEB, 'src/app')

/** Expand dynamic routes with a fixed set of values, for example '/settings/[section]': ['account', ...]. */
const EXPANSIONS: Record<string, string[]> = {}

function pageRoutes(): string[] {
  const out: string[] = []
  const walk = (dir: string) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name)
      if (e.isDirectory()) {
        // api: route handlers, not pages. _private folders and @parallel slots are not routes.
        if (e.name !== 'api' && !e.name.startsWith('_') && !e.name.startsWith('@')) walk(p)
      } else if (/^page\.(t|j)sx?$/.test(e.name)) {
        const segs = path.relative(APP, dir).split(path.sep).filter((s) => s && !/^\(.*\)$/.test(s))
        out.push('/' + segs.join('/'))
      }
    }
  }
  walk(APP)
  return out.flatMap((r) => {
    const match = Object.keys(EXPANSIONS).find((k) => r === k)
    return match ? EXPANSIONS[match].map((v) => r.replace(/\[[^\]]+\]$/, v)) : [r]
  })
}

const specFiles = (dir: string) =>
  fs.existsSync(path.join(E2E, dir))
    ? fs.readdirSync(path.join(E2E, dir))
        .filter((f) => f.endsWith('.spec.ts') && !f.startsWith('._'))
        .map((f) => `${dir}/${f}`)
    : []

describe('release-test manifest (e2e/features.ts)', () => {
  const routes = pageRoutes()
  const owned = new Map<string, string>()
  for (const f of FEATURES) for (const r of f.routes) owned.set(r, f.id)

  it('every page belongs to a feature or is listed as untested', () => {
    const orphans = routes.filter((r) => !owned.has(r) && !(r in UNTESTED_ROUTES))
    expect(orphans, `pages without a feature in e2e/features.ts: ${orphans.join(', ')}`).toEqual([])
  })

  it('assigns every page to only one feature', () => {
    const all = FEATURES.flatMap((f) => f.routes)
    const dupes = all.filter((r, i) => all.indexOf(r) !== i)
    expect(dupes, `pages in more than one feature: ${dupes.join(', ')}`).toEqual([])
  })

  it('lists no page that does not exist', () => {
    const stale = [...owned.keys(), ...Object.keys(UNTESTED_ROUTES)].filter((r) => !routes.includes(r))
    expect(stale, `listed but not found under src/app: ${stale.join(', ')}`).toEqual([])
  })

  it('has unique feature and journey ids', () => {
    const ids = [...FEATURES.map((f) => f.id), ...JOURNEYS.map((j) => j.id)]
    expect(ids.length).toBe(new Set(ids).size)
  })

  it('gives every feature and journey an existing spec with tests', () => {
    const specs = [...FEATURES.flatMap((f) => f.specs), ...JOURNEYS.map((j) => j.spec)]
    for (const s of specs) {
      const file = path.join(E2E, s)
      expect(fs.existsSync(file), `missing spec e2e/${s}`).toBe(true)
      expect(fs.readFileSync(file, 'utf8'), `e2e/${s} has no test`).toMatch(/\btest\(/)
    }
  })

  it('runs no spec outside the manifest', () => {
    const listed = new Set([...FEATURES.flatMap((f) => f.specs), ...JOURNEYS.map((j) => j.spec)])
    const unlisted = [...specFiles('features'), ...specFiles('cross')].filter((s) => !listed.has(s))
    expect(unlisted, `specs missing in e2e/features.ts: ${unlisted.join(', ')}`).toEqual([])
  })

  it('lets every journey cross at least two known features', () => {
    const ids = new Set(FEATURES.map((f) => f.id))
    for (const j of JOURNEYS) {
      expect(j.features.length, j.id).toBeGreaterThanOrEqual(2)
      for (const f of j.features) expect(ids.has(f), `${j.id}: unknown feature ${f}`).toBe(true)
    }
  })
})

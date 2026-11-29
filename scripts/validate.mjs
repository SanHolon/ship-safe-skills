#!/usr/bin/env node
// Repository checks for contributors and CI: manifests parse and point at existing plugins, every SKILL.md has
// valid frontmatter whose name matches its folder, and every .mjs script passes a syntax check.
import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const errors = []
const err = (m) => errors.push(m)
const readJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')) } catch (e) { err(`${path.relative(ROOT, p)}: ${e.message}`); return null } }
const kebab = /^[a-z0-9]+(-[a-z0-9]+)*$/

const market = readJson(path.join(ROOT, '.claude-plugin/marketplace.json'))
const listed = new Set()
for (const p of market?.plugins ?? []) {
  listed.add(p.name)
  if (!kebab.test(p.name)) err(`marketplace: plugin name "${p.name}" is not kebab-case`)
  const dir = path.join(ROOT, p.source ?? '')
  if (!fs.existsSync(dir)) { err(`marketplace: source ${p.source} of ${p.name} does not exist`); continue }
  const pj = readJson(path.join(dir, '.claude-plugin/plugin.json'))
  if (pj && pj.name !== p.name) err(`${p.name}: plugin.json name "${pj.name}" differs from the marketplace entry`)
  if (pj && pj.version !== p.version) err(`${p.name}: version ${pj.version} differs from the marketplace entry ${p.version}`)
}
for (const d of fs.readdirSync(path.join(ROOT, 'plugins'))) {
  if (!listed.has(d)) err(`plugins/${d} is not registered in .claude-plugin/marketplace.json`)
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git') continue
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, out)
    else out.push(p)
  }
  return out
}
const files = walk(ROOT)

for (const f of files.filter((x) => path.basename(x) === 'SKILL.md')) {
  const rel = path.relative(ROOT, f)
  const src = fs.readFileSync(f, 'utf8')
  const m = /^---\n([\s\S]*?)\n---\n/.exec(src)
  if (!m) { err(`${rel}: missing frontmatter`); continue }
  const fm = Object.fromEntries(m[1].split('\n').map((l) => /^([a-z-]+):\s*(.*)$/.exec(l)).filter(Boolean).map((x) => [x[1], x[2]]))
  const folder = path.basename(path.dirname(f))
  if (fm.name !== folder) err(`${rel}: name "${fm.name}" must match the folder "${folder}"`)
  if (!kebab.test(fm.name ?? '') || fm.name.length > 64) err(`${rel}: name must be kebab-case and at most 64 characters`)
  if (/claude|anthropic/i.test(fm.name ?? '')) err(`${rel}: name must not contain "claude" or "anthropic"`)
  if (!fm.description) err(`${rel}: missing description`)
  else if (fm.description.length > 1024) err(`${rel}: description is ${fm.description.length} characters, the limit is 1024`)
  if (/[<>]/.test(fm.description ?? '')) err(`${rel}: description must not contain angle brackets`)
  // Only folders the skill actually ships are checked. A path like `scripts/x.mjs` in a skill without a
  // scripts/ folder is a target path in the user's project, not a bundled file.
  for (const ref of src.matchAll(/`((references|scripts|templates)\/[^`\s]+)`/g)) {
    if (!fs.existsSync(path.join(path.dirname(f), ref[2]))) continue
    if (!fs.existsSync(path.join(path.dirname(f), ref[1]))) err(`${rel}: references missing file ${ref[1]}`)
  }
}

for (const f of files.filter((x) => x.endsWith('.mjs'))) {
  const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' })
  if (r.status !== 0) err(`${path.relative(ROOT, f)}: ${r.stderr.split('\n').slice(0, 3).join(' ')}`)
}
for (const f of files.filter((x) => x.endsWith('.json'))) readJson(f)

if (errors.length) {
  console.error(errors.map((e) => `✗ ${e}`).join('\n'))
  process.exit(1)
}
console.log(`✓ ${listed.size} plugins, ${files.filter((x) => path.basename(x) === 'SKILL.md').length} skills, all checks passed`)

// Where the E2E tests read and write: the staging project, never the production database.
// Used by playwright.config.ts, the test session helper, the test server wrapper and the runner, so build,
// server and tests always use the same project. Place at e2e/target.ts.
// Plain TS without import.meta or __dirname, so Playwright (CJS) and Node (ESM) can both load it.
import fs from 'node:fs'
import path from 'node:path'

// Fill in your project refs (the subdomain of https://<ref>.supabase.co) and production hosts.
export const PROD_REF = 'your-production-ref'
export const STAGING_REF = 'your-staging-ref'
export const PROD_HOSTS = ['example.com', 'www.example.com']

/** Staging key in .env.staging.local → the variable the app reads. */
export const STAGING_KEYS: Record<string, string> = {
  STAGING_SUPABASE_URL: 'NEXT_PUBLIC_SUPABASE_URL',
  STAGING_SUPABASE_ANON_KEY: 'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  STAGING_SUPABASE_SERVICE_ROLE_KEY: 'SUPABASE_SERVICE_ROLE_KEY',
}

/** KEY=value lines of an env file, {} when it does not exist. */
export function readEnvFile(file: string): Record<string, string> {
  const env: Record<string, string> = {}
  if (!fs.existsSync(file)) return env
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/)
    if (m) env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '')
  }
  return env
}

/** Project ref of a Supabase URL, else null. */
export function supabaseRef(url: string | undefined): string | null {
  const m = /^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/.exec(url ?? '')
  return m ? m[1] : null
}

/** Throws unless the run targets staging: staging database, and not the production frontend. */
export function assertTarget(supabaseUrl: string | undefined, baseUrl: string | undefined, allowProd: boolean): void {
  if (allowProd) return
  const ref = supabaseRef(supabaseUrl)
  if (ref !== STAGING_REF) {
    throw new Error(`E2E runs only against staging (${STAGING_REF}), not ${ref ?? supabaseUrl ?? 'no Supabase URL'}.`)
  }
  const host = baseUrl ? new URL(baseUrl).hostname : ''
  if (PROD_HOSTS.some((h) => host === h || host.endsWith(`.${h}`))) {
    throw new Error(`E2E_BASE_URL ${baseUrl} is the production app. Only the read-only post-deploy stage may run there.`)
  }
}

/**
 * The env of a test run: .env.local with the Supabase keys swapped for staging's. A missing staging key
 * throws instead of silently falling back to .env.local, whose keys are usually production's.
 */
export function e2eEnv(opts: { webDir: string; baseUrl?: string; allowProd?: boolean }): Record<string, string> {
  const base = readEnvFile(path.join(opts.webDir, '.env.local'))
  const staging = { ...base, ...readEnvFile(path.join(opts.webDir, '.env.staging.local')) }
  const env: Record<string, string> = { ...base }
  if (!opts.allowProd) {
    for (const [from, to] of Object.entries(STAGING_KEYS)) {
      const v = staging[from] ?? process.env[from]
      if (!v) throw new Error(`missing ${from} in .env.staging.local: refusing to fall back to production keys`)
      env[to] = v
    }
  }
  assertTarget(env.NEXT_PUBLIC_SUPABASE_URL, opts.baseUrl, !!opts.allowProd)
  return env
}

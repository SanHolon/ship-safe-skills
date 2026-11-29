// Every text an E2E test writes carries a stamp, so the residue check can find what a test left behind.
// Place at e2e/stamp.ts. The runner matches STAMP_PATTERN_SQL in every residue column after the run.

let counter = 0

/** A unique, lowercase stamp like "e2elx3k9a01". Use it inside every title, name or note a test creates. */
export function newStamp(): string {
  counter += 1
  return `e2e${Date.now().toString(36)}${counter.toString(36).padStart(2, '0')}`
}

/** Matches a stamp in client-side assertions. */
export const STAMP_PATTERN = /e2e[a-z0-9]{6,}/

/** POSIX regex for PostgREST `match` filters in the residue check. */
export const STAMP_PATTERN_SQL = 'e2e[a-z0-9]{6,}'

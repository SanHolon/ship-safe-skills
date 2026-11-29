// Feature manifest of the release test: every page belongs to a feature, every feature has its own spec,
// every journey crosses features. src/__tests__/feature-manifest.test.ts fails when a page, spec or feature
// is missing here, so a new page cannot ship without a test.
// No imports: the guard (vitest), Playwright and the runner all read this file.

export type Residue = { table: string; column: string }

export type Feature = {
  id: string
  title: string
  /** Spec files, relative to e2e/. */
  specs: string[]
  /** Pages this feature owns (route groups stripped, dynamic segments as in the folder name). */
  routes: string[]
  /** Signed-out pages: the signed-in route walk skips them, the public project covers them. */
  public?: boolean
  /** Columns that hold the e2e stamp. After a run no row may still match STAMP_PATTERN. */
  residue?: Residue[]
  /** What stays manual for this feature. Listed in the report. */
  manual?: string
}

export type Journey = {
  id: string
  title: string
  spec: string
  /** Feature ids the journey crosses (at least two). */
  features: string[]
}

export const FEATURES: Feature[] = [
  {
    id: 'public',
    title: 'Public pages and sign-in',
    specs: ['auth.spec.ts', 'smoke.spec.ts'],
    routes: ['/', '/sign-in', '/sign-up', '/privacy', '/terms'],
    public: true,
    manual: 'OAuth sign-in with real providers, captcha',
  },
  {
    id: 'onboarding',
    title: 'New account: onboarding and account deletion',
    specs: ['features/onboarding.spec.ts'],
    routes: ['/onboarding'],
    residue: [{ table: 'profiles', column: 'email' }],
  },
  {
    id: 'todos',
    title: 'Tasks',
    specs: ['features/todos.spec.ts'],
    routes: ['/todos'],
    residue: [{ table: 'todos', column: 'title' }],
  },
  {
    id: 'calendar',
    title: 'Calendar',
    specs: ['features/calendar.spec.ts'],
    routes: ['/calendar'],
    residue: [{ table: 'calendar_events', column: 'title' }],
    manual: 'Calendar: connect an external provider',
  },
  {
    id: 'dashboard',
    title: 'Dashboard',
    specs: ['features/dashboard.spec.ts'],
    routes: ['/dashboard'],
  },
  {
    id: 'settings',
    title: 'Settings',
    specs: ['features/settings.spec.ts'],
    routes: ['/settings', '/settings/account', '/settings/notifications'],
    manual: 'Settings: push permission on a device',
  },
]

export const JOURNEYS: Journey[] = [
  {
    id: 'day',
    title: 'Task for today: task → calendar entry → dashboard count → complete',
    spec: 'cross/day.spec.ts',
    features: ['todos', 'calendar', 'dashboard'],
  },
]

// Pages no automated test opens, each with the reason. Shrink this list, never grow it silently.
export const UNTESTED_ROUTES: Record<string, string> = {
  // '/settings/developer': 'only for internal accounts, covered by the manual checklist',
}

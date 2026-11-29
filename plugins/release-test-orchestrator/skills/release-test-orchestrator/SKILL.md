---
name: release-test-orchestrator
description: Sets up and runs a release test for web apps (Next.js App Router + Playwright, Supabase or any database) built around a feature manifest. Every page must belong to a feature with its own end-to-end spec, a unit-test guard blocks pushes that add pages without tests, each feature runs isolated on a fresh server, cross-feature journeys run afterwards, a residue check proves every test cleaned up, and the run refuses to write to production. Use for "set up release testing", "test everything before release", "make sure new pages get tests", "our e2e tests are flaky and leave data behind", "run the release test", or before shipping a build.
---

# Release Test Orchestrator

A release test that stays complete as the app grows. The core idea: **the coverage list is code**, and a
test fails when the list and the app disagree.

## Building blocks

| Block | File (template) | What it guarantees |
|---|---|---|
| Feature manifest | `templates/features.ts` | Every page belongs to exactly one feature. Each feature lists its specs and the database columns its tests write. |
| Manifest guard | `templates/feature-manifest.test.ts` | Runs in the normal unit tests (and therefore in the pre-push hook). Fails when a page has no feature, a spec is missing, or a spec runs outside the manifest. |
| Target guard | `templates/target-guard.ts` | Tests, test server and residue check only ever talk to the staging database. Production is refused unless a read-only stage explicitly allows it. |
| Stamp | `templates/stamp.ts` | Every text a test writes carries a unique stamp, so leftovers can be found. |
| Runner | `templates/release-test.mjs` | Static checks, build into its own directory, one Playwright run per feature on a fresh server, journeys, residue check, report section. |

## Setting it up in a project

1. **Read the app's routes and features first.** List every `page.tsx` under `src/app` (route groups in
   parentheses stripped). Group them into features the way a user thinks about the product. Ask the user
   to confirm the grouping before writing specs.
2. **Copy the templates** into the repo: `e2e/features.ts`, `e2e/target.ts`, `e2e/stamp.ts`,
   `src/__tests__/feature-manifest.test.ts`, `scripts/release-test.mjs`. Adapt paths, the staging project
   ref and the production hosts.
3. **Write one spec per feature** under `e2e/features/<id>.spec.ts`. Rules for every spec:
   - creates its own data, never depends on another spec
   - checks every write in the database (service role on staging), and again after a reload
   - stamps every written text with `newStamp()`
   - cleans up in `afterAll`, also after a failure
   - collects page errors, console errors from the app's own code, and 5xx responses, and fails on them
4. **Journeys** under `e2e/cross/<id>.spec.ts`: flows where one feature shows or processes the data of
   another (for example "task due today appears in the calendar and in the dashboard count"). Each journey
   crosses at least two features.
5. **Residue columns.** For each feature list the `table.column` pairs its stamps land in. After the run
   no row may still match the stamp pattern.
6. **Wire the guard into `npm test`** and the pre-push hook, so a new page without a test cannot be pushed.
7. **Document the procedure** in a `release-test.md` next to the code: when to run what, test accounts,
   known traps, how to extend. The runner prepends each run's results to a results file.

## Running it

```bash
npm run release-test                          # everything
npm run release-test -- --only=todos,notes    # only these features (journeys only with --cross)
npm run release-test -- --no-static --no-build
```

Stages: **A** type-check, lint, unit tests (includes the guard). **Build** into its own directory
(`NEXT_DIST_DIR=.next-test`) so parallel builds of other sessions cannot break the running test server.
**B** public pages. **C** every signed-in page via client-side navigation in one tab. **D** every feature
on its own, each with a freshly started server (fresh in-memory rate limiters, no cross-feature state).
**X** journeys. **Residue check.** **Report.**

## Rules that keep the result trustworthy

- **Staging only.** Test loops against production can exhaust database resources and hurt real users.
  The target guard refuses production keys and production hosts. Only a separate read-only smoke stage
  after a deploy may target production, explicitly, once, never in a loop.
- **Never against a dev server.** Dev servers compile on first request and break timeouts. Always a
  production build on its own port, started by the runner, and only the runner's own process counts as ready.
- **Red means red.** Every failure in A to D and X and every residue row is red. Find the cause (app, test,
  environment) before changing anything. Never loosen a test just to make it green.
- **Flaky:** retry once. Red twice is not chance.
- **A run where nothing passed proved nothing.** All tests skipped (for example a feature flag closed on the
  target) is red, not green.
- **Test accounts only.** Dedicated staging accounts with a fixed baseline (language, time zone, onboarding and
  one-time overlays already seen). Overlays get a baseline key, a spec never clicks them away.
- **Untested pages are listed with a reason** in `UNTESTED_ROUTES`. That list should shrink, never grow silently.
- **One run at a time.** Keep the machine awake during the run.

## Extending (keep in the same commit)

| Change in the app | Update |
|---|---|
| New page | Add the route to its feature in `e2e/features.ts` (the guard reports it otherwise) |
| New feature | `FEATURES` entry plus `e2e/features/<id>.spec.ts` with DB checks, stamp, cleanup, `residue` |
| New write path | Test in the feature's spec |
| Feature reads another feature's data | Journey in `JOURNEYS` plus `e2e/cross/<id>.spec.ts` |
| New one-time overlay | Baseline key for the test accounts |
| New trap found | Known-traps section of the procedure doc |

## What stays manual

Native builds on real devices, OAuth with real providers, store purchases, push notifications, and visual
review of changed layouts at several widths. Each feature can carry a `manual` note in the manifest, and the
runner lists those notes in the report so they are not forgotten.

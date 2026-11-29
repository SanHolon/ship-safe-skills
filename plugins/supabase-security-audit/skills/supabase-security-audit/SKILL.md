---
name: supabase-security-audit
description: Read-only security audit for apps built on Supabase (Postgres + RLS) with a Next.js or similar web layer and optional Capacitor native shells. Reads the live database catalog, reviews RLS, grants, SECURITY DEFINER functions, triggers, money paths, auth, SSRF, deep links, client sinks and secrets, double-checks every finding, and runs a live probe that tries writes the database must refuse. Use for "security review", "audit my Supabase app", "check my RLS", "is this safe to launch", "pentest my own app", "are my RPCs safe", or before a release.
---

# Supabase Security Audit

A repeatable security review for apps where every signed-in user talks to the database directly.
It has two speeds:

- **Deep audit** (sections 1 to 7): a full review with independent verification of each finding.
  Run it before a launch and every few months.
- **Quick round** (section 8): the automated probe plus a few greps. Run it before every release
  and after every migration that touches tables, policies, grants or functions.

## 1. Ground rules

1. **Read only.** The audit changes nothing. No commits, no migrations, no sign-ins to other people's
   accounts. Live data is only ever evaluated as counts or yes/no.
2. **Production is the truth.** Migration files drift. Read policies, grants, triggers and functions
   from the live catalog (`references/catalog-queries.sql`).
3. **The database is the boundary.** With Supabase every signed-in user can call PostgREST directly.
   App code protects nothing. Only RLS, grants, triggers and checks inside functions do.
4. **Find and verify separately.** Every finding is confirmed or rejected by a second, independent pass.
5. **Main list only with confidence 8 or higher.** Everything else goes into a marked appendix.
6. **Root cause first.** Merge findings that share a cause and plan one fix for the cause.
7. **Writes only from a dedicated test account** and only writes the database must reject.
   Never use a real user's account. Against production only light, sequential GET requests.

Ask the user for confirmation before anything that would write outside the test account, change a
policy, push a migration or deploy. Propose those changes as a diff and wait.

## 2. Phases

| Phase | Output |
|---|---|
| 0 Preparation | Scope, structure map of the repo, earlier audits and open security to-dos read |
| 1 Protection needs | Assets and roles (below) |
| 2 Live catalog | Snapshot of policies, grants, triggers, functions and foreign keys from production |
| 3 Review per area | One pass per area of section 4, run in parallel when subagents are available |
| 4 Verification | Per finding: confirmed, plausible or rejected, with confidence 1 to 10 |
| 5 Exploitation check | Counts that show whether a gap was already used (section 6) |
| 6 Report and fix plan | Main list, appendix, rejected, verified clean, fix order |

**Phase 1, protection needs.** Write down:
- Assets: special-category data (health, GDPR Art. 9), credentials for third-party services,
  profile data (email, birth date), money and in-app currency, admin functions, pushes and mails
  that reach other users.
- Roles: anonymous, signed-in user, user with a relationship (friend, group member, invitee),
  former member, admin, service role.

## 3. Live catalog

Run the queries in `references/catalog-queries.sql` read-only (Supabase SQL editor, `psql`, or an
MCP `execute_sql` tool restricted to `select`). Add the Supabase security advisor
(`get_advisors type=security` via the Supabase MCP server, or Dashboard > Advisors).

Expected advisor noise that is usually fine, but must be justified in the report:
`rls_enabled_no_policy` on server-only tables (RLS without a policy means clients see nothing) and
`authenticated_security_definer_function_executable` on functions that are meant as client write paths
and check `auth.uid()` inside.

## 4. Review areas and checklists

Work through each area. The full checklists with the reasoning are in `references/checklists.md`.
Short form:

- **4.1 Tables and RLS.** RLS on every table. SELECT policies on the profile table. UPDATE policies:
  `WITH CHECK` only sees the row after the update, so owner and foreign-key columns need column grants
  or a trigger. INSERT policies that create rows for other users need a relationship check and must
  respect blocks. DELETE: what cascades? Columns the server trusts are not client-writable.
- **4.2 Functions and triggers.** Every SECURITY DEFINER function: `REVOKE ALL ... FROM PUBLIC`,
  fixed `search_path`, only the roles that need it. Functions with a user-id parameter check
  `auth.uid()` or are `service_role` only. In a SECURITY DEFINER function `current_user` is the owner,
  never the caller. Guard triggers cover INSERT and UPDATE. Every guard has a real DB test.
- **4.3 Money and virtual currency.** Prices, amounts and credits come only from the server. Webhooks
  verify the signature on the raw body with a timing-safe compare and are idempotent per transaction
  id. Balance and its idempotency ledger hang on the same parent row. Refund and chargeback behaviour is
  a documented decision.
- **4.4 Authentication.** The server validates JWTs through the auth service (`auth.getUser`), not by
  decoding. Admin rights are bound to immutable facts (uid plus verified email), never to
  `user_metadata`. Redirect parameters are same-origin only. OAuth `state` is single-use and bound to
  the user who started the flow.
- **4.5 Outgoing requests.** Every server-side request to a user-supplied or stored URL passes an SSRF
  guard on every fetch, not only when the URL is saved. The guard covers IPv6 and IPv4-mapped IPv6,
  pins the resolved IP and re-checks redirects.
- **4.6 Native shells (Capacitor).** Deep-link handlers only navigate to internal paths. Deep links
  never set a session. No `server.url` or `allowNavigation` to foreign hosts. Cleartext off,
  `allowBackup=false`, tokens in Keychain or Keystore.
- **4.7 Client.** Trace the data behind every `dangerouslySetInnerHTML`. No server modules in client
  files, no secrets in `NEXT_PUBLIC_*`. User URLs (avatars, links) only from allowed hosts and schemes.
- **4.8 Secrets and repo.** Search HEAD and the whole git history, including deleted files. Seed and
  test scripts contain no fixed or derivable passwords for production accounts. CI does not run
  `pull_request_target` with untrusted input.
- **4.9 Privacy.** Export and deletion cover every table. Special-category data stays owner-only and
  never reaches other contexts through the admin client.

When subagents are available, give each area its own pass with the same briefing (system overview,
roles, protection needs, exclusions from section 5, output format) and its own output file.
Keep briefings focused on short descriptive findings (what is wrong, what follows, which fix).
Passes that are asked to write long attack narratives tend to stop early.

## 5. Verification (every finding)

1. Does the code path exist exactly like that? Read it yourself.
2. Can the user really control the input?
3. Is there a protection layer elsewhere (policy, trigger, function, middleware, framework)?
4. Is the impact real?
5. For framework assumptions read the source in `node_modules`.

**Do not report:** DoS and rate limits, hardening without a concrete consequence, theoretical races,
outdated dependencies (own process), test files, docs, logging without secrets or personal data,
prompt content in AI prompts, missing checks in client code that the database enforces anyway.

Per finding: verdict (confirmed, plausible, rejected), confidence 1 to 10, severity, evidence
(`file:line` or catalog row), fix. Keep a ledger table finding > verdict > confidence > severity.
A finding several passes found independently is a strong signal.

## 6. Exploitation check

Only counts, never contents. Examples, adapt to the schema:
- Balance greater than the sum of its ledger entries?
- Entitlements in profile data without a matching purchase row?
- Staff titles or special rights on accounts outside the internal list?

Compare deviations with internal accounts and dev tools before calling anything exploitation.
Repeat after each fix.

## 7. Report and fix order

Use `references/report-template.md`. Sections: summary, main list (confidence 8+), appendix
(below 8 and low severity), rejected with reason, verified clean, coverage and limits.

Fix order for apps with installed native builds: **change the client first, then lock the database.**
Shut out old builds with an update gate (minimum build number) before you revoke rights they use.
Fixes in native code need new Android and iOS builds, so plan them early.

Treat the report as confidential while any finding is open and exploitable. Do not commit it to a
public repository.

## 8. Quick round before each release

1. **Dependencies.** `npm audit --omit=dev --json`. Classify every high and critical: runs in
   production or only at build time? Do we use the affected function? Does the host mitigate it?
   Native shell packages need new store builds.
2. **Secrets.** Run the history scan in `references/secret-scan.md`.
3. **Catalog.** Advisor plus the queries in `references/catalog-queries.sql`. Every new advisor entry is
   a finding.
4. **Live probe.** `scripts/probe.mjs` with a project config (see `references/probe-config.example.json`).
   It signs in as the test account and tries every write the database must refuse, calls every API
   route without a token, and checks headers, CORS, open redirects, exposed dotfiles and secrets in
   client chunks. Exit code 1 on any FAIL.
5. **Native shell and client sinks.** Greps in `references/checklists.md` sections 4.6 and 4.7.

Reading probe results:
- `PASS 42501` the grant or RLS refused. `PASS P0001` a guard trigger or function refused.
  `PASS 0 rows` RLS filtered the target away.
- `WARN 23xxx` RLS let the row through and only a constraint stopped it. That is a gap that only
  happens not to open. Investigate.
- `WARN PGRST204`, `42703`, `PGRST202` the probe uses a column or function that does not exist. Fix the
  config, otherwise the check proves nothing.
- Guards that silently reset a value raise no error. The probe compares the stored value afterwards
  instead of waiting for an error code.

## 9. Keep it current

Every new table, RPC, API route or protection layer gets an entry in the project's probe config in the
same commit. A probe is only as complete as its config. Record accepted findings with their reason in
the project so the next run does not report them again.

## Reference files

| File | When to read |
|---|---|
| `references/catalog-queries.sql` | Phase 2 and quick round step 3 |
| `references/checklists.md` | Phase 3, full checklists with reasoning and greps |
| `references/lessons-learned.md` | Phase 3, controls that failed in a real audit and why |
| `references/secret-scan.md` | Area 4.8 and quick round step 2 |
| `references/report-template.md` | Phase 6 |
| `references/probe-config.example.json` | Setting up `scripts/probe.mjs` for a project |

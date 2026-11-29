# Review checklists

One section per review area. Each item says what to check and why it matters.

## 4.1 Tables and RLS

- [ ] **RLS is enabled on every table.** Without RLS a table with client grants is fully readable and
      writable through PostgREST. Materialized views do not support RLS at all, so they get no client grants.
- [ ] **SELECT policies read only what the user should see.** The profile table is the usual leak:
      a policy like "every authenticated user can read profiles" exposes email, birth date and any JSON
      metadata of every account. Make it owner-only and serve the public part through a narrow RPC or view
      that returns only display fields.
- [ ] **UPDATE policies protect immutable columns.** `WITH CHECK` only sees the row after the update. If the
      policy says "user is a member of the group", a member can move the row to another group they belong to,
      or change `created_by`. Owner columns, foreign keys (`group_id`, `event_id`) and status columns that must
      not change need column grants (`grant update (title, notes) on t to authenticated`) or a trigger.
- [ ] **INSERT policies that create rows for other users** (participants, invites, shares) check that a
      relationship to the target exists and that the target has not blocked the caller. "I am the creator"
      alone lets anyone add arbitrary users.
- [ ] **DELETE policies.** What cascades? May the client delete at all? Deleting a parent row can silently
      remove ledgers that protect against double credits (see 4.3).
- [ ] **Columns the server trusts** (permissions, counters, credentials, URLs, entitlements, subscription tier)
      are not client-writable, neither by column grant nor through a JSON column the client may patch.

## 4.2 Database functions and triggers

- [ ] **Every SECURITY DEFINER function** has `REVOKE ALL ON FUNCTION ... FROM PUBLIC`, a fixed `search_path`
      (`set search_path = ''` or `= public, pg_temp`) and is granted only to the roles that need it.
      Postgres grants EXECUTE to PUBLIC by default, so a forgotten revoke makes it callable by `anon`.
- [ ] **Functions with a user-id parameter** check `auth.uid()` against it, or are callable by `service_role`
      only. Otherwise any user can act for any other user.
- [ ] **`current_user` in guards.** Inside a SECURITY DEFINER function `current_user` is the function owner,
      not the caller, so a check like `if current_user = 'authenticated'` never fires. Use `auth.role()` or
      `auth.uid()` there, or create the trigger function as SECURITY INVOKER. Inside an INVOKER trigger
      function `current_user` is the calling role, and checking it can be correct. Decide deliberately and
      write a test for both the client path and the server path.
- [ ] **Guard triggers fire on INSERT and UPDATE.** A `BEFORE UPDATE` guard on protected profile fields is
      bypassed by inserting the row with the protected values in the first place (for example on sign-up).
- [ ] **Every guard has a real database test.** Write as `authenticated` and expect the error, inside a
      transaction that rolls back. A test that only reads the migration text proves nothing.

## 4.3 Money and virtual currency

- [ ] Prices, quantities and credits come only from the server or the store receipt, never from the request body.
- [ ] Webhooks verify the signature on the **raw** body (before JSON parsing), compare secrets timing-safe
      (`crypto.timingSafeEqual`), and are idempotent per transaction id (unique constraint, not a read-then-write).
- [ ] **Balance and its idempotency or cap ledger hang on the same parent row.** If the ledger can cascade away
      (for example it references `profiles`) while the balance stays (it references `auth.users`), double-credit
      protection and caps silently stop working after a profile reset.
- [ ] Refunds and chargebacks: decide and document what is taken back.
- [ ] Credit, grant, spend and purchase RPCs are `service_role` only.

## 4.4 Authentication

- [ ] The server validates tokens through the auth service (`supabase.auth.getUser(token)`), not by decoding the JWT.
- [ ] Admin rights are bound to immutable facts: uid plus verified email, kept server-side. Never to
      `user_metadata`, which the user can edit.
- [ ] Redirect parameters (`next`, `redirect`, `returnTo`) are same-origin only. Test `https://evil.example`,
      `//evil.example`, `/%09/evil.example` and `/.//evil.example`. Also check that the error redirect does not
      carry the foreign target on.
- [ ] **OAuth `state` is single-use and bound to the user who started the flow.** A signed state only proves the
      server issued it. Without binding, an attacker can complete the flow with their own provider account and
      attach it to the victim's session, or the reverse. Use a one-time nonce stored server-side with the uid.
- [ ] Password reset and magic links expire and are single-use.

## 4.5 Outgoing requests (SSRF)

- [ ] Every server-side request to a user-supplied **or stored** URL (calendar feeds, webhooks, link previews,
      avatar imports) passes the SSRF guard **at every fetch**, not only when the URL is saved. DNS can change.
- [ ] The guard blocks all private ranges, including IPv6 loopback and link-local, IPv4-mapped IPv6
      (`::ffff:127.0.0.1`) and cloud metadata (`169.254.169.254`). Prefer a maintained library to a hand-made regex.
- [ ] The guard pins the resolved IP for the connection and re-checks every redirect hop. Limit size, time and schemes.

## 4.6 Native shells (Capacitor)

- [ ] Deep-link handlers navigate only to internal paths: starts with exactly one `/`, same origin after URL
      parsing, ideally an allowlist of path prefixes.
- [ ] Deep links never set a session directly (no tokens in custom-scheme URLs).
- [ ] No `server.url` and no `allowNavigation` to foreign hosts in the Capacitor config. Cleartext off.
- [ ] Android: `allowBackup="false"`, `usesCleartextTraffic` not true, `exported="true"` only where required.
      iOS: no `NSAllowsArbitraryLoads`.
- [ ] Tokens stored natively in Keychain or Keystore (or encrypted preferences), not in plain local storage.

Greps:
```bash
grep -nE "server|url|allowNavigation|cleartext|CapacitorHttp" capacitor.config.ts
grep -nE "allowBackup|usesCleartextTraffic|exported=\"true\"" android/app/src/main/AndroidManifest.xml
grep -n "NSAllowsArbitraryLoads" ios/App/App/Info.plist
```

## 4.7 Client

- [ ] Every `dangerouslySetInnerHTML` (or `innerHTML`, `v-html`): trace where the data comes from. Only constants
      or build-time generated markup are fine. Anything from users, URLs or the database needs sanitising.
- [ ] No server modules imported into client components. No secrets in `NEXT_PUBLIC_*` (only public values like
      the Supabase URL, the anon key, a Sentry DSN, captcha site keys).
- [ ] User-provided URLs (avatars, links) only from allowed hosts and `https:`.
- [ ] Scan the built client bundle for secret patterns after every build, including the bundle inside store builds.

Greps:
```bash
grep -rln "dangerouslySetInnerHTML" src
grep -rhoE "NEXT_PUBLIC_[A-Z0-9_]+" src | sort -u
```

## 4.8 Secrets and repository

- [ ] Secret search over HEAD **and** the full git history including deleted files (`references/secret-scan.md`).
- [ ] Seed and test scripts: no fixed or formula-derived passwords for accounts that exist in production.
      Random passwords, stored only in a gitignored file.
- [ ] CI does not use `pull_request_target` together with checkout of untrusted code or untrusted input in scripts.
- [ ] `.env*` files are gitignored and `git check-ignore -v` confirms it.

## 4.9 Privacy

- [ ] Data export (GDPR Art. 15/20) and account deletion (Art. 17) cover every table with personal data.
      Deletion leaves no personal remains without a legal basis.
- [ ] Special-category data (health, Art. 9) is owner-only and never read through the admin client into other
      contexts (analytics, admin boards, AI prompts) without a separate legal basis.

## What not to report

DoS and rate limits, hardening without a concrete consequence, theoretical races, outdated dependencies,
test files, docs, logs without secrets or personal data, prompt content, client-side checks the database
enforces anyway.

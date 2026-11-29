# Lessons learned: controls that failed in a real audit

These come from a full audit of a production Next.js + Supabase + Capacitor app with social features
and an in-app currency. Each control existed and looked right in review. Each one did not hold.

| Control | Why it did not hold | Rule |
|---|---|---|
| Profile guard trigger | The trigger function was SECURITY DEFINER and checked `current_user`, which is the owner there | In definer functions check `auth.role()` or `auth.uid()` |
| Profile guard trigger | Only `BEFORE UPDATE`, so protected values could be set on INSERT | Guards always cover INSERT and UPDATE |
| Double-credit protection | Idempotency ledger referenced `profiles`, balance referenced `auth.users`. A profile reset deleted the ledger and kept the balance | Balance and ledger on the same parent row |
| Reading profiles | Policy "every signed-in user may read" exposed email and metadata | Profile table owner-only, public fields only through a narrow RPC |
| Groups and events | UPDATE policy without column protection, so members could move rows to another group | Make foreign-key columns immutable |
| Adding participants | Only checked "I am the creator" | Check relationship and blocks when rows are created for others |
| Deep links | Path was not validated | Internal paths only, never a session from a link |
| Google OAuth | Signed `state` without binding to the initiating user | One-time nonce plus completion with the user's JWT |
| Calendar subscriptions | Stored URL was not checked again when fetched | SSRF guard at every fetch |
| Test accounts | Password formula in a seed script | Random passwords, only in a gitignored file |

## Probe pitfalls

- **Silent resets.** A guard that resets a protected value instead of raising returns no error. Checking for
  an error code would report "passed through" every time, or worse, "refused" when it was not. Read the row
  afterwards and compare.
- **Constraint instead of policy.** A write that fails with `23xxx` (not null, foreign key, unique) was let
  through by RLS. The constraint only happened to stop this payload. Treat it as a warning and fix the policy.
- **Schema drift in the probe.** A probe that writes a column that no longer exists gets `PGRST204` or `42703`
  and proves nothing. Keep the probe config in the same commit as the migration.
- **Shared rows.** Tables where members legitimately read each other's rows (group calendars, shared lists) need
  targeted checks with a fixture group the test account is not in, not the generic "no foreign rows" check.
- **Headers only in production builds.** Next.js `headers()` does not apply in `next dev`. Probe a production
  build (`next build && next start`) on its own port and its own build directory so other sessions cannot
  overwrite it.
- **`grep` may be `ugrep`** on some machines and silently return zero matches on long alternations. Use
  `/usr/bin/grep -E` for the secret scan.

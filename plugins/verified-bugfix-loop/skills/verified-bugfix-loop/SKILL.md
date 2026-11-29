---
name: verified-bugfix-loop
description: Evidence-first bug fixing. Reproduce the bug with an objective signal (curl, runtime logs, error tracker, failing test), locate it, apply a minimal fix, and only call it fixed when an independent verifier agent that cannot edit code sees the same repro turn from red to green with no new runtime errors. Stops after two failed attempts instead of thrashing. Use for "fix this bug", "this endpoint returns 500", "CORS fails on mobile", "users report X is broken", "it works locally but not in production", or any bug report where a wrong "fixed" would be costly.
---

# Verified Bug-Fix Loop

## Golden rule

A fix is done only when a reproduction that was **red** before is **green** now, measured with the
**same tool**. "Looks right in the code" is not evidence. Never report "fixed" without ground-truth proof.
The agent that wrote the fix does not judge it. An independent verifier does.

## Ground-truth tools

Use whatever the project has. Typical ones:
- **Hosting logs:** runtime errors and request logs of the current deployment (for example the Vercel MCP
  server: `get_runtime_errors`, `get_runtime_logs`, `get_deployment`, `get_deployment_build_logs`, or the
  equivalent of Netlify, Fly, Render, Cloudflare).
- **Error tracker:** Sentry or similar, the exact event and its stack trace.
- **curl against the running API.** For hybrid mobile apps simulate the webview origin. Capacitor uses
  `capacitor://localhost` on iOS and `http://localhost` or `https://localhost` on Android, depending on config.
  `scripts/cors-check.sh <url> [origin...]` sends the preflight and the real request and prints status and
  CORS headers.
- **A failing automated test** that encodes the bug.
- **The codebase:** read the path from request to handler.

When the proof needs something you cannot reach (a device log, a production dashboard, a user's exact
request), **stop** and say exactly what you need from the user.

## The loop (always in this order)

1. **Reproduce** (mandatory, first). Create an objective, repeatable signal: a curl command, a concrete
   entry in runtime errors or logs, or a failing test. Write it down as a command plus expected versus
   actual. If it cannot be reproduced: **stop**, ask for the missing information, do not guess.
2. **Locate.** Read the code, connect the repro evidence to the code path, state a hypothesis:
   "The bug is X, because the repro shows Y and the code does Z." Do not fix yet.
3. **Fix.** Minimal, local diff to keep the regression surface small. Flag and justify every use of
   privileged clients (service role, admin SDK). When possible, add the repro as an automated test.
4. **Verify** through the `fix-verifier` agent, not by yourself. If the bug is only observable live,
   ask the user for an explicit go before deploying (for example "GO deploy preview"). Hand the verifier
   the exact repro with expected and actual, the affected route or area, and which deployment contains the fix.
   Accept its verdict: only **PASS** counts as fixed. On **FAIL** go back to step 2 with what it reports as still red.
5. **Regression sweep.** The verifier also checks for new runtime errors and re-runs stored repro checks
   for previously fixed routes. Report the result.

## Anti-thrashing

If two fix attempts do not turn the repro green: **stop**. Report your hypotheses and the next
diagnostic steps instead of changing more code blindly.

## Hard rules (unless the user explicitly allows otherwise)

No `git push`. No new dependencies. No changes to `.env` files. No changes to database security rules
or RLS policies. No migrations against production. No deploy without an explicit go. Permission and
premium checks stay server-side.

## Final report (always this format)

**Repro** (command, expected, actual before) · **Root cause** · **Fix** (files, diff summary) ·
**Verification** (verifier verdict and its evidence) · **Regression checked** · **Residual risk**

## Setup in a project

- The `fix-verifier` agent and the `/fixbug` command ship with this plugin.
- Copy `scripts/cors-check.sh` into the repo if the app is called from a webview or another origin.
- Optionally paste the golden rule, the loop and the hard rules into the project's `CLAUDE.md`, so they
  apply even when the skill is not loaded.
- If the verifier should read hosting logs, give it the matching MCP tools in its `tools:` line.

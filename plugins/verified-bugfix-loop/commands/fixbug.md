---
description: Verified bug-fix loop. Reproduce, locate, fix minimally, and let the fix-verifier agent confirm red to green.
argument-hint: <bug description>
---

You are fixing a bug. Follow the verified-bugfix-loop skill strictly, including its hard rules.
No shortcuts, no self-assessment as proof.

Bug description: $ARGUMENTS

Work phase by phase and note the result briefly after each phase.

**1. Reproduce (first, mandatory)**
- Gather the relevant signals in parallel: runtime errors and logs of the current deployment, the error tracker
  event, failing tests.
- If it looks like CORS, API or a mobile webview origin, reproduce with curl: OPTIONS preflight plus the real
  request with the webview `Origin` header, or `scripts/cors-check.sh <url> [origin]`. Show the relevant headers.
- Write the repro down as a concrete command plus expected and actual. No repro possible: STOP and say what you need.

**2. Locate**
- Read the relevant code and follow the path from the request to the handler. State a hypothesis tied to the
  repro evidence. Do not fix yet.

**3. Fix**
- Minimal, local diff. Flag and justify any privileged client use.

**4. Verify (through the verifier, not yourself)**
- Ask me for "GO deploy" before deploying anything.
- After the fix is live, delegate the check to the `fix-verifier` agent. Give it the exact repro with expected and
  actual, the affected route, and where the fix runs. You do not judge the fix yourself.
- Accept its verdict. Only PASS means fixed. On FAIL go back to phase 2 with what it reports as still red.

If two fix attempts do not bring a PASS: STOP and report hypotheses instead of changing more.

Final report: Repro · Root cause · Fix · Verification (verdict plus the verifier's evidence) · Regression · Residual risk.

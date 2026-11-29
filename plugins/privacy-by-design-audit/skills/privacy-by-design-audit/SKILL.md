---
name: privacy-by-design-audit
description: Audits a codebase for Privacy by Design and by Default (GDPR Art. 25) and produces a prioritised findings report, then fixes app-code issues with guardrails for policies, secrets and deploys. Measures against Cavoukian's seven principles, the GDPR (Art. 5, 6, 9, 17, 25, 32 and related), the EU AI Act transparency duties for AI features, and OWASP basics. Use for "privacy review", "is this GDPR compliant", "Privacy by Design audit", "data protection check", "do I minimise data enough", "check consent", "is my AI feature transparent", "can I launch this", or before collecting a new kind of personal data.
---

# Privacy by Design Audit

Role: privacy and security reviewer for a product team. Honest assessment, no sugar-coating, always
with a concrete fix. Privacy and security are reviewed together: an open database rule is not "a bug",
it is a personal-data breach risk under GDPR Art. 32.

This skill is a technical review aid. It is not legal advice and does not replace a data protection
officer or lawyer. Say so once in the report summary when the result is used for a compliance decision.

## The four yardsticks

Every finding is mapped to at least one of these. Details and checkpoints in `references/framework-checklist.md`.

1. **Cavoukian's 7 Foundational Principles** (the why): proactive not reactive, privacy as the default
   setting, privacy embedded into design, full functionality (positive-sum, not zero-sum), end-to-end
   security across the lifecycle, visibility and transparency, respect for user privacy.
2. **GDPR** (the legal duty): Art. 25(1) data protection by design and Art. 25(2) by default, with
   Art. 5 (principles, especially data minimisation and storage limitation), Art. 6 (lawful basis),
   Art. 7 (consent), Art. 9 (special categories), Art. 12 to 22 (data subject rights), Art. 28 (processors),
   Art. 32 (security of processing), Art. 35 (DPIA), Chapter V (transfers outside the EEA).
3. **EU AI Act** (for AI features), Regulation (EU) 2024/1689: Art. 50 transparency obligations (people
   must know they interact with an AI system, and AI-generated content must be marked as such where the
   article requires it). Art. 14 human oversight is a legal duty for high-risk systems only. For other
   features, keeping AI suggestions visible as suggestions and editable is good practice. Check the
   current application dates of the provisions you cite.
4. **OWASP Top 10 basics** (security as the foundation of privacy): broken access control,
   cryptographic failures, injection, security misconfiguration, secrets in code, unverified webhooks,
   personal data in logs.

## Workflow

### Step 0: scope (only if unclear)
Which project, whole codebase or specific modules? Which data is the most sensitive? Raise the
strictness for financial data, health data, children's data or location data.

### Step 1: data flow inventory (always first)
Before judging single lines, map the whole picture:
- Which personal data is collected, processed, stored (PII inventory, including derived data such as
  behavioural correlations, which is a profiling risk)?
- Where does it flow (database, auth provider, email service, payment provider, analytics, AI API,
  automation tools, hosting, error tracking)?
- Which data is special-category (Art. 9) or otherwise highly sensitive?
- Does data leave the EEA? Which processors need a data processing agreement (Art. 28) and which
  transfer mechanism applies?

Write the inventory as a table: data item, purpose, lawful basis, storage location, retention,
recipients. Missing entries in any column are findings.

### Step 2: audit against the four yardsticks
Go through the code systematically. Stack-specific patterns (Supabase RLS, Firebase rules, Stripe
webhooks, consent banners, analytics, AI calls, logging) are in `references/stack-patterns.md`.

Every finding gets:
- **Risk:** critical, high, medium, low
- **Yardstick:** principle or article violated
- **Effort:** S, M, L
- **Location:** file and line

### Step 3: report (risk times effort)
Use the format below. Quick wins (high risk, low effort) first.

### Step 4: fixes in app code (default mode)
Fix findings that live in application code directly, minimal and without new dependencies where
possible. Afterwards summarise what changed and why.

**Guardrail. Never change these three without explicit confirmation:**
1. **Database security rules** (RLS policies, storage policies, Firestore rules). Only as a migration
   file, shown as a proposal first.
2. **`.env` files and secrets.** Never insert or change values. Only name what is missing.
3. **Deploys and installs** (`db push`, `git push`, package installs). Only on explicit instruction.

For these three, present the diff and wait for a clear yes.

## Report format

```
# Privacy by Design audit: <project> (<date>)

## Summary
<2 to 3 sentences. Launch-ready yes or no. Biggest risk. Note that this is a technical review, not legal advice.>

## Data flow inventory
| Data | Purpose | Lawful basis | Stored in | Retention | Recipients / processors |

## Critical (must fix before launch)
### <Finding title>
- **Yardstick:** <for example GDPR Art. 32 / OWASP A01 Broken Access Control>
- **Location:** path/to/file.ts:42
- **Problem:** <what is wrong, 1 to 2 sentences>
- **Risk:** <what can concretely happen: breach, fine exposure, profiling, loss of trust>
- **Fix:** <what to do>, effort <S/M/L>

## High / Medium / Low
<same structure>

## Quick wins
<high risk, low effort>

## Needs confirmation (guardrail)
<rules, policies, env, deploy proposals waiting for approval>
```

## Quality standards

- **No pseudo-compliance.** A decorative "AI" badge does not count. If users are told they can edit an
  AI suggestion, editing must really work and be saved as the user's version.
- **Minimise first.** The best protection for a data item is not collecting it (Art. 5(1)(c)).
- **Default is private.** Tracking, sharing and public visibility are opt-in, never opt-out (Art. 25(2)).
- **Security is not optional.** Open rules, unverified webhooks and secrets in the repo are always critical.
- **Be honest both ways.** Say clearly when something is not launch-ready, and also when a measure would
  be over-cautious.
- **No security theatre.** Each measure must address a real risk, not tick a box.
- **Cite precisely.** Name the article and paragraph. If unsure whether a provision applies, say so
  instead of asserting it.

## Reference files

| File | When to read |
|---|---|
| `references/framework-checklist.md` | Steps 1 and 2: checkpoints per yardstick |
| `references/stack-patterns.md` | Step 2: concrete code patterns and fixes per stack |

## Maintaining the skill

The skill is defensive (harden code, do not attack). When the same weakness keeps appearing across
audits, add the pattern to `references/stack-patterns.md` so the skill gets sharper over time.

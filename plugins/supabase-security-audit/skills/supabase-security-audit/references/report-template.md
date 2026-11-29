# Security audit: <project> (<date>)

**Scope:** <repo, commit, production deploy, what was in and out of scope>
**Method:** live catalog, per-area review, independent verification of every finding, live probe
**Result:** <one or two sentences. Launch-ready yes or no. Biggest risk.>

## Main findings (confidence 8 or higher)

### F1 <short title>
- **Severity:** critical / high / medium / low
- **Confidence:** <1 to 10>
- **Area:** <4.x>
- **Evidence:** `path/to/file.ts:42` or catalog row
- **Problem:** <what is wrong, one or two sentences>
- **Impact:** <what can concretely happen, without step-by-step exploit instructions>
- **Fix:** <what to change, and where>
- **Root cause group:** <id, if several findings share a cause>

## Appendix (confidence below 8, or low severity)

| Id | Title | Severity | Confidence | Note |
|---|---|---|---|---|

## Rejected

| Candidate | Why rejected |
|---|---|

## Verified clean

Areas and controls that were checked and hold, with the evidence used.

## Exploitation check

| Count | Value | Expected |
|---|---|---|

## Fix plan

Ordered list. For apps with installed native builds: client change first, then lock the database,
with an update gate for old builds in between.

## Coverage and limits

What was not tested and why (for example OAuth flows, store receipts, webhook replay with a valid signature).

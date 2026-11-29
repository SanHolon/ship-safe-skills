# ship-safe skills

Claude Code skills for shipping **Supabase + Next.js + Capacitor** apps safely.

They grew out of building and launching a production app with web, Android and iOS clients, social
features and in-app purchases. Every checklist item exists because something went wrong once, or almost did.
The skills are written to be stack-aware but project-neutral, so they work on any app with a similar setup.

| Plugin | What it does |
|---|---|
| [`supabase-security-audit`](plugins/supabase-security-audit) | Read-only security review of the live database catalog (RLS, grants, SECURITY DEFINER functions, triggers, money paths, auth, SSRF, deep links, secrets), independent verification of every finding, and a config-driven live probe that tries every write the database must refuse. |
| [`privacy-by-design-audit`](plugins/privacy-by-design-audit) | Privacy by Design and by Default audit (GDPR Art. 25) against Cavoukian's seven principles, the GDPR, EU AI Act transparency duties and OWASP basics. Data flow inventory, prioritised report, guarded fixes. |
| [`verified-bugfix-loop`](plugins/verified-bugfix-loop) | Evidence-first bug fixing. A fix counts only when an independent `fix-verifier` agent without edit rights sees the repro go from red to green. Ships `/fixbug` and a CORS repro script for webview origins. |
| [`release-test-orchestrator`](plugins/release-test-orchestrator) | Release testing built on a feature manifest. A guard test blocks any page without an e2e spec, features run isolated on fresh servers, a residue check proves cleanup, and runs refuse to touch production. |
| [`app-store-review-prep`](plugins/app-store-review-prep) | iOS submission prep for hybrid apps with in-app purchases: the reviewer rules behind most rejections, build and upload checks, IAP states in App Store Connect, review notes, rejection handling. |

## Install

In Claude Code:

```
/plugin marketplace add SanHolon/ship-safe-skills
/plugin install supabase-security-audit@ship-safe
```

Install only the plugins you need. Each one is independent.

**Without the plugin system**, copy a skill folder into your skills directory:

```bash
git clone https://github.com/SanHolon/ship-safe-skills
cp -r ship-safe-skills/plugins/supabase-security-audit/skills/supabase-security-audit ~/.claude/skills/
```

The same `SKILL.md` folders also work as uploaded skills in the Claude apps.

## Usage

Skills load automatically when your request matches their description. Examples:

- "Run a security audit on this Supabase project before launch."
- "Check this codebase for GDPR Privacy by Design issues."
- `/fixbug the /api/items endpoint returns 500 on Android`
- "Set up a release test so new pages can't ship without e2e tests."
- "Prepare the iOS submission, we sell in-app currency."

## Safety model

These skills are defensive. They are built to harden your own app, not to attack anyone else's.

- Audits are **read-only** by default. Changes to database policies, `.env` files, migrations and deploys are
  always proposed as a diff and wait for your explicit yes.
- The security probe and the release test **refuse to write to production**. They only run against project
  refs you list as staging, or a local stack.
- The probe only uses a dedicated test account. Never point it at real users' accounts.
- Treat audit reports as confidential while findings are open.

The privacy skill is a technical review aid and not legal advice.

## Requirements

- Claude Code (or any client that loads Agent Skills)
- For `probe.mjs` and the release test runner: Node 22.18+ and `@supabase/supabase-js` in your project
- For the release test: Playwright and Vitest

## Contributing

Contributions are welcome, especially new checklist items backed by a real incident, patterns for other stacks
(Firebase, Appwrite, Expo, Flutter), and fixes to the probe. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE)

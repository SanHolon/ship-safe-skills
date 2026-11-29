# Contributing

Thanks for helping make these skills sharper.

## What is most useful

- **A checklist item backed by a real incident.** Describe what went wrong, why the existing control did not catch
  it, and the rule that would have. Leave out anything that identifies the affected project or users.
- **Stack patterns** for setups the skills do not cover yet (Firebase, Appwrite, PocketBase, Expo, Flutter,
  Remix, SvelteKit, Google Play review).
- **Probe improvements**: new check types for `probe.mjs`, with a config example.
- **Corrections**: outdated guideline numbers, legal references or tool names. Please link the source.

## Ground rules

- Defensive only. No exploit code, no instructions for attacking systems you do not own.
- Keep skills project-neutral. No product names, internal hostnames, account emails or keys in examples.
- Cite precisely. Legal and guideline references name the article or section and should be verifiable.
- Keep `SKILL.md` focused. Long checklists and background go into `references/`.

## Structure

```
plugins/<plugin-name>/
  .claude-plugin/plugin.json
  skills/<skill-name>/SKILL.md        # frontmatter: name (matches the folder), description
  skills/<skill-name>/references/     # loaded on demand
  skills/<skill-name>/scripts/        # executable helpers
  agents/  commands/                  # optional
```

Register a new plugin in `.claude-plugin/marketplace.json`.

## Before opening a pull request

```bash
node scripts/validate.mjs
```

It checks every manifest, every `SKILL.md` frontmatter and every script for syntax. CI runs the same check.
If you have Claude Code installed, `claude plugin validate .` runs the official manifest validation too.

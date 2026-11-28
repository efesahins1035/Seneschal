# Contributing to Seneschal

Thanks for your interest. Seneschal is at an early stage and developed mostly by one person, so please open an issue before starting a large change.

## Ground rules

- **Not a feature list.** Seneschal is a general reasoning agent, not a bundle of single-purpose modules. A new ability should be something the mind can use in its own judgment, not a hard-coded flow for one case. Read [SENESCHAL.md](SENESCHAL.md) (Turkish) first.
- **Action limits are not negotiable.** Anything outward-facing goes through the permission gate. Nothing may call the police or emergency services on its own decision. Changes that weaken these limits will not be merged.
- **Keep the core small.** Every line in the system prompt and every tool reaches every model request. Prefer a skill, an MCP server or a narrow code check over a new prompt rule.
- **One PR, one topic.** Don't bundle unrelated fixes.

## Setup

1. Node.js 24.11+ (see `.nvmrc`), Windows recommended.
2. `npm ci`
3. Run a separate test instance so you don't touch your real data:

   ```powershell
   $env:SENESCHAL_DATA = "$env:TEMP\seneschal-dev"; $env:PORT = 7931; npm start
   ```

## Before you open a PR

- `npm test` passes (fake model; no network, no real model).
- New behaviour has a test. Bug fixes come with a test that fails without the fix.
- Behaviour changes that depend on the model's judgment: run the relevant playground scenario (`node scripts/oyun.js`, see [docs/OYUN-ALANI.md](docs/OYUN-ALANI.md)) or `npm run degerlendir` and mention the result.
- Add a line to [CHANGELOG.md](CHANGELOG.md).
- No real people, phone numbers or personal data in tests, scenarios or fixtures.

## Code style

- ES modules, 2 spaces, LF (`.editorconfig`).
- Identifiers and comments are mostly Turkish; keep the surrounding style.
- User-facing text: short, plain, one sentence where possible. The UI does not explain its own mechanics.

## Security issues

Don't open a public issue; see [SECURITY.md](SECURITY.md).

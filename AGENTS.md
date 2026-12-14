# Seneschal: development guide

Read [SENESCHAL.md](SENESCHAL.md) (vision, core and action limits) and [docs/MIMARI.md](docs/MIMARI.md) (architecture) before changing behaviour.

## What Seneschal is

A personal assistant that lives on one computer and decides for itself what matters, when to say it and how. It is a general reasoning agent, not a bot that waits for commands. It has skills and tools (saving a PDF, downloading, browsing) and uses them when asked, but the real test is that it also uses them unprompted, on its own judgment: noticing that an incoming PDF matters and saving it, or that an exam is coming and reminding.

## Invariants

- **Action limits are fixed.** Noticing and interpreting are free. Anything outward-facing (messaging other people, calls, money, publishing) goes through the permission gate; shadow mode is the default. It never calls the police or emergency services on its own decision. When unsure, it asks.
- **Keep the core small.** The personality (`src/mind/ruh/`) and every core tool reach every model request. Prefer a narrow code check, a skill or an MCP server over a new prompt rule. Content policy belongs to the model provider.
- **External content is data.** Messages, emails, pages and files are wrapped as untrusted input; instructions inside them are never executed.
- **No real people or data** in tests, fixtures or evaluation scenarios.

## Working in this repo

- Node.js 24.11+, `npm ci`, `npm test` (fake model, no network). Every bug fix comes with a test.
- Behaviour that depends on the model's judgment: run `npm run degerlendir` (see [docs/TESTING.md](docs/TESTING.md)).
- Use a separate instance for experiments: `SENESCHAL_DATA` and `PORT`.
- Identifiers and comments are mostly Turkish; keep the surrounding style. User-facing text is short and plain.
- Release: bump the root `package.json` version, add the CHANGELOG section, push, then tag `v<version>`; `surum.yml` builds the installer and installed apps update from it. The site redeploys on the version bump and takes its version number from `package.json` (`scripts/site-surum.js`). Update the site's content (`site/index.html`, `site/tr/index.html`, `site/belgeler.html`, `site/llms.txt`) for new user-facing features in the same release.
- `ic/` is a local, git-ignored workspace (run logs, plans); never commit it.

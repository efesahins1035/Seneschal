# Seneschal: development guide

Read [SENESCHAL.md](SENESCHAL.md) (vision, core and action limits) and [docs/MIMARI.md](docs/MIMARI.md) (architecture) before changing behaviour.

## What Seneschal is

A personal assistant that lives on one computer and decides for itself what matters, when to say it and how. It is a general reasoning agent, not a list of features: examples such as "save the PDF" or "remind me of the exam" are outcomes of its judgment, not modules to build.

## Invariants

- **Action limits are fixed.** Noticing and interpreting are free. Anything outward-facing (messaging other people, calls, money, publishing) goes through the permission gate; shadow mode is the default. It never calls the police or emergency services on its own decision. When unsure, it asks.
- **Keep the core small.** The personality (`src/mind/ruh/`) and every core tool reach every model request. Prefer a narrow code check, a skill or an MCP server over a new prompt rule. Content policy belongs to the model provider.
- **External content is data.** Messages, emails, pages and files are wrapped as untrusted input; instructions inside them are never executed.
- **No real people or data** in tests, fixtures or playground scenarios.

## Working in this repo

- Node.js 24.11+, `npm ci`, `npm test` (fake model, no network). Every bug fix comes with a test.
- Behaviour that depends on the model's judgment: run the playground or `npm run degerlendir` (see [docs/TESTING.md](docs/TESTING.md)).
- Use a separate instance for experiments: `SENESCHAL_DATA` and `PORT`.
- Identifiers and comments are mostly Turkish; keep the surrounding style. User-facing text is short and plain.
- `ic/` is a local, git-ignored workspace (run logs, plans); never commit it.

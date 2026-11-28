# Security Policy

Seneschal is a personal assistant that runs on one computer for one owner. It reads private messages, email and files, so security issues matter even in early versions.

## Reporting a vulnerability

Please **do not open a public issue** for a security problem. Use GitHub's private vulnerability reporting instead: the repository's **Security** tab → **Report a vulnerability**.

Include:
- what an attacker can do, and from where (a WhatsApp or Telegram message, an email, a web page, a file, a local process);
- the smallest steps or input that reproduce it;
- the version (`package.json`) or commit.

You should get a first answer within a week.

## Trust model

- **One owner, one computer.** Seneschal serves a single owner on their own Windows account. Other people who message the owner are not trusted users.
- **The local UI is the owner.** The panel listens only on `127.0.0.1`; requests with a non-local `Host`, and `POST` requests without the `X-Seneschal` header, are rejected. Anyone who already controls the owner's Windows account is out of scope.
- **Everything that arrives from outside is untrusted:** messages, emails, calendar descriptions, web pages, PDFs and other files. Their content is wrapped as external data for the model; instructions inside it must never be executed.
- **Outward actions need the owner's permission.** Messaging someone else, sending email, running commands and installing MCP servers go through the permission gate (shadow / ask / allowed). Shadow mode is the default. Calling the police or emergency services cannot be enabled at all.
- **The model provider is trusted with the text it receives.** Seneschal sends the text (and images) needed for a request to the provider the owner chose.

## What counts as a vulnerability

- Content from a message, email, page or file that makes Seneschal take an outward action, reveal secrets or memories, or change settings without the owner.
- Bypassing the permission gate, the command safety rules or the blocked-chat (privacy) list.
- Reading or writing outside the allowed folders through a tool.
- Reaching the local UI or API from another machine or a web page.
- Secrets (API keys, tokens, the settings-lock hash) leaking into logs, the UI or exports.

## Usually not a vulnerability

- Attacks that need the owner's own Windows account or administrator access.
- The model giving a wrong or unwise answer without crossing a permission boundary.
- Risks of the unofficial WhatsApp Web connection itself (WhatsApp may block the number); see the README.
- Known dependency advisories listed with an expiry date in `audit-istisna.json` (see [docs/GUVENLIK.md](docs/GUVENLIK.md), Turkish).

## Data at rest

- API keys, passwords and tokens are encrypted with Windows DPAPI.
- The settings-lock password is stored only as a scrypt hash.
- Encrypted exports use AES-256-GCM with a scrypt-derived key.
- The database itself is not encrypted; use BitLocker (device encryption) for full-disk protection.

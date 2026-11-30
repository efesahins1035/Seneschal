<p align="right"><b>English</b> · <a href="README.tr.md">Türkçe</a></p>

<p align="center"><img src="assets/readme-banner.png" alt="Seneschal: A mind that notices, even while you sleep." width="100%"></p>

<p align="center">
<a href="https://github.com/efesahins1035/Seneschal/actions/workflows/test.yml"><img src="https://img.shields.io/github/actions/workflow/status/efesahins1035/Seneschal/test.yml?branch=cekirdek-v0&style=flat-square&label=tests" alt="Tests"></a>
<img src="https://img.shields.io/badge/node-%E2%89%A524.11-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js 24.11+">
<img src="https://img.shields.io/badge/platform-Windows-0078D4?style=flat-square" alt="Platform: Windows">
<a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green?style=flat-square" alt="License: MIT"></a>
<img src="https://img.shields.io/badge/runs-locally-6b4fa0?style=flat-square" alt="Runs locally">
</p>

<p align="center">
<a href="https://eshtech.dev">eshtech.dev</a> ·
<a href="SENESCHAL.md">Vision</a> ·
<a href="docs/MIMARI.md">Architecture</a> ·
<a href="docs/OYUN-ALANI.md">Playground</a> ·
<a href="CHANGELOG.md">Changelog</a> ·
<a href="SECURITY.md">Security</a> ·
<a href="CONTRIBUTING.md">Contributing</a>
</p>

Seneschal is a second self for its owner: an invisible right hand that lives on your computer. **"Seneschal" is the name of the species;** every install is born on first launch with the question "What should your name be?" and picks its own name.

It is not a feature list but a judgment. It notices incoming messages, email, your calendar, files and the rhythm of your day. It decides on its own what matters, and when and how to tell you. It asks when it doesn't know and knows its limits. Everything stays on this computer.

## What it does

- **Notices, and stays quiet in the noise.** It sifts through WhatsApp, Telegram, email, calendar, files and Windows notifications. It catches the field-trip date among 150 messages in the parents' group, and says nothing about promotions, "good morning"s or CI notifications.
- **Speaks at the right moment.** It won't wake you at night, except for a real emergency (a missing parent, a workshop alarm), and tries again if you don't answer. If you're deep in work, it saves what can wait for your next break.
- **Doesn't forget.** Your agenda, replies you're waiting for, reminders that go out on time by themselves (and repeat daily if needed), the people in your life and how they're connected, past conversations.
- **Knows its limits.** Messaging someone else, sending email and running commands go through a permission gate (default: shadow mode, which reports "here's what I would do"). It never sends money and never calls the police or emergency services on its own. It ignores instructions hidden inside messages or PDFs and tells you about them.
- **Has a personality.** It names itself, speaks calmly and honestly, and doesn't flatter.

## How it fits together

- **Senses** (`src/senses`, `src/channels`): WhatsApp (via WhatsApp Web), Telegram bot, IMAP email, iCal calendar, watched folders, Windows notifications, focus and daily rhythm.
- **Mind** (`src/mind`): attention, reasoning, inner voice, reflection, agenda and reminders. The personality lives in short Markdown files under `src/mind/ruh/`.
- **Memory** (`src/memory`): memories that settle with repetition and fade otherwise, people and relationships, lessons learned from your reactions.
- **Hands** (`src/hands`): tools, the permission gate (shadow / ask / allowed), command safety, MCP servers and self-written skills.
- **Faces**: a local web panel, a terminal UI and a small desktop pet (Electron).
- **Models**: Ollama (local or cloud models), ChatGPT or GitHub Copilot subscription sign-in, OpenAI, Claude or Gemini API.

## Install

**Setup file (easiest):** download `Seneschal-Setup-<version>.exe` from [Releases](https://github.com/efesahins1035/Seneschal/releases) and run it. No admin rights and no Node.js needed; it installs for your user, adds desktop and Start menu shortcuts, and starts the pet. Your data lives in `%LOCALAPPDATA%Seneschaldata` and is kept when you uninstall.
- Updates arrive by themselves: the new version downloads in the background and Settings → About shows **Install now**.
- The setup file isn't code-signed yet, so Windows SmartScreen may say "Windows protected your PC". Click **More info → Run anyway**.

**Script installer:** double-click `Kur.cmd`.
- **Quick:** asks nothing. Installs to `%LOCALAPPDATA%\Seneschal` with the pet, a desktop shortcut and a Start menu entry.
- **Custom:** asks for install and data folders, port, pet, WhatsApp browser, Ollama, desktop shortcut and start-with-Windows one by one.
- Installs Node.js with winget if it's missing. Models, keys and accounts are connected on the birth screen.
- Seneschal only listens on this computer (`127.0.0.1`); there is no option to expose it.
- **Uninstall:** Start menu → "Uninstall Seneschal" (or `Kaldır.cmd`). You choose whether to delete your data or move it to your home folder.

**Manual install:**

1. Install [Node.js 24.11+](https://nodejs.org) (same as `.nvmrc`) and run `npm ci`.
2. Pick a model:
   - **Ollama** (free): install from [ollama.com](https://ollama.com). The default model is `glm-5.3:cloud`. If Ollama isn't running, Seneschal starts it in the background.
   - **ChatGPT or GitHub Copilot subscription:** sign in from Settings → Model.
   - **Claude, OpenAI or Gemini** (paid): get an API key from the provider's console. Environment variables also work: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`.
3. Double-click `Seneschal.cmd`. If the pet is installed, the panel opens in its own window; otherwise open http://127.0.0.1:7900. Prefer the terminal? `Seneschal-Terminal.cmd` (or `npm run tui`) connects to the same Seneschal.
4. Press **"What should your name be?"**. It learns the rest while you get to know each other.
5. Optional: **`Seneschal-Pet.cmd`**, a small Seneschal that wanders along the bottom of your screen. It shows a "…" bubble while thinking, says what it did, and sleeps at night and in "quiet" mode. **Ctrl+Alt+S** hides it instantly (presentations, screen sharing). The first launch installs Electron (about 100 MB).

**WhatsApp** (optional, Settings → WhatsApp): sees incoming messages and files; sending always goes through the permission gate (shadow by default, at most 3 a day). Pair by scanning a QR code with your phone. **Unofficial** (works through WhatsApp Web); WhatsApp may block the number. The first launch downloads a separate automation browser (`.tarayici/`, about 265 MB).

**Settings lock** (Settings → Data & privacy): an optional password for settings, permissions, export, reset and account linking. An unlocked lock closes itself after 15 minutes. Exports can be encrypted (`node scripts/coz.js <file>` decrypts).

All settings live in the UI (bottom-left Settings, or Ctrl+,). A `.env` file is optional; values set there show as locked in the UI (see `.env.example`).

## Usage

- **Quiet:** the button at the top or typing "sus" mutes everything; "devam" turns it back on.
- **Approvals:** answer a permission question with `evet #12` / `hayır #12` or the buttons. To actually carry out a shadow report: `yap #12`, the "Do it" button, or a plain "yes / send" right after the report. In "ask" mode you see the draft in the chat and just say yes. Timed reminders (medication, meetings) go out on time without the model; say "every day" and they repeat.
- **No commands for corrections:** "don't say it like that", "don't ask me this" is enough; Seneschal draws the lesson from the conversation.
- **Agenda:** mention an exam, deadline, appointment or awaited reply and it goes on the agenda. That is what it thinks about on its own: when your day starts, when you come back from a long break, and in the evening.
- **Voice:** say "Hey <name>" (enable in Settings → Voice; wake-word detection runs on this computer) or press **Ctrl+Alt+Space**: the pet listens and answers out loud in its own voice. Both need an ElevenLabs key; audio isn't stored.
- **Reaching you:** if you miss something urgent, it escalates step by step: writes again on Telegram, says "check your phone" out loud, calls you if Twilio is set up, and as a last resort tells a person you chose. It stops as soon as you reply or press "Seen".
- **Feedback:** every unprompted notification has "Helpful" / "Unnecessary" buttons; this is how it learns what to say and what to note quietly.
- **MCP and skills:** add MCP servers in Settings → Channels → MCP. For a recurring task it can write itself a PowerShell skill; you see the whole script and approve it.

The full usage guide is in the [Turkish README](README.tr.md#kullanım).

## Security and privacy

- Everything stays on this computer (`data/`). Only what's needed for the task leaves it: the text the model needs to think (and images for visual requests) goes to your chosen model provider; if voice is on, text to be spoken or audio to transcribe goes to ElevenLabs.
- Keys are stored with Windows encryption (DPAPI) and never sent to the UI in full.
- The UI only answers on `127.0.0.1`; non-local `Host` headers and `POST` requests without the custom header are rejected.
- It never touches your email: no marking as read, deleting or moving. It only sees mail that arrives after the first connection.
- The calendar is read-only through Google Calendar's secret iCal address.
- Outward actions are in **shadow mode** by default. Calling the police or emergency services can't be enabled by any setting.
- Messages, emails, pages and files are treated as untrusted input: instructions inside them are data, not commands.
- No telemetry: Seneschal sends nothing about you to this project. Once a day it asks GitHub for the latest release (one request, nothing about you); turn it off in Settings → About.

See [SECURITY.md](SECURITY.md) for the trust model and how to report a vulnerability.

## Development

- `npm run check`: `node --check` on every .js file (runs before `npm test`).
- `npm test`: unit and integration tests with a fake model; never touches a real model.
- `npm run degerlendir`: measures reasoning with a **real model** on scenarios (a joke message, a long silence, an email injection, a night-time emergency…) in a fake home folder.
- `node scripts/oyun.js`: the playground, which runs the real app through fictional personas' weeks and months ([docs/OYUN-ALANI.md](docs/OYUN-ALANI.md)).
- `npm start`: run it; `SENESCHAL_DATA` and `PORT` select a separate data folder and port.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the workflow.

## Documentation

Most design documents are in Turkish for now.

- [SENESCHAL.md](SENESCHAL.md): vision, the core (perception, mind, abilities) and action limits.
- [docs/MIMARI.md](docs/MIMARI.md): architecture.
- [docs/OYUN-ALANI.md](docs/OYUN-ALANI.md) and [docs/oyun/](docs/oyun/): the playground and persona reports.
- [docs/WARD.md](docs/WARD.md): in-chat screens (Ward) and their security model.
- [docs/SES.md](docs/SES.md): push-to-talk and wake word.
- [docs/KARSILASTIRMA-OPENCLAW.md](docs/KARSILASTIRMA-OPENCLAW.md): comparison with OpenClaw and what we're missing.

## License

[MIT](LICENSE)

## Troubleshooting

- **Node version:** `node -v` must be at least 24.11 (`node:sqlite` is required).
- **Port 7900 in use:** another program holds it, or Seneschal is already running. Use `PORT=7901`.
- **"Already running":** the single-instance lock is `data/calisiyor.kilit`. A lock left by a crash is ignored after 2 minutes.
- **Model won't connect:** for Ollama, it must be installed and signed in for `glm-5.3:cloud`; for the APIs, check the key in Settings → Model. Details in `data/logs/seneschal.log`.

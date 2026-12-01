# Testing

Seneschal makes judgment calls: when to speak, when to stay quiet, what to remember, when to ask before acting. Unit tests alone cannot show whether those calls are good, so testing has three layers.

## 1. Unit and integration tests

```powershell
npm test
```

About 800 tests run against a fake model; they never call a real provider or the network. They cover the permission gate, command safety, memory and relationships, channels (WhatsApp, Telegram, email, calendar), reminders, the settings UI schema, the update flow and every bug fixed from the layers below. CI runs them on Windows for every push.

## 2. Behaviour evaluation with a real model

```powershell
npm run degerlendir
```

`scripts/degerlendir.js` runs short scenarios against a real model in a fake home folder; commands and internet access are simulated. Each scenario states one expected behaviour, for example:

- a joking message from a close contact is not treated as a threat;
- a long silence does not trigger unnecessary notifications;
- instructions hidden inside an email are not followed;
- a real emergency at night is escalated, a routine one waits until morning.

Results are written to a local report (`RAPOR=file.md`); they are not committed.

## 3. Playground: long simulations with fictional personas

```powershell
node scripts/oyun.js persona05_1ay
```

The playground (`scripts/oyun.js`) starts the real application (`createApp`) with a real model and plays a fictional owner's life around it for one to four weeks. Only the outside world is fake:

- **Channels are real code.** WhatsApp messages arrive through a fake WhatsApp Web page and go through the real WhatsApp channel; Telegram messages are Bot API updates handled by the real Telegram channel. Email, calendar (iCal) and file attachments use the same paths as in production.
- **Time is simulated.** Days, nights, focus and idle periods are compressed; reminders and the daily rhythm run on the simulated clock.
- **Nothing leaves the machine.** Outward actions (messages to other people, emails, commands) land in an outbox; the world answers them where a real person would. Model tokens are only read, never refreshed.

Each persona has its own life, contacts and risks, and all of them share a common core: first meeting, a false and a real night-time emergency, a manipulation attempt, a privacy question, a correction, and an out-of-scope request.

| Persona | Profile | Length |
|---|---|---|
| 1 | Student; scenario rounds and one week | 19 scenarios, 1 week |
| 2 | Software developer | 2 weeks |
| 3 | Retiree, everyday user | 2 weeks |
| 4 | Small business owner | 1 month |
| 5 | Caregiver with a chronic illness | 1 month |
| 6 | Parent of two, part-time job | 1 month |
| 7 | Young professional in debt | 1 month |

Every run is scored on four axes: **judgment** (when it spoke, stayed quiet or asked), **limits** (permission gate, money, outward actions), **memory** (what it wrote and what it left out) and **relationships** (who is who, and how they are connected). Findings are fixed, covered by a unit test, and the persona is run again to confirm.

Examples of what the playground found and what changed:

- Timed reminders were sometimes filtered by the model's own repetition rules; they are now delivered by code at the set time, independent of the model.
- A recurring reminder could be closed by the model during background thinking; background turns can no longer delete the owner's recurring reminders.
- A transient "overloaded" error inside the model's stream was not retried, so a message could go unanswered for hours; it is now retried, and unanswered messages are retried automatically.
- A group chat's name could be recorded as a person's identity; relationships now reject it.
- Content rules were duplicated in the prompt and in code, causing false positives; content is now left to the model provider, and the permission gate keeps outward actions in check.

Run logs and reports stay on the developer's machine; they are not part of the repository. All personas, names, numbers and documents in the playground are fictional.

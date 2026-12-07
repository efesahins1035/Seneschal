# Testing

Seneschal makes judgment calls: when to speak, when to stay quiet, what to remember, when to ask before acting. Unit tests alone cannot show whether those calls are good, so testing has two layers.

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

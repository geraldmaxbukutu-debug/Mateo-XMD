# Mateo-XMD

Mateo-XMD **v1.1.0** is a modular WhatsApp bot framework built on the Baileys multi-device library.

## Core capabilities

- QR or pairing-code linking with persistent multi-file authentication.
- Reconnect scheduling with capped exponential backoff and jitter.
- Graceful local socket shutdown without intentionally logging out the linked device.
- Command registry, aliases, cooldowns and command statistics.
- Owner, group-admin and bot-admin permission checks.
- Group utilities: promote, demote, kick, warn, bot-command block/unblock and controlled member announcements.
- Group anti-spam and anti-link moderation hooks.
- JSON, SQLite and MongoDB database adapters.
- Health endpoint, runtime monitoring, structured logs and scheduler.
- English and Nigerian-English localization modules.

## Requirements

- Node.js 20 or newer.
- A WhatsApp account that you are authorized to link.
- Install dependencies with `npm install`.

Start with:

```bash
npm start
```

Run checks and tests:

```bash
npm run check
npm test
```

## Configuration and credentials

Set your owner number and pairing preference in `config.json`. Use a country code without a leading plus sign for the pairing number. The bot stores multi-file authentication under the configured `sessionDir` (default `./session`). Treat that directory as a password: never commit or share it.

For production, use a private server, restrict filesystem access, keep Node.js and dependencies updated, and back up encrypted session material securely. Never publish pairing codes, QR codes, credentials or database dumps.

## Group permissions

Group moderation commands require a group administrator. Actions that change WhatsApp group membership or roles also require the bot account to be a group administrator. Bot-command block/unblock is separate from WhatsApp's native group ban/removal controls.

## Safer automation defaults

The bot ignores status/broadcast traffic, does not process its own outgoing messages, applies command cooldowns, and limits anti-spam warning repetition. Avoid unsolicited bulk messaging, automated group invitations, mass mentions, repeated retries after policy/authentication errors, and any attempt to evade WhatsApp enforcement. No implementation can guarantee an account will not be restricted.

Anti-spam and anti-link behaviour is group-scoped. Review the group feature settings and moderation policy before enabling automatic enforcement.

## Database

Select `database.type` in `config/bot.json`: `json`, `sqlite`, or `mongodb`. Keep database credentials in environment variables or a secret manager; do not commit them.

## Development notes

This project is a bot framework, not a promise that every optional feature (for example, AI responses) is preconfigured. AI requires an explicitly configured provider. Verify group operations and authentication with a test account before deploying to a production group.

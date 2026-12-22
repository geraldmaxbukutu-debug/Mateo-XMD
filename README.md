# Mateo-XMD

Mateo-XMD **v1.2.2** is a modular WhatsApp automation framework built on Baileys 7.2.4.

## Requirements

- Node.js 22 LTS or newer.
- A WhatsApp account you are authorized to link.
- Install dependencies: `npm install`.

The repository includes an `.nvmrc` file set to Node.js 22. With nvm, run `nvm install` and `nvm use` from the project directory.

Run with `npm start`; validate with `npm run check` and `npm test`.

## Configuration (single file)

All bot settings are stored in the root `config.json`. The bot does not read `.env` files or environment variables for configuration. Edit `config.json` for owner numbers, pairing-code login, database credentials, health-server settings, moderation, smart-bot settings, and AI provider credentials.

- Owner numbers: `ownerNumbers` (international format, digits only).
- Pairing login: set `pairingCode` to `true` and `pairingNumber` to your WhatsApp number.
- MongoDB: set `database.type` to `mongodb` and fill `database.mongodb.uri`.
- AI: enable `smartBot.enabled`, set `smartBot.mode` to `ai`, enable `smartBot.ai.enabled`, then fill `smartBot.ai.apiKey`.
- Health server: set `health.enabled` to `true`; keep `health.host` on `127.0.0.1` unless remote access is required. A strong `health.token` is required for non-local binding.

Keep `config.json` private if it contains API keys, database credentials, owner numbers, or health tokens. Do not publish those values in screenshots or share them publicly.

## Baileys 7 upgrade

The project uses Baileys 7.2.4 through dynamic ESM import while keeping the rest of the project in CommonJS. Back up the complete auth/session directory before upgrading and do not delete it during dependency installation. Baileys 7 changes identity handling to support Linked Identity JIDs (LIDs); permission checks consider alternate participant/remote JIDs when WhatsApp supplies them. Baileys 7.2.x handles auth-state migration through its multi-file auth helper.

Baileys 7 no longer sends successful-delivery ACKs, which its maintainers describe as a safer default. Do not add custom ACK-sending behaviour. Review the official migration notes: https://baileys.wiki/migration/v7 and https://baileys.wiki/migration/v7-2-0.

## Storage and health

Choose `json`, `sqlite`, or `mongodb` in `config.json`. JSON writes use atomic replacement and malformed database files are preserved for recovery rather than silently overwritten. MongoDB writes are queued per record, awaited on shutdown, and surfaced through health checks.

The health server is disabled by default. When enabled, it binds to `127.0.0.1` by default. `/health` exposes only a minimal status; detailed `/status` requires `Authorization: Bearer <health.token>`.

## Moderation and responsible operation

Anti-spam and anti-link controls are disabled by default and can be enabled globally or per group. The bot only attempts to delete offending messages when it is a group admin. Avoid unsolicited bulk messaging, repeated mass mentions, automated group invitations, and retry loops after policy/authentication errors. Conservative rate limits and reconnect delays reduce risk but cannot guarantee that WhatsApp will not restrict an account.

Test with a separate account and test group before production use.

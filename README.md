# Mateo-XMD

Mateo-XMD **v1.2.2** is a modular WhatsApp automation framework built on Baileys 7.2.4.

## Requirements

- Node.js 22 LTS or newer.
- A WhatsApp account you are authorized to link.
- Install dependencies: `npm install`.

The repository includes an `.nvmrc` file set to Node.js 22. Run with `npm start`; validate with `npm run check` and `npm test`.

## Configuration (single file)

All settings are stored in the root `config.json`. The bot does not read `.env` files or environment variables for configuration.

### WhatsApp pairing and saved login

- `ownerNumbers` contains the people allowed to use owner-only bot commands. It is **not** the account being paired.
- `botNumber` is the WhatsApp account to link, in international format with digits only (country code included).
- `allowTerminalPairing: true` requests a WhatsApp pairing code and prints it in the terminal. QR codes are not displayed or used by this project.
- `allowTerminalPairing: false` disables terminal pairing and requires an existing saved session. The bot loads it from `sessions/creds.json` and never falls back to QR or pairing.
- Baileys credential updates are saved as they occur. `authRefreshIntervalMs` defaults to `3600000` (one hour) and periodically flushes the current credentials to disk.

Example:

```json
{
  "ownerNumbers": ["2348012345678"],
  "botNumber": "2348098765432",
  "allowTerminalPairing": true,
  "authRefreshIntervalMs": 3600000,
  "sessionDir": "./sessions"
}
```

Keep the complete `sessions/` directory private and backed up. Never commit real session credentials, API keys, database credentials, owner numbers, or health tokens to a public repository.

### Other settings

- MongoDB: set `database.type` to `mongodb` and fill `database.mongodb.uri`.
- AI: enable `smartBot.enabled`, set `smartBot.mode` to `ai`, enable `smartBot.ai.enabled`, then fill `smartBot.ai.apiKey`.
- Health server: set `health.enabled` to `true`; keep `health.host` on `127.0.0.1` unless remote access is required. A strong `health.token` is required for non-local binding.

## Baileys 7

The project uses Baileys 7.2.4 through dynamic ESM import while keeping the rest of the project in CommonJS. Baileys 7 changes identity handling to support Linked Identity JIDs (LIDs); permission checks consider alternate participant/remote JIDs when WhatsApp supplies them. Back up the complete auth directory before upgrading. Review the migration notes: https://baileys.wiki/migration/v7 and https://baileys.wiki/migration/v7-2-0.

## Storage and health

Choose `json`, `sqlite`, or `mongodb` in `config.json`. JSON writes use atomic replacement and malformed database files are preserved for recovery rather than silently overwritten. MongoDB writes are queued per record, awaited on shutdown, and surfaced through health checks.

## Moderation and responsible operation

Anti-spam and anti-link controls are disabled by default and can be enabled globally or per group. Avoid unsolicited bulk messaging, repeated mass mentions, automated group invitations, and retry loops after policy/authentication errors. Conservative rate limits and reconnect delays reduce risk but cannot guarantee that WhatsApp will not restrict an account.

Test with a separate account and test group before production use.

# Mateo-XMD

Mateo-XMD **v1.2.2** is a modular WhatsApp automation framework built on Baileys 7.2.4.

## Requirements

- Node.js 22 LTS or newer.
- A WhatsApp account you are authorized to link.
- Install dependencies: `npm install`.

The repository includes an `.nvmrc` file set to Node.js 22. With nvm, run `nvm install` and `nvm use` from the project directory.

Run with `npm start`; validate with `npm run check` and `npm test`.

## Baileys 7 upgrade

The project uses Baileys 7.2.4 through dynamic ESM import while keeping the rest of the project in CommonJS. Back up the complete auth/session directory before upgrading and do not delete it during dependency installation. Baileys 7 changes identity handling to support Linked Identity JIDs (LIDs); permission checks now consider alternate participant/remote JIDs when WhatsApp supplies them. Baileys 7.2.x handles auth-state migration through its multi-file auth helper.

Baileys 7 no longer sends successful-delivery ACKs, which its maintainers describe as a safer default. Do not add custom ACK-sending behaviour. Review the official migration notes: https://baileys.wiki/migration/v7 and https://baileys.wiki/migration/v7-2-0.

## Configuration and secrets

Keep personal numbers, pairing codes, database credentials, and auth files out of Git. Configure:

| Variable | Purpose |
|---|---|
| `MATEO_OWNER_NUMBERS` | Comma-separated owner numbers, country code included |
| `WHATSAPP_PAIRING_CODE` | Set to `true` to request a pairing code |
| `WHATSAPP_PAIRING_NUMBER` | Number used for pairing |
| `MATEO_SESSION_DIR` | Auth directory |
| `MATEO_PREFIX` | Command prefix |
| `MONGODB_URI` | MongoDB connection URI |
| `MONGODB_DB` | MongoDB database name |
| `MATEO_HEALTH_TOKEN` | Bearer token for detailed status |
| `MATEO_HEALTH_HOST` | Health bind host; defaults to loopback |
| `MATEO_HEALTH_PORT` | Health port |
| `MATEO_SMART_BOT_ENABLED` | Set to `true` to enable smart wake handling |
| `MATEO_SMART_BOT_MODE` | `command` or `ai` |
| `MATEO_AI_ENABLED` | Set to `true` to enable AI replies |
| `OPENAI_API_KEY` | API key for the OpenAI-compatible chat-completions endpoint |
| `OPENAI_MODEL` | Model name; defaults to `gpt-4o-mini` |
| `OPENAI_BASE_URL` | API base URL; defaults to OpenAI |

AI replies only activate when smart mode is enabled, mode is `ai`, and AI is enabled. In AI mode the bot responds only when addressed by its nickname, mentioned, or replied to. A custom AI provider can still be registered with `ai.setProvider()`.

Do not commit `.env`, `session/`, `data/`, database dumps, QR codes, API keys, or pairing codes. If credentials or a pairing code have been exposed, invalidate or rotate them.

## Storage and health

Choose `json`, `sqlite`, or `mongodb` in `config/bot.json`. JSON writes use atomic replacement and malformed database files are preserved for recovery rather than silently overwritten. MongoDB writes are queued per record, awaited on shutdown, and surfaced through health checks.

The health server binds to `127.0.0.1` by default. `/health` exposes only a minimal status; detailed `/status` requires `Authorization: Bearer <MATEO_HEALTH_TOKEN>`. If binding beyond localhost, set a strong token and use a trusted network boundary.

## Moderation and responsible operation

Anti-spam and anti-link controls are disabled by default and can be enabled globally or per group. The bot only attempts to delete offending messages when it is a group admin. Avoid unsolicited bulk messaging, repeated mass mentions, automated group invitations, and retry loops after policy/authentication errors. Conservative rate limits and reconnect delays reduce risk but cannot guarantee that WhatsApp will not restrict an account.

Test with a separate account and test group before production use.

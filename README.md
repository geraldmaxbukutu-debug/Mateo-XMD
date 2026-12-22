# Mateo-XMD

Mateo-XMD **v1.2.0** is a modular WhatsApp automation framework built on Baileys.

## Requirements

- Node.js 20 or newer.
- A WhatsApp account you are authorized to link.
- Install dependencies: `npm install`.

Run the bot with `npm start`. Run local checks with `npm run check` and `npm test`.

## Configuration and secrets

Keep personal numbers, pairing codes, database credentials, and auth files out of Git. Configure these with environment variables:

| Variable | Purpose |
|---|---|
| `MATEO_OWNER_NUMBERS` | Comma-separated owner numbers, country code included |
| `WHATSAPP_PAIRING_CODE` | Set to `true` to request a pairing code |
| `WHATSAPP_PAIRING_NUMBER` | Number used for pairing, country code included |
| `MATEO_SESSION_DIR` | Auth directory |
| `MATEO_PREFIX` | Command prefix |
| `MONGODB_URI` | MongoDB connection URI when MongoDB is selected |
| `MONGODB_DB` | MongoDB database name |
| `MATEO_HEALTH_TOKEN` | Bearer token for the detailed status endpoint |
| `MATEO_HEALTH_HOST` | Health server bind host; defaults to loopback |
| `MATEO_HEALTH_PORT` | Health server port |

Do not commit `.env`, `session/`, `data/`, database dumps, QR codes, or pairing codes. If a credential or pairing code has been exposed, invalidate or rotate it.

## Storage

Select `database.type` as `json`, `sqlite`, or `mongodb` in `config/bot.json`. JSON storage now uses an atomic replacement and preserves malformed database files for recovery rather than silently replacing them with an empty database. MongoDB writes are tracked and awaited during shutdown; failed writes surface in health checks.

## Security and health

The health endpoint binds to `127.0.0.1` by default and exposes only a minimal health result at `/health`. Detailed runtime information at `/status` requires `Authorization: Bearer <MATEO_HEALTH_TOKEN>`. If you bind beyond localhost, configure a strong token and put the endpoint behind a trusted network boundary.

The bot applies group-scoped anti-spam and anti-link settings. Both are disabled by default unless enabled in configuration or for a group. When enabled, offending messages are deleted only when the bot is a group admin; otherwise the bot records a warning but cannot remove the message. Review moderation settings before enabling them in production.

Avoid unsolicited bulk messaging, repeated mass mentions, automated group invitations, and retry loops after policy/authentication failures. Rate limits and conservative reconnects reduce operational risk but cannot guarantee that WhatsApp will not restrict an account.

## Development status

Optional AI responses require an explicitly configured provider. Validate all features with a test account and test group before production deployment.

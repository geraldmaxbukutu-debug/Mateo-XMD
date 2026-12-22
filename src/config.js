'use strict';
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const rootFile = path.join(root, "config.json");
const botFile = path.join(root, "config", "bot.json");

function read(file) {
  if (!fs.existsSync(file)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("expected a JSON object");
    return parsed;
  } catch (error) {
    throw new Error(`Unable to parse ${path.relative(root, file)}: ${error.message}`);
  }
}
const base = read(rootFile);
const bot = read(botFile);
const c = { ...base, ...bot };
const db = c.database || {};
const smart = c.smartBot || {};
const wake = smart.wake || {};
const ai = smart.ai || {};
const envOwners = String(process.env.MATEO_OWNER_NUMBERS || "").split(",").map((value) => value.trim()).filter(Boolean);
const databaseType = String(db.type || "sqlite").toLowerCase();
const sqliteOptions = db.sqlite || { file: "data/mateo.sqlite" };
const jsonOptions = db.json || { file: "data/database.json" };

const smartBot = {
  ...smart,
  enabled: process.env.MATEO_SMART_BOT_ENABLED === undefined ? Boolean(smart.enabled) : process.env.MATEO_SMART_BOT_ENABLED === "true",
  mode: String(process.env.MATEO_SMART_BOT_MODE || smart.mode || "command").toLowerCase(),
  wake: {
    requirePrefixInCommandMode: wake.requirePrefixInCommandMode ?? true,
    allowNickname: wake.allowNickname ?? true,
    allowTag: wake.allowTag ?? true,
    allowReply: wake.allowReply ?? true,
    caseInsensitive: wake.caseInsensitive ?? true,
  },
  ai: {
    ...ai,
    enabled: process.env.MATEO_AI_ENABLED === undefined ? Boolean(ai.enabled) : process.env.MATEO_AI_ENABLED === "true",
    maxPromptLength: Math.min(8000, Math.max(200, Number(ai.maxPromptLength) || 2000)),
    thinkingText: String(ai.thinkingText || "Thinking..."),
    notAvailableText: String(ai.notAvailableText || "That command or feature is not available."),
    model: String(process.env.OPENAI_MODEL || ai.model || "gpt-4o-mini"),
    baseUrl: String(process.env.OPENAI_BASE_URL || ai.baseUrl || "https://api.openai.com/v1"),
    systemPrompt: String(ai.systemPrompt || "You are Mateo-XMD, a concise and helpful WhatsApp assistant. Follow the user's request and keep replies appropriate for a chat."),
  },
};

const config = {
  name: String(c.botName || "Mateo-XMD"),
  version: "1.2.2",
  prefix: String(process.env.MATEO_PREFIX || c.prefix || "."),
  botNickname: String(c.botNickname || c.botName || "Mateo"),
  publicMode: c.publicMode !== false && c.mode !== "private",
  sessionDir: path.resolve(root, String(process.env.MATEO_SESSION_DIR || c.sessionDir || "data/sessions")),
  mediaDir: path.resolve(root, String(process.env.MATEO_MEDIA_DIR || c.mediaDir || "data/media")),
  logLevel: String(process.env.MATEO_LOG_LEVEL || c.logLevel || "info"),
  healthPort: Number(process.env.MATEO_HEALTH_PORT || c.healthPort || 0),
  healthToken: String(process.env.MATEO_HEALTH_TOKEN || c.healthToken || ""),
  healthHost: String(process.env.MATEO_HEALTH_HOST || c.healthHost || "127.0.0.1"),
  ownerNumbers: envOwners.length ? envOwners : (Array.isArray(c.ownerNumbers) ? c.ownerNumbers : []),
  moderation: {
    maxWarnings: Number(c.moderation?.maxWarnings ?? c.moderation?.warningLimit ?? 3),
    antiSpamWindowMs: Number(c.moderation?.antiSpamWindowMs ?? 10000),
    antiSpamLimit: Number(c.moderation?.antiSpamLimit ?? 5),
    antiLink: Boolean(c.moderation?.antiLink ?? false),
    antiSpam: Boolean(c.moderation?.antiSpam ?? false),
  },
  database: {
    type: databaseType,
    sqlite: { ...sqliteOptions, file: path.resolve(root, sqliteOptions.file || "data/mateo.sqlite") },
    json: { ...jsonOptions, file: path.resolve(root, jsonOptions.file || "data/database.json") },
    mongodb: db.mongodb || { uri: "", dbName: "mateo" },
    healthCheckIntervalMs: Number(db.healthCheckIntervalMs ?? 60000),
    autoMigrate: db.autoMigrate !== false,
  },
  smartBot,
  wake: smartBot.wake,
  ai: smartBot.ai,
  pairingCode: String(process.env.WHATSAPP_PAIRING_CODE || c.pairingCode || "").toLowerCase() === "true",
  pairingNumber: String(process.env.WHATSAPP_PAIRING_NUMBER || c.pairingNumber || ""),
};

function validateConfig() {
  const errors = [];
  if (!config.prefix) errors.push("prefix cannot be empty");
  if (config.pairingCode && !config.pairingNumber) errors.push("Set WHATSAPP_PAIRING_NUMBER when pairing-code login is enabled.");
  if (!["127.0.0.1", "::1", "localhost"].includes(config.healthHost) && !config.healthToken) errors.push("A MATEO_HEALTH_TOKEN is required when exposing the health server beyond localhost.");
  if (!["json", "sqlite", "mongodb", "mongo"].includes(config.database.type)) errors.push(`Unsupported database type: ${config.database.type}`);
  if (!["command", "ai"].includes(config.smartBot.mode)) errors.push("MATEO_SMART_BOT_MODE must be 'command' or 'ai'.");
  if (config.smartBot.enabled && config.smartBot.mode === "ai" && config.smartBot.ai.enabled && !process.env.OPENAI_API_KEY) {
    errors.push("OPENAI_API_KEY is required when AI mode is enabled.");
  }
  return errors;
}
function ensureDirectories() {
  const dirs = [config.sessionDir, config.mediaDir];
  if (config.database.type === "sqlite") dirs.push(path.dirname(config.database.sqlite.file));
  if (config.database.type === "json") dirs.push(path.dirname(config.database.json.file));
  for (const dir of dirs) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
}
function loadConfig() {
  const errors = validateConfig();
  if (errors.length) throw new Error(errors.join("; "));
  ensureDirectories();
  return config;
}
module.exports = { ...config, validateConfig, ensureDirectories, loadConfig };

'use strict';
const fs = require("fs");
const path = require("path");
const root = path.resolve(__dirname, "..");
const configFile = path.join(root, "config.json");

function readConfigFile() {
  try {
    const parsed = JSON.parse(fs.readFileSync(configFile, "utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("expected a JSON object");
    }
    return parsed;
  } catch (error) {
    throw new Error(`Unable to parse config.json: ${error.message}`);
  }
}

const source = readConfigFile();
const db = source.database || {};
const smart = source.smartBot || {};
const wake = smart.wake || {};
const ai = smart.ai || {};
const health = source.health || {};
const databaseType = String(db.type || "json").toLowerCase();
const sqliteOptions = db.sqlite || { file: "data/mateo.sqlite" };
const jsonOptions = db.json || { file: "data/database.json" };

const smartBot = {
  ...smart,
  enabled: Boolean(smart.enabled),
  mode: String(smart.mode || "command").toLowerCase(),
  wake: {
    requirePrefixInCommandMode: wake.requirePrefixInCommandMode ?? true,
    allowNickname: wake.allowNickname ?? true,
    allowTag: wake.allowTag ?? true,
    allowReply: wake.allowReply ?? true,
    caseInsensitive: wake.caseInsensitive ?? true,
  },
  ai: {
    ...ai,
    enabled: Boolean(ai.enabled),
    apiKey: String(ai.apiKey || ""),
    maxPromptLength: Math.min(8000, Math.max(200, Number(ai.maxPromptLength) || 2000)),
    thinkingText: String(ai.thinkingText || "Thinking..."),
    notAvailableText: String(ai.notAvailableText || "That command or feature is not available."),
    model: String(ai.model || "gpt-4o-mini"),
    baseUrl: String(ai.baseUrl || "https://api.openai.com/v1"),
    systemPrompt: String(ai.systemPrompt || "You are Mateo-XMD, a concise and helpful WhatsApp assistant. Follow the user's request and keep replies appropriate for a chat."),
  },
};

const config = {
  name: String(source.botName || "Mateo-XMD"),
  version: String(source.version || "1.2.2"),
  prefix: String(source.prefix || "."),
  botNickname: String(source.botNickname || source.botName || "Mateo"),
  publicMode: source.publicMode !== false,
  sessionDir: path.resolve(root, String(source.sessionDir || "./sessions")),
  mediaDir: path.resolve(root, String(source.mediaDir || "./media")),
  logLevel: String(source.logLevel || "info"),
  healthEnabled: Boolean(health.enabled),
  healthPort: Number(health.port || 0),
  healthToken: String(health.token || ""),
  healthHost: String(health.host || "127.0.0.1"),
  ownerNumbers: Array.isArray(source.ownerNumbers) ? source.ownerNumbers : [],
  moderation: {
    maxWarnings: Number(source.moderation?.maxWarnings ?? source.moderation?.warningLimit ?? 3),
    antiSpamWindowMs: Number(source.moderation?.antiSpamWindowMs ?? 10000),
    antiSpamLimit: Number(source.moderation?.antiSpamLimit ?? 5),
    antiLink: Boolean(source.moderation?.antiLink ?? false),
    antiSpam: Boolean(source.moderation?.antiSpam ?? false),
    antiCaps: Boolean(source.moderation?.antiCaps ?? false),
  },
  database: {
    type: databaseType,
    sqlite: { ...sqliteOptions, file: path.resolve(root, sqliteOptions.file || "data/mateo.sqlite") },
    json: { ...jsonOptions, file: path.resolve(root, jsonOptions.file || "data/database.json") },
    mongodb: db.mongodb || { uri: "", dbName: "mateo", collectionPrefix: "mateo_" },
    healthCheckIntervalMs: Number(db.healthCheckIntervalMs ?? 60000),
    autoMigrate: db.autoMigrate !== false,
  },
  smartBot,
  wake: smartBot.wake,
  ai: smartBot.ai,
  allowTerminalPairing: source.allowTerminalPairing === true,
  botNumber: String(source.botNumber || "").replace(/\D/g, ""),
  authRefreshIntervalMs: Number(source.authRefreshIntervalMs ?? 3600000),
};

function validateConfig() {
  const errors = [];
  if (!config.prefix) errors.push("prefix cannot be empty");
  if (config.allowTerminalPairing && !/^[0-9]{8,15}$/.test(config.botNumber)) errors.push("Set botNumber in international digits-only format (8-15 digits) when allowTerminalPairing is true.");
  if (!Number.isFinite(config.authRefreshIntervalMs) || config.authRefreshIntervalMs < 60000) errors.push("authRefreshIntervalMs must be at least 60000 milliseconds.");
  if (config.healthEnabled && !["127.0.0.1", "::1", "localhost"].includes(config.healthHost) && !config.healthToken) {
    errors.push("A health.token is required when exposing the health server beyond localhost.");
  }
  if (![ "json", "sqlite", "mongodb", "mongo" ].includes(config.database.type)) errors.push(`Unsupported database type: ${config.database.type}`);
  if (!["command", "ai"].includes(config.smartBot.mode)) errors.push("smartBot.mode must be 'command' or 'ai'.");
  if (config.database.type === "mongodb" && !config.database.mongodb.uri) errors.push("Set database.mongodb.uri in config.json.");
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

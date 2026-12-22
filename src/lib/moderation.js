'use strict';
const db = require("./database");
const config = require("../config");

function normalizeId(id) { return String(id || "").trim(); }

function ensureUser(id) {
  const clean = normalizeId(id);
  if (!clean) return null;
  return db.getUser(clean) || db.upsertUser(clean, { warnings: 0, banned: false, role: "member" });
}

function ensureGroup(jid) {
  const clean = normalizeId(jid);
  if (!clean) return null;
  const existing = db.getGroup(clean);
  if (existing) return existing;
  return db.upsertGroup(clean, {
    features: {
      antiSpam: Boolean(config.moderation?.antiSpam),
      antiLink: Boolean(config.moderation?.antiLink),
      antiMention: false,
    },
    settings: {},
  });
}

function isBanned(id) {
  const user = id ? db.getUser(normalizeId(id)) : null;
  return Boolean(user?.banned);
}

function getGroupFeature(jid, key, fallback) {
  const defaults = {
    antiSpam: Boolean(config.moderation?.antiSpam),
    antiLink: Boolean(config.moderation?.antiLink),
    antiMention: false,
  };
  const group = ensureGroup(jid);
  if (!group) return fallback ?? defaults[key] ?? false;
  const value = group.features?.[key];
  return value ?? fallback ?? defaults[key] ?? false;
}

function setGroupFeature(jid, key, value) {
  const allowed = new Set(["antiSpam", "antiLink", "antiMention"]);
  if (!allowed.has(key)) throw new Error(`Unsupported moderation feature: ${key}`);
  const group = ensureGroup(jid);
  if (!group) return false;
  group.features = { ...(group.features || {}), [key]: Boolean(value) };
  db.upsertGroup(jid, group);
  return true;
}

function warnUser(id, reason = "", limit = config.moderation?.maxWarnings || 3) {
  const user = ensureUser(id);
  const threshold = Math.max(1, Number(limit) || 3);
  if (!user) return { warnings: 0, banned: false, limit: threshold, reason, reachedLimit: false };
  user.warnings = Math.max(0, Number(user.warnings) || 0) + 1;
  user.reason = String(reason || "").slice(0, 240);
  user.banned = user.warnings >= threshold;
  db.upsertUser(id, user);
  return { warnings: user.warnings, banned: user.banned, limit: threshold, reason: user.reason, reachedLimit: user.banned };
}

function banUser(id, reason = "") {
  const user = ensureUser(id);
  if (!user) return { success: false, reason };
  user.banned = true;
  user.reason = String(reason || "blocked by moderation").slice(0, 240);
  db.upsertUser(id, user);
  return { success: true, reason: user.reason };
}

function unbanUser(id) {
  const user = ensureUser(id);
  if (!user) return false;
  user.banned = false;
  user.warnings = 0;
  user.reason = "";
  db.upsertUser(id, user);
  return true;
}

function getUserWarnings(id) {
  const user = ensureUser(id);
  return user ? Number(user.warnings || 0) : 0;
}

module.exports = { ensureUser, ensureGroup, isBanned, getGroupFeature, setGroupFeature, warnUser, banUser, unbanUser, getUserWarnings };

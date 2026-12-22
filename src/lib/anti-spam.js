'use strict';
const config = require("../config");
const { getGroupFeature, warnUser } = require("./moderation");

const buckets = new Map();
const warningCooldowns = new Map();
const MAX_TRACKED_KEYS = 10000;
let lastPruneAt = 0;

function getBucketKey(sender, jid) { return `${String(jid || "unknown")}::${String(sender || "unknown")}`; }

function prune(now, windowMs) {
  if (now - lastPruneAt < 60000 && buckets.size < MAX_TRACKED_KEYS) return;
  lastPruneAt = now;
  for (const [key, timestamps] of buckets) {
    const recent = timestamps.filter((timestamp) => now - timestamp < windowMs);
    if (recent.length) buckets.set(key, recent);
    else buckets.delete(key);
  }
  for (const [key, timestamp] of warningCooldowns) {
    if (now - timestamp > 120000) warningCooldowns.delete(key);
  }
  while (buckets.size > MAX_TRACKED_KEYS) buckets.delete(buckets.keys().next().value);
}

function inspect({ jid, sender, text = "" } = {}) {
  const groupJid = String(jid || "");
  const user = String(sender || "");
  if (!groupJid || !user) return { allowed: true, reason: "missing_context" };
  if (!getGroupFeature(groupJid, "antiSpam")) return { allowed: true, reason: "feature_disabled" };

  const windowMs = Math.max(1000, Number(config.moderation.antiSpamWindowMs) || 10000);
  const limit = Math.max(2, Number(config.moderation.antiSpamLimit) || 5);
  const now = Date.now();
  prune(now, windowMs);
  if (String(text || "").length > 5000) return recordViolation(user, groupJid, "oversized_message", now);

  const key = getBucketKey(user, groupJid);
  const recent = (buckets.get(key) || []).filter((timestamp) => now - timestamp < windowMs);
  recent.push(now);
  buckets.set(key, recent);
  if (recent.length > limit) return recordViolation(user, groupJid, "message_flood", now);
  return { allowed: true, reason: "ok", count: recent.length };
}

function recordViolation(user, groupJid, reason, now = Date.now()) {
  const key = getBucketKey(user, groupJid);
  const lastWarning = warningCooldowns.get(key) || 0;
  if (now - lastWarning >= 60000) {
    warningCooldowns.set(key, now);
    warnUser(user, reason, config.moderation.maxWarnings);
  }
  return { allowed: false, reason, action: "delete_if_bot_admin" };
}

function reset() { buckets.clear(); warningCooldowns.clear(); lastPruneAt = 0; }
module.exports = { inspect, reset };

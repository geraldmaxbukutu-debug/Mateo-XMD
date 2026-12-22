'use strict';
const config = require("../config");
const { getGroupFeature, warnUser } = require("./moderation");

const buckets = new Map();
const warningCooldowns = new Map();
const MAX_TRACKED_KEYS = 10000;

function getBucketKey(sender, jid) {
  return `${String(jid || "unknown")}::${String(sender || "unknown")}`;
}

function inspect({ jid, sender, text = "" } = {}) {
  const groupJid = String(jid || "");
  const user = String(sender || "");
  if (!groupJid || !user) return { allowed: true, reason: "missing_context" };
  if (!getGroupFeature(groupJid, "antiSpam")) return { allowed: true, reason: "feature_disabled" };

  const windowMs = Math.max(1000, Number(config.moderation.antiSpamWindowMs) || 10000);
  const limit = Math.max(2, Number(config.moderation.antiSpamLimit) || 5);
  const payload = String(text || "");
  if (payload.length > 5000) return recordViolation(user, groupJid, "oversized_message");

  const now = Date.now();
  const key = getBucketKey(user, groupJid);
  const recent = (buckets.get(key) || []).filter((timestamp) => now - timestamp < windowMs);
  recent.push(now);
  buckets.set(key, recent);

  if (buckets.size > MAX_TRACKED_KEYS) {
    for (const [bucketKey, timestamps] of buckets) {
      if (!timestamps.length || now - timestamps[timestamps.length - 1] > windowMs) buckets.delete(bucketKey);
      if (buckets.size <= MAX_TRACKED_KEYS * 0.8) break;
    }
  }
  if (recent.length > limit) return recordViolation(user, groupJid, "message_flood");
  return { allowed: true, reason: "ok", count: recent.length };
}

function recordViolation(user, groupJid, reason) {
  const key = getBucketKey(user, groupJid);
  const now = Date.now();
  const lastWarning = warningCooldowns.get(key) || 0;
  if (now - lastWarning >= 60000) {
    warningCooldowns.set(key, now);
    warnUser(user, reason, config.moderation.maxWarnings);
  }
  return { allowed: false, reason, action: "warn" };
}

function reset() { buckets.clear(); warningCooldowns.clear(); }
module.exports = { inspect, reset };

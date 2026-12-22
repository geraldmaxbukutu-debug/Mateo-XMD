'use strict';
const { getGroupFeature, warnUser } = require("./moderation");

const buckets = new Map();
const warningCooldowns = new Map();
const WINDOW_MS = 10000;
const MESSAGE_LIMIT = 5;
const WARNING_COOLDOWN_MS = 30000;
const MAX_TRACKED_KEYS = 10000;

function getBucketKey(sender, jid) {
  return `${String(jid || "unknown")}::${String(sender || "unknown")}`;
}

function inspect({ jid, sender, text = "" } = {}) {
  const groupJid = String(jid || "");
  const user = String(sender || "");
  if (!groupJid || !user) return { allowed: true, reason: "missing_context" };
  if (!getGroupFeature(groupJid, "antiSpam", true)) return { allowed: true, reason: "feature_disabled" };

  const payload = String(text || "");
  if (payload.length > 3000) {
    return recordViolation(user, groupJid, "oversized_message");
  }

  const now = Date.now();
  const key = getBucketKey(user, groupJid);
  const recent = (buckets.get(key) || []).filter((timestamp) => now - timestamp < WINDOW_MS);
  recent.push(now);
  buckets.set(key, recent);

  if (buckets.size > MAX_TRACKED_KEYS) {
    for (const [bucketKey, timestamps] of buckets) {
      if (!timestamps.length || now - timestamps[timestamps.length - 1] > WINDOW_MS) buckets.delete(bucketKey);
      if (buckets.size <= MAX_TRACKED_KEYS * 0.8) break;
    }
  }

  if (recent.length > MESSAGE_LIMIT) return recordViolation(user, groupJid, "message_flood");
  return { allowed: true, reason: "ok", count: recent.length };
}

function recordViolation(user, groupJid, reason) {
  const key = getBucketKey(user, groupJid);
  const now = Date.now();
  const lastWarning = warningCooldowns.get(key) || 0;
  if (now - lastWarning >= WARNING_COOLDOWN_MS) {
    warningCooldowns.set(key, now);
    warnUser(user, reason, 3);
  }
  return { allowed: false, reason, action: "warn" };
}

function reset() {
  buckets.clear();
  warningCooldowns.clear();
}

module.exports = { inspect, reset };

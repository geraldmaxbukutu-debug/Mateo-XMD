'use strict';
const { getGroupFeature, warnUser } = require("./moderation");
const config = require("../config");

function inspect({ jid, sender, text = "" } = {}) {
  const groupJid = String(jid || "");
  const user = String(sender || "");
  const raw = String(text || "");
  if (!groupJid || !user) return { allowed: true, reason: "missing_context" };
  if (!getGroupFeature(groupJid, "antiLink")) return { allowed: true, reason: "feature_disabled" };

  const linkPattern = /(?:https?:\/\/|www\.|chat\.whatsapp\.com|wa\.me\/)/i;
  if (linkPattern.test(raw)) {
    const warning = warnUser(user, "shared external link", config.moderation.maxWarnings);
    return { allowed: false, violation: "external_link_detected", reason: "external_link_detected", action: "delete_if_admin", warning };
  }
  return { allowed: true, reason: "ok" };
}
module.exports = { inspect };

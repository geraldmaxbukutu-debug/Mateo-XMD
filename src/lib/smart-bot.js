'use strict';
const config = require("../config");
function normalize(value) { return String(value || "").trim().replace(/\s+/g, " "); }
function stripPrefix(text) {
  const value = normalize(text);
  return value.startsWith(config.prefix) ? normalize(value.slice(config.prefix.length)) : value;
}
function sameAddress(left, right) {
  if (!left || !right) return false;
  if (String(left) === String(right)) return true;
  if (String(left).endsWith("@lid") || String(right).endsWith("@lid")) return false;
  return String(left).split("@")[0].split(":")[0] === String(right).split("@")[0].split(":")[0];
}
function isMentioned(context) {
  const botIds = [context?.botJid, context?.botJidAlt].filter(Boolean);
  return Boolean(context?.mentionedJids?.some((mentioned) => botIds.some((botId) => sameAddress(mentioned, botId))));
}
function isReply(context) {
  const quoted = context?.quotedKey;
  const botIds = [context?.botJid, context?.botJidAlt].filter(Boolean);
  return Boolean(quoted && [quoted.participant, quoted.participantAlt].some((id) => botIds.some((botId) => sameAddress(id, botId))));
}
function startsWithNickname(text) {
  const name = normalize(config.botNickname);
  const value = normalize(text);
  if (!name) return false;
  return config.smartBot.wake.caseInsensitive ? value.toLowerCase().startsWith(name.toLowerCase()) : value.startsWith(name);
}
function isBotDirected(context) {
  const text = normalize(context?.text);
  if (!text) return false;
  if (text.startsWith(config.prefix)) return true;
  if (config.smartBot.mode !== "ai") return false;
  return (config.smartBot.wake.allowNickname && startsWithNickname(text))
    || (config.smartBot.wake.allowTag && isMentioned(context))
    || (config.smartBot.wake.allowReply && isReply(context));
}
function wake(context) {
  const text = normalize(context.text);
  if (!text) return { active: false, text };
  if (text.startsWith(config.prefix)) return { active: true, text: stripPrefix(text), reason: "prefix" };
  if (!config.smartBot.enabled) return { active: false, text, reason: "smart-disabled" };
  if (config.smartBot.mode === "command") {
    return { active: !config.smartBot.wake.requirePrefixInCommandMode, text, reason: "command-mode" };
  }
  const byName = config.smartBot.wake.allowNickname && startsWithNickname(text);
  const byTag = config.smartBot.wake.allowTag && isMentioned(context);
  const byReply = config.smartBot.wake.allowReply && isReply(context);
  if (!byName && !byTag && !byReply) return { active: false, text, reason: "not-addressed" };
  let cleaned = text;
  if (byName) cleaned = normalize(cleaned.slice(normalize(config.botNickname).length));
  cleaned = cleaned.replace(/^[:,\-]\s*/, "");
  return { active: true, text: normalize(cleaned), reason: byReply ? "reply" : byTag ? "tag" : "nickname" };
}
function looksLikeCommand(text) {
  const value = normalize(text);
  if (!value) return false;
  const candidate = value.startsWith(config.prefix) ? value.slice(config.prefix.length) : value;
  const first = candidate.split(/\s+/)[0].toLowerCase();
  return /^[a-z0-9_-]{1,40}$/.test(first)
    && (["menu", "help", "ping", "start", "stop", "owner", "group", "settings", "stats", "info", "about", "sticker", "tagall"].includes(first) || value.startsWith(config.prefix));
}
function commandCandidate(text) {
  const words = stripPrefix(text).split(/\s+/).filter(Boolean);
  return { command: (words.shift() || "").toLowerCase(), args: words, rawArgs: words.join(" ") };
}
function classify(text) {
  const value = normalize(text);
  if (!value) return "empty";
  if (looksLikeCommand(value)) return "command";
  if (/[?؟]$/.test(value) || /^(who|what|why|when|where|how|can|could|would|is|are|do|does|did|will|should|explain|tell me)\b/i.test(value)) return "question";
  return "chat";
}
module.exports = { wake, isBotDirected, looksLikeCommand, commandCandidate, classify, normalize };

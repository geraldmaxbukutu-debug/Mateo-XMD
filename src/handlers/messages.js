'use strict';
const { dispatch } = require("./commands");
const helpers = require("../lib/helpers");
const db = require("../lib/database");
const { markMessage } = require("../lib/state");
const { ensureUser, isBanned } = require("../lib/moderation");
const { recordMessage } = require("../lib/statistics");
const { inspect: inspectSpam } = require("../lib/anti-spam");
const { inspect: inspectModeration } = require("../lib/auto-moderation");
const { emit } = require("../lib/event-bus");
const smart = require("../lib/smart-response");
const { getPermissionContext } = require("../lib/permissions");
const { getGroupMetadata } = require("./groups");
const { warn } = require("../lib/logger");

async function removeViolationMessage(sock, message, jid) {
  try {
    const metadata = await getGroupMetadata(sock, jid);
    const permissions = getPermissionContext(
      { sender: "", jid, isGroup: true },
      { participants: metadata?.participants || [], botJid: sock?.user?.id || "" }
    );
    if (!permissions.isBotAdmin) return false;
    await sock.sendMessage(jid, { delete: message.key });
    return true;
  } catch (error) {
    warn("Unable to remove moderated message:", error?.message || error);
    return false;
  }
}

async function handleMessage(sock, message) {
  if (!message?.message || message.key?.fromMe) return;
  const jid = message.key?.remoteJid || "";
  if (!jid || jid === "status@broadcast" || jid.endsWith("@broadcast")) return;

  const sender = helpers.getSender(message);
  if (!sender || (sender === jid && jid.endsWith("@g.us"))) return;
  markMessage();
  const text = helpers.extractText(message);
  const group = helpers.isGroupMessage(message);

  ensureUser(sender);
  db.upsertUser(sender, { lastSeen: Date.now() });
  if (group) db.upsertGroup(jid, { lastActivity: Date.now() });
  recordMessage({ sender, jid, isGroup: group, type: helpers.getMessageType(message) });
  if (isBanned(sender)) return;

  if (group) {
    const spam = inspectSpam({ jid, sender, text });
    if (!spam.allowed) {
      await removeViolationMessage(sock, message, jid);
      await emit("moderation", { sock, message, type: "spam", result: spam });
      return;
    }
    const moderation = inspectModeration({ jid, sender, text });
    if (moderation.violation || moderation.allowed === false) {
      await removeViolationMessage(sock, message, jid);
      await emit("moderation", { sock, message, type: moderation.violation || moderation.reason || "policy", result: moderation });
      return;
    }
  }

  await emit("message", { sock, message });
  const smartResult = await smart.handle(sock, message);
  if (smartResult.handled) {
    if (smartResult.type === "command") await emit("command", { sock, message, command: smartResult.command });
    return;
  }
  const result = await dispatch(sock, message);
  if (result.handled) await emit("command", { sock, message, command: result.command });
}
module.exports = { handleMessage, removeViolationMessage };

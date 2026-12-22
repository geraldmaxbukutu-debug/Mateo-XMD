'use strict';
const config = require("../config");
function getSender(message) {
  return message?.key?.participant || message?.key?.participantAlt || message?.participant || message?.key?.remoteJid || "";
}
function getSenderAlt(message) {
  return message?.key?.participantAlt || message?.key?.remoteJidAlt || "";
}
function isGroupMessage(message) { return String(message?.key?.remoteJid || "").endsWith("@g.us"); }
function isOwner(message) {
  return [getSender(message), getSenderAlt(message)].filter(Boolean).some((sender) => {
    const jid = String(sender);
    if (jid.endsWith("@lid")) return false;
    const number = jid.split("@")[0].split(":")[0].replace(/\D/g, "");
    return (config.ownerNumbers || []).some((owner) => String(owner).replace(/\D/g, "") === number);
  });
}
function unwrap(message) {
  let content = message?.message || {};
  for (;;) {
    const nested = content.ephemeralMessage?.message || content.viewOnceMessage?.message
      || content.viewOnceMessageV2?.message || content.documentWithCaptionMessage?.message;
    if (!nested) break;
    content = nested;
  }
  return content;
}
function extractText(message) {
  const content = unwrap(message);
  return content.conversation || content.extendedTextMessage?.text || content.imageMessage?.caption
    || content.videoMessage?.caption || content.documentMessage?.caption || "";
}
function getMessageType(message) {
  const key = Object.keys(unwrap(message))[0];
  return key?.replace("Message", "") || "unknown";
}
function getQuotedMessage(message) { return unwrap(message).extendedTextMessage?.contextInfo?.quotedMessage || null; }
function getQuotedKey(message) {
  const context = unwrap(message).extendedTextMessage?.contextInfo;
  if (!context?.stanzaId) return null;
  return {
    remoteJid: context.remoteJid || message?.key?.remoteJid,
    id: context.stanzaId,
    participant: context.participant,
    participantAlt: context.participantAlt,
    fromMe: Boolean(context.fromMe),
  };
}
function getMentionedJids(message) { return unwrap(message).extendedTextMessage?.contextInfo?.mentionedJid || []; }
module.exports = { getSender, getSenderAlt, isGroupMessage, isOwner, extractText, getMessageType, getQuotedMessage, getQuotedKey, getMentionedJids };

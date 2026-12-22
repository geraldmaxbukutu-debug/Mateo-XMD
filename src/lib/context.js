'use strict';
const helpers = require("./helpers");
const { isBanned } = require("./moderation");

function buildContext(message) {
  const sender = helpers.getSender(message);
  return {
    message,
    jid: message?.key?.remoteJid || "",
    sender,
    senderAlt: helpers.getSenderAlt(message),
    isGroup: helpers.isGroupMessage(message),
    isOwner: helpers.isOwner(message),
    type: helpers.getMessageType(message),
    text: helpers.extractText(message),
    quotedMessage: helpers.getQuotedMessage(message),
    quotedKey: helpers.getQuotedKey(message),
    mentionedJids: helpers.getMentionedJids(message),
    messageId: message?.key?.id || null,
    fromMe: Boolean(message?.key?.fromMe),
    banned: isBanned(sender),
  };
}
module.exports = { buildContext };

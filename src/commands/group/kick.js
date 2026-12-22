module.exports = {
  name: "kick",
  aliases: ["remove"],
  category: "group",
  description: "Remove a member from the group.",
  groupOnly: true,
  adminOnly: true,
  botAdminOnly: true,
  async execute({ sock, message, context }) {
    const jid = context.jid;
    const target = context.quotedKey?.participant || context.quotedKey?.participantAlt || context.mentionedJids?.[0];
    if (!target) {
      await sock.sendMessage(jid, { text: "Reply to or mention the member you want to remove." }, { quoted: message });
      return;
    }
    if (target === sock?.user?.id) {
      await sock.sendMessage(jid, { text: "I cannot remove myself with this command." }, { quoted: message });
      return;
    }
    try {
      await sock.groupParticipantsUpdate(jid, [target], "remove");
      await sock.sendMessage(jid, { text: "Member removed." }, { quoted: message });
    } catch (error) {
      await sock.sendMessage(jid, { text: `Removal failed: ${error.message || "unknown error"}` }, { quoted: message });
    }
  },
};

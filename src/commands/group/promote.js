module.exports = {
  name: "promote",
  aliases: ["admin"],
  category: "group",
  description: "Promote a group member to admin.",
  groupOnly: true,
  adminOnly: true,
  botAdminOnly: true,
  async execute({ sock, message, context }) {
    const jid = context.jid;
    const target = context.quotedKey?.participant || context.quotedKey?.participantAlt || context.mentionedJids?.[0];
    if (!target) {
      await sock.sendMessage(jid, { text: "Reply to or mention the member you want to promote." }, { quoted: message });
      return;
    }
    try {
      await sock.groupParticipantsUpdate(jid, [target], "promote");
      await sock.sendMessage(jid, { text: "Member promoted to admin." }, { quoted: message });
    } catch (error) {
      await sock.sendMessage(jid, { text: `Promotion failed: ${error.message || "unknown error"}` }, { quoted: message });
    }
  },
};

module.exports = {
  name: "demote",
  aliases: ["deadmin"],
  category: "group",
  description: "Remove admin privileges from a group member.",
  groupOnly: true,
  adminOnly: true,
  botAdminOnly: true,
  async execute({ sock, message, context }) {
    const jid = context.jid;
    const target = context.quotedKey?.participant || context.quotedKey?.participantAlt || context.mentionedJids?.[0];
    if (!target) {
      await sock.sendMessage(jid, { text: "Reply to or mention the admin you want to demote." }, { quoted: message });
      return;
    }
    try {
      await sock.groupParticipantsUpdate(jid, [target], "demote");
      await sock.sendMessage(jid, { text: "Member demoted." }, { quoted: message });
    } catch (error) {
      await sock.sendMessage(jid, { text: `Demotion failed: ${error.message || "unknown error"}` }, { quoted: message });
    }
  },
};

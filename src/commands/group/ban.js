const { banUser } = require("../../lib/moderation");

module.exports = {
  name: "ban",
  aliases: ["block"],
  category: "group",
  description: "Block a user from using bot commands.",
  groupOnly: true,
  adminOnly: true,
  async execute({ sock, message, context }) {
    const jid = context.jid;
    const target = context.quotedKey?.participant || context.quotedKey?.participantAlt || context.mentionedJids?.[0];
    if (!target) {
      await sock.sendMessage(jid, { text: "Reply to or mention the user you want to block from bot commands." }, { quoted: message });
      return;
    }
    if (target === sock?.user?.id) {
      await sock.sendMessage(jid, { text: "I cannot block myself." }, { quoted: message });
      return;
    }
    const result = banUser(target, "blocked by group admin");
    await sock.sendMessage(jid, { text: result.success ? "User blocked from bot commands." : "Ban failed." }, { quoted: message });
  },
};

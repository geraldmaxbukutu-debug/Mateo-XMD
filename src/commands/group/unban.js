const { unbanUser } = require("../../lib/moderation");

module.exports = {
  name: "unban",
  aliases: ["unblock"],
  category: "group",
  description: "Restore a user's access to bot commands.",
  groupOnly: true,
  adminOnly: true,
  async execute({ sock, message, context }) {
    const jid = context.jid;
    const target = context.quotedKey?.participant || context.quotedKey?.participantAlt || context.mentionedJids?.[0];
    if (!target) {
      await sock.sendMessage(jid, { text: "Reply to or mention the user you want to unblock." }, { quoted: message });
      return;
    }
    const ok = unbanUser(target);
    await sock.sendMessage(jid, { text: ok ? "User unblocked from bot commands." : "User was not found." }, { quoted: message });
  },
};

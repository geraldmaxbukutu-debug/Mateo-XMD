const { warnUser } = require("../../lib/moderation");

module.exports = {
  name: "warn",
  aliases: ["warning"],
  category: "group",
  description: "Warn a member for violating group rules.",
  groupOnly: true,
  adminOnly: true,
  async execute({ sock, message, context }) {
    const jid = context.jid;
    const target = context.quotedKey?.participant || context.quotedKey?.participantAlt || context.mentionedJids?.[0];
    if (!target) {
      await sock.sendMessage(jid, { text: "Reply to or mention the member you want to warn." }, { quoted: message });
      return;
    }
    const result = warnUser(target, "manual warning", 3);
    await sock.sendMessage(jid, {
      text: `@ ${target.split("@")[0]} has ${result.warnings}/${result.limit} warning(s).`,
      mentions: [target],
    }, { quoted: message });
  },
};

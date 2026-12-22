module.exports = {
  name: "tagall",
  aliases: ["everyone", "all"],
  category: "group",
  description: "Mention group members (admin only).",
  groupOnly: true,
  adminOnly: true,
  cooldown: 30,
  async execute({ sock, message, context }) {
    const jid = context.jid;
    try {
      const metadata = await sock.groupMetadata(jid);
      const mentions = (metadata.participants || []).map((user) => user.id).filter(Boolean);
      if (mentions.length > 100) {
        await sock.sendMessage(jid, { text: "This group is too large for a single mass-mention. Please contact members individually." }, { quoted: message });
        return;
      }
      const announcement = context.text.replace(/^\S+\s*/, "").trim() || "Attention everyone";
      const text = "*Group announcement*\n" + announcement + "\n\nMembers: " + mentions.length;
      await sock.sendMessage(jid, { text, mentions }, { quoted: message });
    } catch (error) {
      await sock.sendMessage(jid, { text: "Announcement failed: " + (error.message || "unknown error") }, { quoted: message });
    }
  },
};

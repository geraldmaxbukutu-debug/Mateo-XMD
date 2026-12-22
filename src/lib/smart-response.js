'use strict';
const config = require("../config");
const ai = require("./ai");
const helpers = require("./helpers");
const { wake, classify, commandCandidate } = require("./smart-bot");
const { dispatch } = require("../handlers/commands");

async function send(sock, jid, text, options = {}) {
  return sock.sendMessage(jid, { text: String(text || "") }, options);
}
async function handle(sock, message) {
  const context = {
    text: helpers.extractText(message),
    mentionedJids: helpers.getMentionedJids(message),
    quotedKey: helpers.getQuotedKey(message),
    botJid: sock?.user?.id || "",
    botJidAlt: sock?.user?.lid || sock?.user?.phoneNumber || "",
  };
  const wakeResult = wake(context);
  if (!wakeResult.active || !wakeResult.text) return { handled: false, reason: "not_awake" };
  const kind = classify(wakeResult.text);

  if (kind === "command") {
    const candidate = commandCandidate(wakeResult.text);
    const forced = `${config.prefix}${candidate.command}${candidate.args.length ? " " + candidate.args.join(" ") : ""}`;
    const result = await dispatch(sock, message, forced);
    if (result.handled) return { handled: true, type: "command", command: result.command };
    if (result.reason === "unknown_command") {
      await send(sock, message.key.remoteJid, config.smartBot.ai.notAvailableText, { quoted: message });
      return { handled: true, type: "unavailable", command: candidate.command };
    }
    return result;
  }

  if (config.smartBot.mode !== "ai") return { handled: false, reason: "command_mode" };
  if (!config.smartBot.ai.enabled) return { handled: false, reason: "ai_disabled" };
  const prompt = wakeResult.text.slice(0, config.smartBot.ai.maxPromptLength);
  const jid = message.key.remoteJid;
  const thinking = await send(sock, jid, config.smartBot.ai.thinkingText, { quoted: message });
  try {
    const answer = await ai.answer(prompt, { message, context });
    if (!answer) throw new Error("AI provider returned an empty answer.");
    if (thinking?.key) await sock.sendMessage(jid, { text: String(answer) }, { edit: thinking.key });
    else await send(sock, jid, String(answer), { quoted: message });
    return { handled: true, type: "ai" };
  } catch (error) {
    const fallback = "AI is unavailable right now. " + String(error.message || "Please try again later.");
    if (thinking?.key) await sock.sendMessage(jid, { text: fallback }, { edit: thinking.key });
    else await send(sock, jid, fallback, { quoted: message });
    return { handled: true, type: "ai_error", error };
  }
}
module.exports = { handle };

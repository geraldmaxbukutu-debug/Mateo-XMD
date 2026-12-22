'use strict';
const config = require("../config");
let provider = null;

function setProvider(fn) {
  provider = typeof fn === "function" ? fn : null;
}

async function answer(prompt, context = {}) {
  if (provider) return provider(prompt, context);
  const apiKey = config.smartBot.ai.apiKey;
  if (!apiKey) throw new Error("No AI provider configured. Add smartBot.ai.apiKey to config.json or register a custom provider.");
  const baseUrl = String(config.smartBot.ai.baseUrl || "https://api.openai.com/v1").replace(/\/+$/, "");
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: config.smartBot.ai.model,
      messages: [
        { role: "system", content: config.smartBot.ai.systemPrompt },
        { role: "user", content: String(prompt || "").slice(0, config.smartBot.ai.maxPromptLength) },
      ],
      temperature: 0.6,
      max_tokens: 900,
    }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error("AI provider rejected the API key.");
    if (response.status === 429) throw new Error("AI provider rate limit reached. Try again later.");
    throw new Error(`AI provider request failed (HTTP ${response.status}).`);
  }
  const payload = await response.json();
  const content = payload?.choices?.[0]?.message?.content;
  const result = Array.isArray(content) ? content.map((part) => part?.text || "").join("\n") : content;
  if (typeof result !== "string" || !result.trim()) throw new Error("AI provider returned an empty response.");
  return result.trim().slice(0, 12000);
}

module.exports = { setProvider, answer };

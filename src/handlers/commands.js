'use strict';
const config = require("../config");
const { get } = require("../lib/plugin-registry");
const { check } = require("../lib/cooldowns");
const { allowed, getPermissionContext } = require("../lib/permissions");
const { buildContext } = require("../lib/context");
const { getGroupMetadata } = require("./groups");
const { error } = require("../lib/logger");
const { recordCommand } = require("../lib/statistics");

function parseCommand(value) {
  const text = String(value || "").trim();
  if (!config.prefix || !text.startsWith(config.prefix)) return null;
  const parts = text.slice(config.prefix.length).trim().split(/\s+/).filter(Boolean);
  const command = parts.shift()?.toLowerCase();
  return command ? { command, args: parts, rawArgs: parts.join(" ") } : null;
}

async function dispatch(sock, message, overrideText = null) {
  let context;
  try {
    context = buildContext(message);
    if (overrideText !== null) context.text = String(overrideText);
  } catch (err) {
    error("Unable to build command context:", err);
    return { handled: false, reason: "context_error" };
  }

  const parsed = parseCommand(context.text);
  if (!parsed) return { handled: false, reason: "not_command" };
  if (context.banned) return { handled: false, reason: "banned", command: parsed.command };
  const plugin = get(parsed.command);
  if (!plugin) return { handled: false, reason: "unknown_command", command: parsed.command, args: parsed.args, rawArgs: parsed.rawArgs, context };
  if (!config.publicMode && !context.isOwner) return { handled: false, reason: "private_mode", command: parsed.command, context };

  let metadata = null;
  if (context.isGroup) {
    try { metadata = await getGroupMetadata(sock, context.jid); }
    catch (err) { error("Group metadata lookup failed:", err); }
  }
  const permissions = getPermissionContext(context, {
    participants: metadata?.participants || [],
    botJid: sock?.user?.id || "",
  });
  const permission = allowed(plugin, context, permissions);
  if (!permission.ok) return { handled: false, reason: permission.reason, command: parsed.command, context };

  const cooldown = check(plugin.name, context.sender, plugin.cooldown || 0);
  if (!cooldown.allowed) return { handled: false, reason: "cooldown", remainingMs: cooldown.remainingMs, command: parsed.command, context };

  try {
    await plugin.execute({
      sock,
      message,
      context,
      command: parsed.command,
      args: parsed.args,
      rawArgs: parsed.rawArgs,
      permissions,
    });
    recordCommand(context.sender, context.jid, plugin.name);
    return { handled: true, command: plugin.name };
  } catch (err) {
    error(`Plugin ${plugin.name} failed:`, err);
    return { handled: false, reason: "plugin_error", command: parsed.command, context };
  }
}

module.exports = { parseCommand, dispatch };

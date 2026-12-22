'use strict';
const config = require("../config");

function normalizeNum(value) {
  return String(value || "").split("@")[0].split(":")[0].replace(/\D/g, "");
}

function sameJid(left, right) {
  if (!left || !right) return false;
  if (String(left) === String(right)) return true;
  const a = normalizeNum(left);
  const b = normalizeNum(right);
  return Boolean(a && b && a === b);
}

function isOwnerJid(jid) {
  return (config.ownerNumbers || []).some((entry) => sameJid(entry, jid));
}

function isAdminJid(jid, admins = []) {
  return admins.some((entry) => sameJid(entry, jid));
}

function getPermissionLevel({ jid, admins = [] } = {}) {
  if (isOwnerJid(jid)) return "owner";
  if (isAdminJid(jid, admins)) return "admin";
  return "member";
}

function canRunCommand({ jid, required = "member", admins = [] } = {}) {
  const level = getPermissionLevel({ jid, admins });
  const order = { member: 1, admin: 2, owner: 3 };
  return (order[level] || 0) >= (order[String(required).toLowerCase()] || 0);
}

function getPermissionContext(context = {}, { participants = [], botJid = "" } = {}) {
  const admins = participants
    .filter((participant) => participant && (participant.admin === "admin" || participant.admin === "superadmin"))
    .flatMap((participant) => [participant.id, participant.jid, participant.phoneNumber, participant.lid].filter(Boolean));
  const sender = context.sender || "";
  return {
    level: getPermissionLevel({ jid: sender, admins }),
    isOwner: isOwnerJid(sender),
    isAdmin: isAdminJid(sender, admins),
    isBotAdmin: isAdminJid(botJid, admins),
    admins,
  };
}

function allowed(plugin = {}, context = {}, permissions = {}) {
  if (context.banned) return { ok: false, reason: "banned" };
  if (plugin.groupOnly && !context.isGroup) return { ok: false, reason: "group_only" };
  if (plugin.privateOnly && context.isGroup) return { ok: false, reason: "private_only" };
  const required = plugin.permission || (plugin.ownerOnly ? "owner" : plugin.adminOnly ? "admin" : "member");
  if (!canRunCommand({ jid: context.sender, required, admins: permissions.admins || [] })) {
    return { ok: false, reason: "insufficient_permissions" };
  }
  if (plugin.botAdminOnly && !permissions.isBotAdmin) return { ok: false, reason: "bot_not_admin" };
  return { ok: true, reason: "allowed" };
}

module.exports = {
  normalizeNum,
  sameJid,
  isOwnerJid,
  isAdminJid,
  getPermissionLevel,
  canRunCommand,
  getPermissionContext,
  allowed,
};

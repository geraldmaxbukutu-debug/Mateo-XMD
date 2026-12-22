'use strict';
const config = require("../config");

function normalizeNum(value) {
  const jid = String(value || "");
  if (!jid || jid.endsWith("@lid")) return "";
  return jid.split("@")[0].split(":")[0].replace(/\D/g, "");
}
function sameJid(left, right) {
  if (!left || !right) return false;
  const a = String(left);
  const b = String(right);
  if (a === b) return true;
  if (a.endsWith("@lid") || b.endsWith("@lid")) return false;
  const leftNumber = normalizeNum(a);
  const rightNumber = normalizeNum(b);
  return Boolean(leftNumber && rightNumber && leftNumber === rightNumber);
}
function isOwnerJid(jid) {
  return (config.ownerNumbers || []).some((entry) => sameJid(entry, jid));
}
function isAdminJid(jid, admins = []) { return admins.some((entry) => sameJid(entry, jid)); }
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
  const senders = [context.sender, context.senderAlt].filter(Boolean);
  const isOwner = senders.some(isOwnerJid);
  const isAdmin = senders.some((sender) => isAdminJid(sender, admins));
  const level = isOwner ? "owner" : isAdmin ? "admin" : "member";
  return {
    level,
    isOwner,
    isAdmin,
    isBotAdmin: isAdminJid(botJid, admins),
    admins,
  };
}
function allowed(plugin = {}, context = {}, permissions = {}) {
  if (context.banned) return { ok: false, reason: "banned" };
  if (plugin.groupOnly && !context.isGroup) return { ok: false, reason: "group_only" };
  if (plugin.privateOnly && context.isGroup) return { ok: false, reason: "private_only" };
  const required = String(plugin.permission || (plugin.ownerOnly ? "owner" : plugin.adminOnly ? "admin" : "member")).toLowerCase();
  const order = { member: 1, admin: 2, owner: 3 };
  if (!Object.hasOwn(order, required)) return { ok: false, reason: "invalid_permission_level" };
  const level = permissions.level || getPermissionLevel({ jid: context.sender, admins: permissions.admins || [] });
  if ((order[level] || 0) < order[required]) return { ok: false, reason: "insufficient_permissions" };
  if (plugin.botAdminOnly && !permissions.isBotAdmin) return { ok: false, reason: "bot_not_admin" };
  return { ok: true, reason: "allowed" };
}
module.exports = { normalizeNum, sameJid, isOwnerJid, isAdminJid, getPermissionLevel, canRunCommand, getPermissionContext, allowed };

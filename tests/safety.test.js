'use strict';
const assert = require("assert");
process.env.MATEO_OWNER_NUMBERS = "2341111111111";
const permissions = require("../src/lib/permissions");
const registry = require("../src/lib/plugin-registry");
const commands = require("../src/handlers/commands");
const helpers = require("../src/lib/helpers");
const config = require("../src/config");
const smartBot = require("../src/lib/smart-bot");

assert.equal(typeof permissions.allowed, "function");
assert.equal(typeof permissions.getPermissionContext, "function");
assert.equal(typeof commands.dispatch, "function");
assert.equal(commands.parseCommand(".PING").command, "ping");
assert.equal(commands.parseCommand("ping"), null);
assert.equal(permissions.canRunCommand({ jid: "2341111111111:7@s.whatsapp.net", required: "owner" }), true);
assert.equal(permissions.canRunCommand({ jid: "2342222222222@s.whatsapp.net", required: "owner" }), false);
assert.equal(permissions.sameJid("abc123@lid", "123@s.whatsapp.net"), false);

const permissionContext = permissions.getPermissionContext(
  { sender: "user-opaque-id@lid", senderAlt: "2341111111111@s.whatsapp.net" },
  { botJid: "bot-opaque@lid", participants: [{ id: "bot-opaque@lid", admin: "admin" }] }
);
assert.equal(permissionContext.isOwner, true);
assert.equal(permissionContext.isBotAdmin, true);

const message = {
  key: { remoteJid: "group@g.us", participant: "user-opaque-id@lid", participantAlt: "2341111111111@s.whatsapp.net" },
  message: { ephemeralMessage: { message: { extendedTextMessage: { text: ".ping" } } } },
};
assert.equal(helpers.getSender(message), "user-opaque-id@lid");
assert.equal(helpers.getSenderAlt(message), "2341111111111@s.whatsapp.net");
assert.equal(helpers.isOwner(message), true);
assert.equal(helpers.extractText(message), ".ping");

config.smartBot.enabled = true;
config.smartBot.mode = "ai";
assert.equal(smartBot.wake({ text: ".ping" }).active, true);
assert.equal(smartBot.wake({ text: "hello", mentionedJids: [], botJid: "" }).active, false);

registry.clear();
registry.register({ name: "test", aliases: ["tst"], execute: async () => {} });
assert.equal(registry.get("test").name, "test");
assert.equal(registry.get("tst").name, "test");
assert.throws(() => registry.register({ name: "other", aliases: ["tst"], execute: async () => {} }), /collision/);
assert.throws(() => registry.register({ name: "tst", execute: async () => {} }), /conflicts with existing alias/);
assert.throws(() => registry.register({ name: "test", execute: async () => {} }), /Duplicate/);
registry.clear();
console.log("XMD safety tests: PASS");

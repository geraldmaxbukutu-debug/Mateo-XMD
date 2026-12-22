'use strict';
const assert = require("assert");
process.env.MATEO_OWNER_NUMBERS = "2341111111111";
const permissions = require("../src/lib/permissions");
const registry = require("../src/lib/plugin-registry");
const commands = require("../src/handlers/commands");
const helpers = require("../src/lib/helpers");

assert.equal(typeof permissions.allowed, "function");
assert.equal(typeof permissions.getPermissionContext, "function");
assert.equal(typeof commands.dispatch, "function");
assert.equal(commands.parseCommand(".PING").command, "ping");
assert.equal(commands.parseCommand("ping"), null);
assert.equal(permissions.canRunCommand({ jid: "2341111111111:7@s.whatsapp.net", required: "owner" }), true);
assert.equal(permissions.canRunCommand({ jid: "2342222222222@s.whatsapp.net", required: "owner" }), false);
const permissionContext = permissions.getPermissionContext(
  { sender: "2342222222222@s.whatsapp.net" },
  { botJid: "2342222222222:4@s.whatsapp.net", participants: [{ id: "2342222222222@s.whatsapp.net", admin: "admin" }] }
);
assert.equal(permissionContext.isBotAdmin, true);
assert.equal(helpers.extractText({ message: { ephemeralMessage: { message: { extendedTextMessage: { text: ".ping" } } } } }), ".ping");

registry.clear();
const plugin = { name: "test", aliases: ["tst"], execute: async () => {} };
registry.register(plugin);
assert.equal(registry.get("test").name, "test");
assert.equal(registry.get("tst").name, "test");
assert.throws(() => registry.register({ name: "other", aliases: ["tst"], execute: async () => {} }), /collision/);
assert.throws(() => registry.register({ name: "test", execute: async () => {} }), /Duplicate/);
registry.clear();
console.log("XMD safety tests: PASS");

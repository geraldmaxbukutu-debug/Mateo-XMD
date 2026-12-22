'use strict';
const assert = require("assert");
const permissions = require("../src/lib/permissions");
const registry = require("../src/lib/plugin-registry");
const commands = require("../src/handlers/commands");

assert.equal(typeof permissions.allowed, "function");
assert.equal(typeof permissions.getPermissionContext, "function");
assert.equal(typeof commands.dispatch, "function");
assert.equal(commands.parseCommand(".PING").command, "ping");
assert.equal(commands.parseCommand("ping"), null);
assert.equal(permissions.canRunCommand({ jid: "2349010758061@s.whatsapp.net", required: "owner" }), true);
assert.equal(permissions.canRunCommand({ jid: "2340000000000@s.whatsapp.net", required: "owner" }), false);
const permissionContext = permissions.getPermissionContext(
  { sender: "2340000000000@s.whatsapp.net" },
  { botJid: "2340000000000:4@s.whatsapp.net", participants: [{ id: "2340000000000@s.whatsapp.net", admin: "admin" }] }
);
assert.equal(permissionContext.isBotAdmin, true);

registry.clear();
registry.register({ name: "test", execute: async () => {} });
assert.equal(registry.get("test").name, "test");
registry.clear();
console.log("XMD safety tests: PASS");

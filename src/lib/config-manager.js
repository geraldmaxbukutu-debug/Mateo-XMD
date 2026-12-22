'use strict';
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "../..");
const configFile = path.join(root, "config.json");

function readRoot() {
  const value = JSON.parse(fs.readFileSync(configFile, "utf8"));
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("config.json must contain an object");
  return value;
}

function writeRoot(value) {
  const temp = `${configFile}.${process.pid}.tmp`;
  fs.writeFileSync(temp, JSON.stringify(value, null, 2) + "\n", { mode: 0o600 });
  fs.renameSync(temp, configFile);
}

function ensure() {
  readRoot();
  return true;
}

function getGlobal() {
  const value = readRoot();
  return {
    prefix: value.prefix || ".",
    mode: value.publicMode === false ? "private" : "public",
    language: value.language || "en",
    moderation: value.moderation || {},
  };
}

function getGroup(jid) {
  const groups = readRoot().groups || {};
  const key = String(jid);
  return groups[key] && typeof groups[key] === "object" ? groups[key] : {};
}

function getEffective(jid) {
  const global = getGlobal();
  const group = getGroup(jid);
  return { ...global, ...group, moderation: { ...(global.moderation || {}), ...(group.moderation || {}) } };
}

function setGroup(jid, patch) {
  const rootConfig = readRoot();
  const groups = rootConfig.groups && typeof rootConfig.groups === "object" ? rootConfig.groups : {};
  const key = String(jid);
  const current = groups[key] && typeof groups[key] === "object" ? groups[key] : {};
  groups[key] = { ...current, ...patch, moderation: { ...(current.moderation || {}), ...(patch.moderation || {}) } };
  rootConfig.groups = groups;
  writeRoot(rootConfig);
  return groups[key];
}

module.exports = { ensure, getGlobal, getGroup, getEffective, setGroup };

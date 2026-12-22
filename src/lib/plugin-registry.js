'use strict';
const registry = new Map();
const aliases = new Map();
function normalizeName(name) { return String(name || "").trim().toLowerCase(); }
function register(plugin) {
  if (!plugin || typeof plugin !== "object" || !/^[a-z0-9][a-z0-9_-]{0,39}$/i.test(String(plugin.name || "")) || typeof plugin.execute !== "function") {
    throw new Error("Plugin requires a valid name and execute().");
  }
  const name = normalizeName(plugin.name);
  if (registry.has(name) && registry.get(name) !== plugin) throw new Error(`Duplicate plugin name: ${name}`);
  if (aliases.has(name) && aliases.get(name) !== name) throw new Error(`Plugin name conflicts with existing alias: ${name}`);
  const cleanAliases = [...new Set((Array.isArray(plugin.aliases) ? plugin.aliases : []).map(normalizeName).filter(Boolean))];
  for (const alias of cleanAliases) {
    if (!/^[a-z0-9][a-z0-9_-]{0,39}$/i.test(alias)) throw new Error(`Invalid plugin alias: ${alias}`);
    if (alias === name || registry.has(alias) || (aliases.has(alias) && aliases.get(alias) !== name)) throw new Error(`Plugin alias collision: ${alias}`);
  }
  const registered = { ...plugin, aliases: cleanAliases };
  registry.set(name, registered);
  for (const alias of cleanAliases) aliases.set(alias, name);
  return registered;
}
function get(name) {
  const key = normalizeName(name);
  const target = registry.has(key) ? key : aliases.get(key);
  return target ? registry.get(target) || null : null;
}
function list() {
  return [...registry.values()].map((plugin) => ({
    name: plugin.name, aliases: plugin.aliases || [],
    category: plugin.category || "general", description: plugin.description || "",
  }));
}
function has(name) { return Boolean(get(name)); }
function clear() { registry.clear(); aliases.clear(); }
module.exports = { register, get, list, has, clear };

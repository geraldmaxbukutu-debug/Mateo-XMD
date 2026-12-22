'use strict';
const fs = require("fs");
const path = require("path");

class JsonAdapter {
  constructor(options = {}) {
    this.type = "json";
    this.file = path.resolve(options.file || "src/database/data.json");
    this.db = null;
    this.timer = null;
    this.lastSaveError = null;
  }
  init() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    if (fs.existsSync(this.file)) {
      try { this.db = JSON.parse(fs.readFileSync(this.file, "utf8")); }
      catch (error) {
        const backup = `${this.file}.corrupt-${Date.now()}`;
        try { fs.copyFileSync(this.file, backup, fs.constants.COPYFILE_EXCL); }
        catch (copyError) { throw new Error(`Database JSON is invalid and could not be preserved: ${copyError.message}`); }
        throw new Error(`Database JSON is invalid. Original preserved; backup created at ${backup}. Fix or restore it before restarting. Cause: ${error.message}`);
      }
    } else this.db = { users: {}, groups: {}, settings: {} };
    if (!this.db || typeof this.db !== "object" || Array.isArray(this.db)) throw new Error("Database JSON root must be an object.");
    this.db.users ??= {};
    this.db.groups ??= {};
    this.db.settings ??= {};
  }
  ensureSchema() { this.db.users ??= {}; this.db.groups ??= {}; this.db.settings ??= {}; }
  health() {
    if (this.lastSaveError) throw new Error(`JSON database save failed: ${this.lastSaveError.message}`);
    this.ensureSchema();
    return true;
  }
  save() {
    if (!this.db) return;
    const tmp = `${this.file}.${process.pid}.tmp`;
    const fd = fs.openSync(tmp, "w", 0o600);
    try {
      fs.writeFileSync(fd, JSON.stringify(this.db, null, 2));
      fs.fsyncSync(fd);
    } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, this.file);
    this.lastSaveError = null;
  }
  schedule() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      try { this.save(); } catch (error) { this.lastSaveError = error; }
    }, 100);
    this.timer.unref?.();
  }
  getUser(id) { return this.db.users[id] || null; }
  upsertUser(id, data = {}) {
    if (!id) return null;
    this.db.users[id] = { ...(this.db.users[id] || {}), ...data, id, updatedAt: Date.now() };
    this.schedule();
    return this.db.users[id];
  }
  getGroup(id) { return this.db.groups[id] || null; }
  upsertGroup(id, data = {}) {
    if (!id) return null;
    const old = this.db.groups[id] || {};
    this.db.groups[id] = { ...old, ...data, id, settings: { ...(old.settings || {}), ...(data.settings || {}) }, updatedAt: Date.now() };
    this.schedule();
    return this.db.groups[id];
  }
  getSetting(key, fallback = null) { return this.db.settings[key] ?? fallback; }
  setSetting(key, value) { this.db.settings[key] = value; this.schedule(); return value; }
  getStats() { return { users: Object.keys(this.db.users).length, groups: Object.keys(this.db.groups).length }; }
  close() {
    clearTimeout(this.timer);
    this.timer = null;
    this.save();
  }
}
module.exports = JsonAdapter;

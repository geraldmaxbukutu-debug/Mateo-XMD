'use strict';
const { MongoClient } = require("mongodb");

class MongoAdapter {
  constructor(options = {}) {
    this.type = "mongodb";
    this.uri = String(options.uri || process.env.MONGODB_URI || "");
    this.dbName = String(options.dbName || process.env.MONGODB_DB || "mateo");
    this.prefix = String(options.collectionPrefix || "mateo_");
    this.client = null;
    this.db = null;
    this._users = new Map();
    this._groups = new Map();
    this._settings = new Map();
    this.pendingWrites = new Set();
    this.writeQueues = new Map();
    this.lastWriteError = null;
  }
  collection(name) { return this.db.collection(`${this.prefix}${name}`); }
  async init() {
    if (!this.uri) throw new Error("MongoDB is selected but no MongoDB URI was configured. Set database.mongodb.uri or MONGODB_URI.");
    this.client = new MongoClient(this.uri, { serverSelectionTimeoutMS: 10000 });
    await this.client.connect();
    this.db = this.client.db(this.dbName);
    await this.ensureSchema();
    await this.hydrate();
  }
  async ensureSchema() {
    await Promise.all([
      this.collection("users").createIndex({ updatedAt: 1 }),
      this.collection("groups").createIndex({ updatedAt: 1 }),
      this.collection("settings").createIndex({ updatedAt: 1 })
    ]);
  }
  async health() {
    if (this.lastWriteError) throw new Error(`MongoDB write failed: ${this.lastWriteError.message}`);
    await this.db.command({ ping: 1 });
    return true;
  }
  enqueueWrite(collection, id, value) {
    const key = `${collection}:${id}`;
    const previous = this.writeQueues.get(key) || Promise.resolve();
    const task = previous.catch(() => {}).then(() =>
      this.collection(collection).replaceOne({ _id: id }, { _id: id, ...value }, { upsert: true })
    ).then(() => {
      this.lastWriteError = null;
    }).catch((error) => {
      this.lastWriteError = error;
    });
    this.writeQueues.set(key, task);
    this.pendingWrites.add(task);
    task.finally(() => {
      this.pendingWrites.delete(task);
      if (this.writeQueues.get(key) === task) this.writeQueues.delete(key);
    });
  }
  getUser(id) { return this._users.get(id) || null; }
  upsertUser(id, data = {}) {
    if (!id) return null;
    const value = { ...(this._users.get(id) || {}), ...data, id, updatedAt: Date.now() };
    this._users.set(id, value);
    this.enqueueWrite("users", id, value);
    return value;
  }
  getGroup(id) { return this._groups.get(id) || null; }
  upsertGroup(id, data = {}) {
    if (!id) return null;
    const old = this._groups.get(id) || {};
    const value = { ...old, ...data, id, settings: { ...(old.settings || {}), ...(data.settings || {}) }, updatedAt: Date.now() };
    this._groups.set(id, value);
    this.enqueueWrite("groups", id, value);
    return value;
  }
  getSetting(key, fallback = null) { return this._settings.get(key) ?? fallback; }
  setSetting(key, value) {
    this._settings.set(key, value);
    this.enqueueWrite("settings", key, { value, updatedAt: Date.now() });
    return value;
  }
  getStats() { return { users: this._users.size, groups: this._groups.size }; }
  async hydrate() {
    const [users, groups, settings] = await Promise.all([
      this.collection("users").find({}).toArray(),
      this.collection("groups").find({}).toArray(),
      this.collection("settings").find({}).toArray()
    ]);
    this._users = new Map(users.map(({ _id, ...value }) => [_id, value]));
    this._groups = new Map(groups.map(({ _id, ...value }) => [_id, value]));
    this._settings = new Map(settings.map((item) => [item._id, item.value]));
  }
  async close() {
    await Promise.all([...this.pendingWrites]);
    await this.client?.close();
    this.client = null;
    this.db = null;
  }
}
module.exports = MongoAdapter;

'use strict';
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const JsonAdapter = require("../src/lib/database/json");
const SqliteAdapter = require("../src/lib/database/sqlite");

async function testAdapter(Adapter, options) {
  const db = new Adapter(options);
  await db.init();
  assert.equal(await db.health(), true);
  db.upsertUser("test-user", { name: "XMD" });
  assert.equal(db.getUser("test-user").name, "XMD");
  db.upsertGroup("test-group", { settings: { antiSpam: true } });
  assert.equal(db.getGroup("test-group").settings.antiSpam, true);
  db.setSetting("language", "en");
  assert.equal(db.getSetting("language"), "en");
  assert.equal(db.getStats().users, 1);
  await db.close();
}

(async () => {
  const dir = path.join(__dirname, ".tmp-db");
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  try {
    await testAdapter(JsonAdapter, { file: path.join(dir, "data.json") });
    await testAdapter(SqliteAdapter, { file: path.join(dir, "test.sqlite") });

    const corrupt = path.join(dir, "corrupt.json");
    fs.writeFileSync(corrupt, "{broken");
    const broken = new JsonAdapter({ file: corrupt });
    assert.throws(() => broken.init(), /Original preserved/);
    assert.equal(fs.readFileSync(corrupt, "utf8"), "{broken");
    assert.ok(fs.readdirSync(dir).some((name) => name.startsWith("corrupt.json.corrupt-")));
    console.log("XMD database adapter tests: PASS (JSON + SQLite)");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });

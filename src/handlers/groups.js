'use strict';
const db = require("../lib/database");
const cache = new Map();
const pending = new Map();
const CACHE_TTL_MS = 30000;

async function getGroupMetadata(sock, jid) {
  const now = Date.now();
  const cached = cache.get(jid);
  if (cached && cached.expiresAt > now) return cached.value;
  if (pending.has(jid)) return pending.get(jid);

  const task = (async () => {
    const metadata = await sock.groupMetadata(jid);
    cache.set(jid, { value: metadata, expiresAt: Date.now() + CACHE_TTL_MS });
    db.upsertGroup(jid, {
      subject: metadata.subject,
      owner: metadata.owner,
      participants: metadata.participants || [],
      participantCount: (metadata.participants || []).length,
    });
    return metadata;
  })();
  pending.set(jid, task);
  try { return await task; }
  finally { if (pending.get(jid) === task) pending.delete(jid); }
}

async function handleGroupUpdate(sock, update) {
  if (!update?.id) return;
  cache.delete(update.id);
  try { await getGroupMetadata(sock, update.id); } catch {}
}

async function syncAllGroups(sock) {
  if (!sock.groupFetchAllParticipating) return;
  const groups = await sock.groupFetchAllParticipating();
  for (const metadata of Object.values(groups)) {
    db.upsertGroup(metadata.id, {
      subject: metadata.subject,
      owner: metadata.owner,
      participants: metadata.participants || [],
      participantCount: (metadata.participants || []).length,
    });
    cache.set(metadata.id, { value: metadata, expiresAt: Date.now() + CACHE_TTL_MS });
  }
}
module.exports = { getGroupMetadata, handleGroupUpdate, syncAllGroups };

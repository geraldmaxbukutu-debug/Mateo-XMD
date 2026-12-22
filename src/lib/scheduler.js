'use strict';
const jobs = new Map();

function remove(name) {
  const job = jobs.get(name);
  if (!job) return false;
  if (job.timeout) clearTimeout(job.timeout);
  if (job.interval) clearInterval(job.interval);
  jobs.delete(name);
  return true;
}

function add(name, fn, options = {}) {
  if (typeof fn !== "function") throw new TypeError("Scheduled job must be a function");
  const key = String(name || "").trim();
  if (!key) throw new Error("Scheduled job requires a name");
  remove(key);

  const delay = Number(options.delayMs ?? options.intervalMs ?? 0);
  const interval = Number(options.intervalMs || 0);
  if (!Number.isFinite(delay) || delay <= 0) throw new Error("Scheduled job delay must be positive");
  if (interval && (!Number.isFinite(interval) || interval <= 0)) throw new Error("Scheduled job interval must be positive");

  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try { await fn(); }
    catch (error) { console.error(`[SCHEDULER:${key}]`, error); }
    finally { running = false; }
  };

  const job = { name: key, timeout: null, interval: null };
  job.timeout = setTimeout(async () => {
    job.timeout = null;
    await run();
    if (interval && jobs.get(key) === job) {
      job.interval = setInterval(run, interval);
      job.interval.unref?.();
    } else if (jobs.get(key) === job) {
      jobs.delete(key);
    }
  }, delay);
  job.timeout.unref?.();
  jobs.set(key, job);
  return job;
}

function every(name, milliseconds, fn) {
  return add(name, fn, { delayMs: milliseconds, intervalMs: milliseconds });
}
function stopAll() { for (const name of [...jobs.keys()]) remove(name); }
function list() { return [...jobs.keys()]; }
module.exports = { add, every, remove, stopAll, list };

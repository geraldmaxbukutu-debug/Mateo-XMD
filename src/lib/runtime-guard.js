'use strict';
const os = require("os");
const { performance } = require("perf_hooks");

class RuntimeGuard {
  constructor({ config, state, logger } = {}) {
    this.config = config;
    this.state = state;
    this.logger = logger;
    this.started = Date.now();
    this.active = 0;
    this.failures = 0;
    this.lastFailure = null;
    this.pressure = { level: "normal", rssRatio: 0, heapRatio: 0, lagMs: 0 };
    this.lastSample = performance.now();
  }
  async run(task) {
    if (typeof task !== "function") throw new TypeError("Runtime task must be a function");
    this.active++;
    try { return await task(); }
    catch (error) {
      this.failures++;
      this.lastFailure = { at: new Date().toISOString(), message: error?.message || String(error) };
      this.state?.updateState?.({ lastError: this.lastFailure.message });
      throw error;
    } finally { this.active--; }
  }
  sample() {
    const memory = process.memoryUsage();
    const rssRatio = memory.rss / Math.max(os.totalmem(), 1);
    const heapRatio = memory.heapUsed / Math.max(memory.heapTotal, 1);
    const now = performance.now();
    const lagMs = Math.max(0, now - this.lastSample - 15000);
    const level = rssRatio > 0.85 || heapRatio > 0.9 ? "critical"
      : rssRatio > 0.7 || heapRatio > 0.75 || lagMs > 1000 ? "high" : "normal";
    this.lastSample = now;
    this.pressure = { level, rssRatio, heapRatio, lagMs };
    this.state?.updateState?.({ runtimePressure: this.pressure });
    if (level !== "normal") this.logger?.warn?.(`Runtime pressure ${level}: RSS ${(rssRatio * 100).toFixed(1)}%, heap ${(heapRatio * 100).toFixed(1)}%, lag ${Math.round(lagMs)}ms.`);
    return this.pressure;
  }
  snapshot() {
    return { uptimeMs: Date.now() - this.started, active: this.active, failures: this.failures, lastFailure: this.lastFailure, pressure: this.pressure };
  }
}
module.exports = RuntimeGuard;

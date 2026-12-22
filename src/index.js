'use strict';
const config = require("./config");
const { banner, log, error, warn } = require("./lib/logger");
const { startMonitor, stopMonitor } = require("./lib/monitor");
const { stopAll } = require("./lib/scheduler");
const database = require("./lib/database");
const { connectWhatsApp, shutdown } = require("./connection/whatsapp");
const RuntimeGuard = require("./lib/runtime-guard");
const RuntimeSafety = require("./lib/runtime-safety");
const HealthServer = require("./lib/health-server");
const { loadPlugins } = require("./lib/plugin-loader");

let stopping = false;
let dbHealthTimer = null;
let runtimeTimer = null;
let runtimeGuard;
let runtimeSafety;
let healthServer;
let databaseHealthy = false;

async function stop(reason = "shutdown") {
  if (stopping) return;
  stopping = true;
  if (dbHealthTimer) clearInterval(dbHealthTimer);
  if (runtimeTimer) clearInterval(runtimeTimer);
  stopMonitor();
  stopAll();
  try { await healthServer?.stop(); } catch (shutdownError) { warn("Health server shutdown warning:", shutdownError); }
  await shutdown(reason);
  try {
    await database.closeDatabase();
    log("Database closed.");
  } catch (closeError) {
    error("Database shutdown failed:", closeError);
    process.exitCode = 1;
  }
}

async function start() {
  config.loadConfig();
  banner(config);
  loadPlugins();

  const state = require("./lib/state");
  runtimeGuard = new RuntimeGuard({
    config, state,
    logger: { warn: (...args) => warn(...args), error: (...args) => error(...args), log: (...args) => log(...args) },
  });
  runtimeSafety = new RuntimeSafety({
    state,
    logger: { warn: (...args) => warn(...args), error: (...args) => error(...args), log: (...args) => log(...args) },
  });

  await database.init(config);
  log(`Database initialized: ${database.type()} (schema ${database.version()})`);
  const initialHealth = await database.healthCheck();
  databaseHealthy = initialHealth.ok;
  if (!databaseHealthy) throw new Error(`Database health check failed: ${initialHealth.error}`);
  log(`Database health: OK (${initialHealth.latencyMs}ms)`);

  if (config.healthEnabled) {
    healthServer = new HealthServer({
      logger: { log, warn, error },
      host: config.healthHost,
      port: config.healthPort,
      token: config.healthToken,
      status: () => ({
        state: state.getState?.() || {},
        runtime: runtimeGuard.snapshot?.() || {},
        safety: runtimeSafety.snapshot?.() || {},
        database: { type: database.type(), version: database.version(), ok: databaseHealthy },
      }),
    });
    healthServer.start();
  }

  const interval = Number(config.database.healthCheckIntervalMs || 0);
  if (interval > 0) {
    dbHealthTimer = setInterval(async () => {
      try {
        const result = await database.healthCheck();
        databaseHealthy = result.ok;
        if (result.ok) log(`Database health: OK (${result.latencyMs}ms)`);
        else error(`Database health: FAILED - ${result.error}`);
      } catch (healthError) {
        databaseHealthy = false;
        error("Database health check threw:", healthError);
      }
    }, interval);
    dbHealthTimer.unref?.();
  }

  runtimeTimer = setInterval(() => runtimeGuard.sample(), 15000);
  runtimeTimer.unref?.();

  process.once("SIGINT", () => { void stop("SIGINT"); });
  process.once("SIGTERM", () => { void stop("SIGTERM"); });
  process.once("uncaughtException", async (fatalError) => {
    runtimeSafety.inspect(fatalError, "uncaughtException");
    error("Uncaught exception; stopping to avoid an unknown runtime state:", fatalError);
    await stop("uncaughtException");
    process.exitCode = 1;
  });
  process.once("unhandledRejection", async (fatalReason) => {
    runtimeSafety.inspect(fatalReason, "unhandledRejection");
    error("Unhandled rejection; stopping to avoid an unsafe runtime:", fatalReason);
    await stop("unhandledRejection");
    process.exitCode = 1;
  });

  startMonitor();
  await runtimeGuard.run(() => connectWhatsApp());
  log("Core initialized successfully.");
}

start().catch(async (startupError) => {
  runtimeSafety?.inspect(startupError, "startup");
  error("Startup failed:", startupError);
  if (dbHealthTimer) clearInterval(dbHealthTimer);
  if (runtimeTimer) clearInterval(runtimeTimer);
  stopMonitor();
  stopAll();
  try { await healthServer?.stop(); } catch {}
  try { await shutdown("startup-failure"); } catch {}
  try { await database.closeDatabase(); } catch (closeError) { error("Startup cleanup failed:", closeError); }
  process.exitCode = 1;
});

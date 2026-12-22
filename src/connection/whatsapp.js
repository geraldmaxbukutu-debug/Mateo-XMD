'use strict';
const fs = require("fs");
const path = require("path");
const pino = require("pino");
const qrcode = require("qrcode-terminal");
const config = require("../config");
const stateStore = require("../lib/state");
const { warn, error, log } = require("../lib/logger");

let sock = null;
let reconnectTimer = null;
let reconnectAttempts = 0;
let connecting = false;
let shuttingDown = false;
let pairingRequested = false;
let baileysModule = null;

const BASE_RECONNECT_MS = 2000;
const MAX_RECONNECT_MS = 60000;
const RATE_LIMIT_RETRY_MS = 5 * 60 * 1000;

function statusCodeFrom(errorValue) {
  return errorValue?.output?.statusCode || errorValue?.statusCode || errorValue?.data?.statusCode || null;
}

async function loadBaileys() {
  if (!baileysModule) baileysModule = await import("@whiskeysockets/baileys");
  return baileysModule;
}

function scheduleReconnect(minDelay = 0) {
  if (shuttingDown || reconnectTimer) return;
  reconnectAttempts += 1;
  stateStore.updateState({ reconnecting: true, reconnectAttempts, status: "reconnecting" });
  const exponential = Math.min(MAX_RECONNECT_MS, BASE_RECONNECT_MS * (2 ** Math.min(reconnectAttempts - 1, 5)));
  const delay = Math.round(Math.max(minDelay, exponential) * (0.9 + Math.random() * 0.2));
  warn(`WhatsApp disconnected; retry ${reconnectAttempts} scheduled in ${delay}ms.`);
  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    try { await connectWhatsApp(); }
    catch (connectError) {
      error("WhatsApp reconnect failed:", connectError);
      scheduleReconnect();
    }
  }, delay);
  reconnectTimer.unref?.();
}

async function connectWhatsApp() {
  if (shuttingDown) return null;
  if (connecting) return sock;
  connecting = true;
  try {
    const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = await loadBaileys();
    const authDir = path.resolve(config.sessionDir || path.join(process.cwd(), "auth_info"));
    fs.mkdirSync(authDir, { recursive: true, mode: 0o700 });
    const { state, saveCreds } = await useMultiFileAuthState(authDir);
    const activeSocket = makeWASocket({
      printQRInTerminal: false,
      logger: pino({ level: "silent" }),
      auth: state,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      generateHighQualityLinkPreview: false,
    });
    sock = activeSocket;

    activeSocket.ev.on("creds.update", () => {
      Promise.resolve(saveCreds()).catch((saveError) => error("Failed to persist WhatsApp credentials:", saveError));
    });

    activeSocket.ev.on("connection.update", (update) => {
      if (sock !== activeSocket || shuttingDown) return;
      const { connection, qr, lastDisconnect } = update;
      if (qr && !config.pairingCode) qrcode.generate(qr, { small: true });

      if (connection === "open") {
        reconnectAttempts = 0;
        pairingRequested = false;
        stateStore.markConnected();
        stateStore.updateState({ reconnecting: false, reconnectAttempts: 0 });
        log("WhatsApp connection established.");
      }

      if (connection === "close") {
        const code = statusCodeFrom(lastDisconnect?.error);
        stateStore.markDisconnected(lastDisconnect?.error || "connection closed");
        sock = null;

        if (code === DisconnectReason.loggedOut || code === DisconnectReason.badSession || code === DisconnectReason.forbidden) {
          stateStore.updateState({ reconnecting: false, status: "logged_out" });
          warn("WhatsApp session is no longer valid. Re-link the device; automatic retries are disabled.");
          return;
        }
        if (Number(code) === 429) {
          stateStore.updateState({ reconnecting: false, status: "rate_limited" });
          warn("WhatsApp rate limit detected; delaying reconnect for at least five minutes.");
          scheduleReconnect(RATE_LIMIT_RETRY_MS);
          return;
        }
        scheduleReconnect();
      }
    });

    if (config.pairingCode && config.pairingNumber && !state.creds?.registered && !pairingRequested) {
      pairingRequested = true;
      try {
        const number = String(config.pairingNumber).replace(/\D/g, "");
        const code = await activeSocket.requestPairingCode(number);
        log(`WhatsApp pairing code: ${code}`);
      } catch (pairingError) {
        pairingRequested = false;
        warn(`Pairing-code request failed; QR authentication remains available: ${pairingError.message || pairingError}`);
      }
    }
    return activeSocket;
  } finally {
    connecting = false;
  }
}

async function shutdown(reason = "shutdown") {
  shuttingDown = true;
  if (reconnectTimer) clearTimeout(reconnectTimer);
  reconnectTimer = null;
  const current = sock;
  sock = null;
  try { current?.end?.(new Error(`Bot shutting down: ${reason}`)); }
  catch (shutdownError) { warn("WhatsApp socket shutdown warning:", shutdownError?.message || shutdownError); }
  finally { stateStore.updateState({ connected: false, reconnecting: false, status: "stopped" }); }
}
module.exports = { connectWhatsApp, shutdown };

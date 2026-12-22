'use strict';
const fs = require("fs");
const path = require("path");
const pino = require("pino");
const qrcode = require("qrcode-terminal");
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require("@whiskeysockets/baileys");
const config = require("../config");
const stateStore = require("../lib/state");
const { warn, error, log } = require("../lib/logger");

let sock = null;
let reconnectTimer = null;
let reconnectAttempts = 0;
let connecting = false;
let shuttingDown = false;
let pairingRequested = false;

const BASE_RECONNECT_MS = 2000;
const MAX_RECONNECT_MS = 60000;

function statusCodeFrom(errorValue) {
  return errorValue?.output?.statusCode || errorValue?.statusCode || errorValue?.data?.statusCode || null;
}

function scheduleReconnect() {
  if (shuttingDown || reconnectTimer) return;
  reconnectAttempts += 1;
  stateStore.updateState({ reconnecting: true, reconnectAttempts, status: "reconnecting" });
  const exponential = Math.min(MAX_RECONNECT_MS, BASE_RECONNECT_MS * (2 ** Math.min(reconnectAttempts - 1, 5)));
  const delay = Math.round(exponential * (0.8 + Math.random() * 0.4));
  warn(`WhatsApp disconnected; retry ${reconnectAttempts} scheduled in ${delay}ms.`);
  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    try { await connectWhatsApp(); }
    catch (err) {
      error("WhatsApp reconnect failed:", err);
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
    const authDir = path.resolve(config.sessionDir || path.join(process.cwd(), "auth_info"));
    fs.mkdirSync(authDir, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(authDir);

    sock = makeWASocket({
      printQRInTerminal: false,
      logger: pino({ level: "silent" }),
      auth: state,
      markOnlineOnConnect: false,
      syncFullHistory: false,
      generateHighQualityLinkPreview: false,
    });

    sock.ev.on("creds.update", () => {
      Promise.resolve(saveCreds()).catch((err) => error("Failed to persist WhatsApp credentials:", err));
    });

    sock.ev.on("connection.update", (update) => {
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
        scheduleReconnect();
      }
    });

    if (config.pairingCode && config.pairingNumber && !state.creds?.registered && !pairingRequested) {
      pairingRequested = true;
      try {
        const number = String(config.pairingNumber).replace(/\D/g, "");
        const code = await sock.requestPairingCode(number);
        log(`WhatsApp pairing code: ${code}`);
      } catch (err) {
        pairingRequested = false;
        warn(`Pairing-code request failed; QR authentication remains available: ${err.message || err}`);
      }
    }

    return sock;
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
  try {
    // end() closes the local socket without revoking the linked-device session.
    current?.end?.(new Error(`Bot shutting down: ${reason}`));
  } catch (err) {
    warn("WhatsApp socket shutdown warning:", err?.message || err);
  } finally {
    stateStore.updateState({ connected: false, reconnecting: false, status: "stopped" });
  }
}

module.exports = { connectWhatsApp, shutdown };

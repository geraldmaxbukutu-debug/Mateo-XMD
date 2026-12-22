'use strict';
const fs = require("fs");
const path = require("path");
const pino = require("pino");
const config = require("../config");
const stateStore = require("../lib/state");
const { warn, error, log } = require("../lib/logger");

let sock = null;
let reconnectTimer = null;
let reconnectAttempts = 0;
let connecting = false;
let shuttingDown = false;
let pairingRequested = false;
let authRefreshTimer = null;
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

function clearAuthRefresh() {
  if (authRefreshTimer) clearInterval(authRefreshTimer);
  authRefreshTimer = null;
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
    const authDir = path.resolve(config.sessionDir);
    fs.mkdirSync(authDir, { recursive: true, mode: 0o700 });
    const { state, saveCreds } = await useMultiFileAuthState(authDir);
    const isRegistered = Boolean(state.creds?.registered);

    if (!config.allowTerminalPairing && !isRegistered) {
      throw new Error(`Terminal pairing is disabled and no linked WhatsApp session exists. Restore a valid saved session in ${path.join(authDir, "creds.json")} or set allowTerminalPairing to true in config.json.`);
    }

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

    clearAuthRefresh();
    const refreshMs = Math.max(60_000, Number(config.authRefreshIntervalMs) || 3_600_000);
    authRefreshTimer = setInterval(() => {
      if (sock !== activeSocket || shuttingDown) return;
      Promise.resolve(saveCreds()).then(() => log("WhatsApp saved authentication checkpoint refreshed."))
        .catch((saveError) => error("Failed to refresh saved WhatsApp authentication:", saveError));
    }, refreshMs);
    authRefreshTimer.unref?.();

    activeSocket.ev.on("connection.update", (update) => {
      if (sock !== activeSocket || shuttingDown) return;
      const { connection, lastDisconnect } = update;

      // QR payloads are deliberately ignored. This project supports pairing codes only.
      // Wait for the WebSocket handshake before requesting a phone-number pairing code.
      if (connection === "connecting" && config.allowTerminalPairing && !isRegistered && !pairingRequested) {
        pairingRequested = true;
        void (async () => {
          await new Promise((resolve) => setTimeout(resolve, 5000));
          if (sock !== activeSocket || shuttingDown) return;

          try {
            const number = String(config.botNumber).replace(/\D/g, "");
            const code = await activeSocket.requestPairingCode(number);
            if (sock !== activeSocket || shuttingDown) return;
            log("WhatsApp device-linking code (enter it in WhatsApp > Linked devices > Link with phone number):");
            log(code);
          } catch (pairingError) {
            pairingRequested = false;
            error("Pairing-code request failed after the WhatsApp connection became ready:", pairingError);
            try { activeSocket.end(pairingError); } catch {}
            if (sock === activeSocket) {
              sock = null;
              scheduleReconnect();
            }
          }
        })();
      }

      if (connection === "open") {
        reconnectAttempts = 0;
        pairingRequested = false;
        stateStore.markConnected();
        stateStore.updateState({ reconnecting: false, reconnectAttempts: 0 });
        log("WhatsApp connection established.");
      }

      if (connection === "close") {
        clearAuthRefresh();
        pairingRequested = false;
        const code = statusCodeFrom(lastDisconnect?.error);
        const disconnectError = lastDisconnect?.error;
        error("WhatsApp connection closed:", {
          statusCode: code,
          message: disconnectError?.message || String(disconnectError || "connection closed"),
          data: disconnectError?.data || null,
          output: disconnectError?.output || null,
          stack: disconnectError?.stack || null,
        });
        stateStore.markDisconnected(disconnectError || "connection closed");
        sock = null;

        if (code === DisconnectReason.loggedOut || code === DisconnectReason.badSession || code === DisconnectReason.forbidden) {
          stateStore.updateState({ reconnecting: false, status: "logged_out" });
          warn("WhatsApp session is no longer valid. Restore or relink the session; automatic retries are disabled.");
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

    if (isRegistered) {
      log("Using the saved WhatsApp authentication from the sessions directory.");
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
  clearAuthRefresh();
  const current = sock;
  sock = null;
  try { current?.end?.(new Error(`Bot shutting down: ${reason}`)); }
  catch (shutdownError) { warn("WhatsApp socket shutdown warning:", shutdownError?.message || shutdownError); }
  finally { stateStore.updateState({ connected: false, reconnecting: false, status: "stopped" }); }
}
module.exports = { connectWhatsApp, shutdown };

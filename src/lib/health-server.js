'use strict';
const http = require("http");
const crypto = require("crypto");

class HealthServer {
  constructor({ status, logger, port = process.env.MATEO_HEALTH_PORT || 0, host = "127.0.0.1", token = process.env.MATEO_HEALTH_TOKEN || "" } = {}) {
    this.status = status;
    this.logger = logger || console;
    this.port = Number(port) || 0;
    this.host = host;
    this.token = String(token || "");
    this.server = null;
  }
  start() {
    if (this.server) return this;
    this.server = http.createServer((req, res) => {
      try {
        const url = new URL(req.url || "/", "http://localhost");
        if (req.method !== "GET") {
          res.writeHead(405, { Allow: "GET", "Content-Type": "application/json" });
          res.end(JSON.stringify({ error: "method_not_allowed" }));
          return;
        }
        if (url.pathname === "/health") {
          const snapshot = this.status?.() || {};
          const ok = snapshot?.database?.ok !== false && snapshot?.state?.status !== "error";
          const body = JSON.stringify({ ok, service: "mateo-xmd", timestamp: new Date().toISOString() });
          res.writeHead(ok ? 200 : 503, { "Content-Type": "application/json", "Cache-Control": "no-store" });
          res.end(body);
          return;
        }
        if (url.pathname === "/status") {
          const supplied = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
          const valid = this.token && supplied.length === this.token.length
            && crypto.timingSafeEqual(Buffer.from(supplied), Buffer.from(this.token));
          if (!valid) {
            res.writeHead(404, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ error: "not_found" }));
            return;
          }
          const body = JSON.stringify(this.status?.() || {});
          res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
          res.end(body);
          return;
        }
        res.writeHead(404, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "not_found" }));
      } catch (error) {
        this.logger?.error?.("HealthServer request error", error);
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "internal_server_error" }));
      }
    });
    this.server.on("error", (error) => this.logger?.error?.("Health server failed:", error));
    this.server.listen(this.port, this.host, () => {
      const address = this.server.address();
      this.port = (address && address.port) || this.port;
      this.logger?.log?.(`Health server listening on ${this.host}:${this.port}`);
    });
    this.server.unref?.();
    return this;
  }
  stop() {
    if (!this.server) return Promise.resolve();
    return new Promise((resolve, reject) => this.server.close((error) => {
      if (error) return reject(error);
      this.server = null;
      resolve();
    }));
  }
}
module.exports = HealthServer;

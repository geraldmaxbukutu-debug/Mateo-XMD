'use strict';
class RuntimeSafety {
  constructor({ state, logger } = {}) {
    this.state = state;
    this.logger = logger;
    this.incidents = [];
  }
  inspect(error, source = "runtime") {
    const message = String(error?.message || error || "").toLowerCase();
    const category = /rate.?limit|throttl|too many|429/.test(message) ? "rate_limit"
      : /suspend|checkpoint|restricted|disabled|locked|forbidden/.test(message) ? "suspension"
      : /auth|login|cookie|session|credential|appstate/.test(message) ? "authentication"
      : /socket|network|timeout|econn/.test(message) ? "connection" : "unknown";
    const incident = {
      at: new Date().toISOString(),
      source: String(source),
      category,
      message: String(error?.message || error).slice(0, 500),
    };
    this.incidents.unshift(incident);
    this.incidents = this.incidents.slice(0, 25);
    this.state?.updateState?.({
      safetyStatus: category === "suspension" ? "paused" : "attention",
      lastSafetyIncident: incident,
    });
    if (category === "suspension") this.logger?.error?.("Safety alert: automatic retries paused for operator review.");
    return { ...incident, action: category === "suspension" ? "pause" : category === "rate_limit" ? "backoff" : "observe" };
  }
  snapshot() {
    return { status: this.state?.getState?.().safetyStatus || "normal", incidents: this.incidents };
  }
}
module.exports = RuntimeSafety;

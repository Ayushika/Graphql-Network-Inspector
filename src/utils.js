// ─────────────────────────────────────────────────────────────────────
// utils.js — Pure helper functions. No DOM, no state, no side effects.
// ─────────────────────────────────────────────────────────────────────

/**
 * Escape a string for safe HTML insertion.
 */
function escHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Detect the GraphQL operation type from a query string.
 * @returns {"query" | "mutation" | "subscription"}
 */
function getOperationType(query) {
  const t = query.trimStart().toLowerCase();
  if (t.startsWith("mutation")) return "mutation";
  if (t.startsWith("subscription")) return "subscription";
  return "query";
}

/**
 * Return a CSS class name based on request duration.
 * @returns {"fast" | "medium" | "slow"}
 */
function getDurationClass(ms) {
  if (ms > 1000) return "slow";
  if (ms > 300) return "medium";
  return "fast";
}

/**
 * Decode a JWT token and return its payload as an object.
 * Returns an empty object if decoding fails.
 */
function decodeJWT(token) {
  try {
    const raw = token.replace(/^bearer\s+/i, "").trim();
    const part = raw.split(".")[1] || "";
    const decoded = atob(part.replace(/-/g, "+").replace(/_/g, "/"));
    return JSON.parse(decoded);
  } catch (e) {
    return {};
  }
}

/**
 * Returns true if a header value looks like a JWT.
 * JWTs always start with "eyJ" (Base64 of '{"').
 */
function isJWTValue(value) {
  return /^eyJ/i.test(value.replace(/^bearer\s+/i, "").trim());
}

/**
 * Copy text to clipboard and temporarily update button label.
 */
function copyToClipboard(text, btn) {
  navigator.clipboard.writeText(text).then(() => {
    const original = btn.textContent;
    btn.textContent = "Copied!";
    btn.classList.add("copied");
    setTimeout(() => {
      btn.textContent = original;
      btn.classList.remove("copied");
    }, 1500);
  });
}

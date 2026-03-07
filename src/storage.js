// ─────────────────────────────────────────────────────────────────────
// storage.js — Session storage for persisting requests across navigations.
//
// Uses chrome.storage.session (MV3):
//   - Scoped to the extension, not the page
//   - Shared between devtools.js and panel.js contexts
//   - Automatically cleared when the browser is closed
// ─────────────────────────────────────────────────────────────────────

const STORAGE_KEY = "gql_inspector_requests";

/**
 * Persist the full requests array to session storage.
 * Called every time a new request is added.
 */
function saveRequests(requests) {
  chrome.storage.session.set({ [STORAGE_KEY]: requests });
}

/**
 * Load previously saved requests from session storage.
 * Calls onLoaded(requests) with the saved array, or empty array if none.
 */
function loadRequests(onLoaded) {
  chrome.storage.session.get(STORAGE_KEY, function (result) {
    onLoaded(result[STORAGE_KEY] || []);
  });
}

/**
 * Clear all saved requests from session storage.
 */
function clearRequests() {
  chrome.storage.session.remove(STORAGE_KEY);
}

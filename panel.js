// ─────────────────────────────────────────────────────────────────────
// panel.js — Main orchestrator.
//
// Responsibilities:
//   - Owns application state (requests, filter, search)
//   - Listens for incoming requests from devtools.js
//   - Renders request cards in the left list
//   - Renders the detail panel on the right
//   - Handles search, filter, and clear
//
// All syntax highlighting  → src/highlight.js
// All storage logic        → src/storage.js
// All tab rendering        → src/tabs.js
// All pure helpers         → src/utils.js
// ─────────────────────────────────────────────────────────────────────

// ── DOM references ───────────────────────────────────────────────────
const requestListEl = document.getElementById("request-list");
const detailEl = document.getElementById("detail");
const countBadge = document.getElementById("count");
const clearBtn = document.getElementById("clear-btn");
const searchInput = document.getElementById("search-input");

// ── Application state ────────────────────────────────────────────────
let requests = [];
let activeIndex = null;
let activeFilter = "all";
let searchQuery = "";

// ── Boot: restore persisted requests ────────────────────────────────
loadRequests(function (saved) {
  saved.forEach((payload) => addRequest(payload));
});

// ── Receive new requests from devtools.js ────────────────────────────
chrome.runtime.onMessage.addListener(function (message) {
  if (message.type !== "GRAPHQL_REQUEST") return;
  addRequest(message.payload);
});

// ════════════════════════════════════════════════════════════════════
// REQUEST LIST
// ════════════════════════════════════════════════════════════════════

function addRequest(payload) {
  const index = requests.length;
  requests.push(payload);

  const empty = requestListEl.querySelector(".empty-state");
  if (empty) empty.remove();

  countBadge.textContent = requests.length;

  const card = buildCard(payload, index);
  requestListEl.appendChild(card);

  applyFilters();
  saveRequests(requests);

  if (requests.length === 1) card.click();
}

function buildCard(payload, index) {
  const type = getOperationType(payload.query);
  const card = document.createElement("div");
  card.className = "request-card";
  card.dataset.index = index;
  card.dataset.type = type;

  const durationBadge =
    payload.duration != null
      ? `<span class="duration ${getDurationClass(payload.duration)}">${
          payload.duration
        }ms</span>`
      : "";

  card.innerHTML = `
    <div class="op-name">${escHtml(payload.operationName)}</div>
    <div class="url">${escHtml(payload.url)}</div>
    <div class="meta">
      <span class="badge ${type}">${type.toUpperCase()}</span>
      ${durationBadge}
    </div>
  `;

  card.addEventListener("click", () => selectCard(card, index));
  return card;
}

function selectCard(card, index) {
  const prev = requestListEl.querySelector(".request-card.active");
  if (prev) prev.classList.remove("active");
  card.classList.add("active");
  activeIndex = index;
  renderDetail(requests[index]);
}

// ════════════════════════════════════════════════════════════════════
// FILTER & SEARCH
// ════════════════════════════════════════════════════════════════════

function applyFilters() {
  const q = searchQuery.toLowerCase();

  requestListEl.querySelectorAll(".request-card").forEach((card) => {
    const idx = parseInt(card.dataset.index);
    const type = card.dataset.type;
    const payload = requests[idx];

    const matchesFilter = activeFilter === "all" || type === activeFilter;

    const searchableText = [
      payload.operationName,
      payload.url,
      payload.query,
      JSON.stringify(payload.variables || {}),
      JSON.stringify(payload.response || {}),
    ]
      .join(" ")
      .toLowerCase();

    const matchesSearch = !q || searchableText.includes(q);
    card.classList.toggle("hidden", !(matchesFilter && matchesSearch));
  });
}

document.querySelector(".filter-bar").addEventListener("click", function (e) {
  const btn = e.target.closest(".filter-btn");
  if (!btn) return;
  document
    .querySelectorAll(".filter-btn")
    .forEach((b) => b.classList.remove("active"));
  btn.classList.add("active");
  activeFilter = btn.dataset.filter;
  applyFilters();
});

searchInput.addEventListener("input", function () {
  searchQuery = searchInput.value;
  applyFilters();
});

// ════════════════════════════════════════════════════════════════════
// DETAIL PANEL
// ════════════════════════════════════════════════════════════════════

function renderDetail(payload) {
  const type = getOperationType(payload.query);
  // Read colours from CSS variables so this file has zero hardcoded hex
  const root = document.documentElement;
  const css = (v) => getComputedStyle(root).getPropertyValue(v).trim();
  const typeColors = {
    query: css("--clr-blue"),
    mutation: css("--clr-red"),
    subscription: css("--clr-green"),
  };
  const timeStr = payload.timestamp
    ? new Date(payload.timestamp).toLocaleTimeString()
    : "";

  detailEl.innerHTML = `
    <div class="detail-header">
      <span class="detail-optype" style="color:${
        typeColors[type]
      }">${type.toUpperCase()}</span>
      <span class="detail-opname">${escHtml(payload.operationName)}</span>
      ${
        payload.duration != null
          ? `<span class="detail-duration ${getDurationClass(
              payload.duration
            )}">${payload.duration}ms</span>`
          : ""
      }
      ${timeStr ? `<span class="detail-time">${timeStr}</span>` : ""}
    </div>
    <div class="tabs" id="tab-bar">
      <div class="tab active" data-tab="Query">Query</div>
      <div class="tab" data-tab="Variables">Variables</div>
      <div class="tab" data-tab="Headers">Headers</div>
      <div class="tab" data-tab="Response">Response</div>
    </div>
    <div class="tab-content" id="tab-content"></div>
  `;

  const tabBar = document.getElementById("tab-bar");
  const tabContent = document.getElementById("tab-content");

  tabBar.addEventListener("click", function (e) {
    const tab = e.target.closest(".tab");
    if (!tab) return;
    tabBar
      .querySelectorAll(".tab")
      .forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    renderTab(tab.dataset.tab, payload, tabContent);
  });

  renderTab("Query", payload, tabContent);
}

// ════════════════════════════════════════════════════════════════════
// CLEAR
// ════════════════════════════════════════════════════════════════════

clearBtn.addEventListener("click", function () {
  requests = [];
  activeIndex = null;
  searchQuery = "";
  activeFilter = "all";
  searchInput.value = "";
  countBadge.textContent = 0;
  document
    .querySelectorAll(".filter-btn")
    .forEach((b) => b.classList.remove("active"));
  document.querySelector('[data-filter="all"]').classList.add("active");
  clearRequests();
  requestListEl.innerHTML = `<div class="empty-state"><span>🔍</span><p>Waiting for GraphQL requests...</p></div>`;
  detailEl.innerHTML = `<div class="detail-empty"><span style="font-size:26px">👈</span><p>Select a request to inspect</p></div>`;
});

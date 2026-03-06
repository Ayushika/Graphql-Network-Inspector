// panel.js

const requestListEl = document.getElementById("request-list");
const detailEl = document.getElementById("detail");
const countBadge = document.getElementById("count");
const clearBtn = document.getElementById("clear-btn");
const searchInput = document.getElementById("search-input");

let requests = [];
let activeIndex = null;
let activeFilter = "all";
let searchQuery = "";

// ── Compare mode state ──────────────────────────────────────────────
let compareMode = false;
let compareSelected = []; // max 2 indices

const STORAGE_KEY = "gql_inspector_requests";

const SENSITIVE_HEADERS = [
  "authorization",
  "cookie",
  "set-cookie",
  "x-auth-token",
  "x-api-key",
  "token",
  "x-access-token",
  "x-csrf-token",
  "bearer",
];

// ── Persist ─────────────────────────────────────────────────────────
function saveToStorage() {
  chrome.storage.session.set({ [STORAGE_KEY]: requests });
}
function restoreFromStorage() {
  chrome.storage.session.get(STORAGE_KEY, function (result) {
    const saved = result[STORAGE_KEY];
    if (!saved || !saved.length) return;
    saved.forEach((payload) => addRequest(payload));
  });
}
restoreFromStorage();

// ── Messages from devtools.js ───────────────────────────────────────
chrome.runtime.onMessage.addListener(function (message) {
  if (message.type !== "GRAPHQL_REQUEST") return;
  addRequest(message.payload);
});

// ── Operation type ──────────────────────────────────────────────────
function getOperationType(query) {
  const t = query.trimStart().toLowerCase();
  if (t.startsWith("mutation")) return "mutation";
  if (t.startsWith("subscription")) return "subscription";
  return "query";
}

// ── Duration class ──────────────────────────────────────────────────
function durationClass(ms) {
  if (ms > 1000) return "slow";
  if (ms > 300) return "medium";
  return "fast";
}

// ── Add request card ────────────────────────────────────────────────
function addRequest(payload) {
  const index = requests.length;
  requests.push(payload);

  const empty = requestListEl.querySelector(".empty-state");
  if (empty) empty.remove();

  countBadge.textContent = requests.length;
  const type = getOperationType(payload.query);

  const card = document.createElement("div");
  card.className = "request-card";
  card.dataset.index = index;
  card.dataset.type = type;

  const replayTag = payload.replayed
    ? `<span class="replay-badge">↩ replayed</span>`
    : "";
  const durationTag =
    payload.duration != null
      ? `<span class="duration ${durationClass(payload.duration)}">${
          payload.duration
        }ms</span>`
      : "";

  card.innerHTML = `
    <div class="op-name-row">
      <span class="op-name">${escHtml(payload.operationName)}</span>
     
    </div>
    <div class="meta">
      <span class="badge ${type}">${type.toUpperCase()}</span>
       <div class="card-badges">${durationTag}${replayTag}</div>
    </div>
  `;

  // ── Normal click — select or compare-pick ──
  card.addEventListener("click", function (e) {
    // Don't trigger on replay button click
    if (e.target.closest(".replay-btn")) return;

    if (compareMode) {
      handleComparePick(index, card);
      return;
    }

    const prev = requestListEl.querySelector(".request-card.active");
    if (prev) prev.classList.remove("active");
    card.classList.add("active");
    activeIndex = index;
    renderDetail(requests[index]);
  });

  requestListEl.appendChild(card);
  applyFilters();
  saveToStorage();

  if (requests.length === 1) card.click();
}

function handleComparePick(index, card) {
  // Toggle off if already picked
  if (compareSelected.includes(index)) {
    compareSelected = compareSelected.filter((i) => i !== index);
    card.classList.remove("compare-pick");
    return;
  }

  if (compareSelected.length >= 2) return; // already have two

  compareSelected.push(index);
  card.classList.add("compare-pick");

  if (compareSelected.length === 2) {
    renderCompare(requests[compareSelected[0]], requests[compareSelected[1]]);
  }
}

// ── Compare view ─────────────────────────────────────────────────────
function renderCompare(a, b) {
  const aJson = JSON.stringify(a.response || {}, null, 2);
  const bJson = JSON.stringify(b.response || {}, null, 2);

  const aLines = aJson.split("\n");
  const bLines = bJson.split("\n");
  const maxLen = Math.max(aLines.length, bLines.length);

  function buildDiff(lines, otherLines) {
    return lines
      .map((line, i) => {
        const other = otherLines[i];
        let cls = "";
        if (other === undefined) cls = "diff-added";
        else if (line !== other) cls = "diff-changed";
        return `<div class="diff-line ${cls}">${escHtml(line)}</div>`;
      })
      .join("");
  }

  detailEl.innerHTML = `
    <div class="compare-header">
      <div class="compare-title">
        <span style="color:#e5c07b">⇄ Comparing responses</span>
      </div>
      <div class="compare-legend">
        <span class="legend-item changed">changed</span>
        <span class="legend-item added">only here</span>
      </div>
    </div>
    <div class="compare-body">
      <div class="compare-col">
        <div class="compare-col-header">
          <span class="op-name">${escHtml(a.operationName)}</span>
          ${
            a.duration != null
              ? `<span class="duration ${durationClass(a.duration)}">${
                  a.duration
                }ms</span>`
              : ""
          }
          ${a.replayed ? `<span class="replay-badge">↩ replayed</span>` : ""}
        </div>
        <div class="diff-block"><pre>${buildDiff(aLines, bLines)}</pre></div>
      </div>
      <div class="compare-col">
        <div class="compare-col-header">
          <span class="op-name">${escHtml(b.operationName)}</span>
          ${
            b.duration != null
              ? `<span class="duration ${durationClass(b.duration)}">${
                  b.duration
                }ms</span>`
              : ""
          }
          ${b.replayed ? `<span class="replay-badge">↩ replayed</span>` : ""}
        </div>
        <div class="diff-block"><pre>${buildDiff(bLines, aLines)}</pre></div>
      </div>
    </div>
  `;
}

// ── Filter + Search ─────────────────────────────────────────────────
function applyFilters() {
  const q = searchQuery.toLowerCase();
  requestListEl.querySelectorAll(".request-card").forEach((card) => {
    const idx = parseInt(card.dataset.index);
    const type = card.dataset.type;
    const p = requests[idx];

    const matchesFilter = activeFilter === "all" || type === activeFilter;
    const searchableText = [
      p.operationName,
      p.url,
      p.query,
      JSON.stringify(p.variables || {}),
      JSON.stringify(p.response || {}),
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

// ── Render detail ────────────────────────────────────────────────────
function renderDetail(payload) {
  const type = getOperationType(payload.query);
  const typeLabel =
    type === "mutation"
      ? `<span style="color:#e06c75">MUTATION</span>`
      : type === "subscription"
      ? `<span style="color:#98c379">SUBSCRIPTION</span>`
      : `<span style="color:#61afef">QUERY</span>`;

  detailEl.innerHTML = `
    <div class="detail-header">
      <span class="detail-optype">${typeLabel}</span>
      <span class="detail-opname">${escHtml(payload.operationName)}</span>
      ${
        payload.duration != null
          ? `<span class="detail-duration ${durationClass(payload.duration)}">${
              payload.duration
            }ms</span>`
          : ""
      }
      ${payload.replayed ? `<span class="replay-badge">↩ replayed</span>` : ""}
      ${
        payload.timestamp
          ? `<span class="detail-time">${new Date(
              payload.timestamp
            ).toLocaleTimeString()}</span>`
          : ""
      }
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

// ── Tab content ──────────────────────────────────────────────────────
function renderTab(tabName, payload, container) {
  container.innerHTML = "";

  if (tabName === "Query") {
    const raw = payload.query || "";
    const lines = raw.split("\n");
    const lineNums = lines
      .map((_, i) => `<div class="line-num">${i + 1}</div>`)
      .join("");
    const codeLines = lines
      .map(
        (line) => `<div class="code-line">${highlightGQL(escHtml(line))}</div>`
      )
      .join("");
    container.innerHTML = `
      <div class="code-wrapper">
        <button class="copy-btn" id="query-copy-btn">Copy</button>
        <div class="code-block">
          <div class="line-numbers">${lineNums}</div>
          <div class="code-body"><pre>${codeLines}</pre></div>
        </div>
      </div>
    `;
    document
      .getElementById("query-copy-btn")
      .addEventListener("click", function (e) {
        copyText(raw, e.target);
      });
    return;
  }

  if (tabName === "Variables") {
    const raw = JSON.stringify(payload.variables || {}, null, 2);
    const hasVars =
      payload.variables && Object.keys(payload.variables).length > 0;
    if (!hasVars) {
      container.innerHTML = `<span class="no-data">No variables sent</span>`;
      return;
    }
    renderCodeBlock(container, raw, highlightJSON(escHtml(raw)), "vars-copy");
    return;
  }

  if (tabName === "Headers") {
    const headers = payload.headers || [];
    if (!headers.length) {
      container.innerHTML = `<span class="no-data">No headers captured</span>`;
      return;
    }

    const tableWrap = document.createElement("div");
    tableWrap.innerHTML = `
      <table class="headers-table">
        <thead><tr><th>Name</th><th>Value</th></tr></thead>
        <tbody id="headers-tbody"></tbody>
      </table>
    `;
    container.appendChild(tableWrap);
    const tbody = document.getElementById("headers-tbody");

    headers.forEach((h) => {
      const isSensitive = SENSITIVE_HEADERS.some((s) =>
        h.name.toLowerCase().includes(s)
      );
      const isJWT =
        isSensitive && /^eyJ/i.test(h.value.replace(/^bearer\s+/i, "").trim());

      const tr = document.createElement("tr");
      tr.className = isSensitive ? "sensitive-row" : "";
      tr.innerHTML = `
        <td class="header-name">
          ${escHtml(h.name)}
          ${isSensitive ? `<span class="sensitive-badge">sensitive</span>` : ""}
        </td>
        <td class="header-value-cell">
          <div class="header-val-row">
            <span class="header-val-text">${escHtml(h.value)}</span>
            ${
              isSensitive ? `<button class="header-copy-btn">Copy</button>` : ""
            }
            ${isJWT ? `<button class="jwt-btn">Decode JWT</button>` : ""}
          </div>
        </td>
      `;
      tbody.appendChild(tr);

      const copyBtn = tr.querySelector(".header-copy-btn");
      if (copyBtn)
        copyBtn.addEventListener("click", () => copyText(h.value, copyBtn));

      if (isJWT) {
        const jwtRow = document.createElement("tr");
        jwtRow.className = "jwt-expand-row";
        jwtRow.style.display = "none";
        jwtRow.innerHTML = `<td colspan="2"></td>`;
        tbody.appendChild(jwtRow);

        const jwtBtn = tr.querySelector(".jwt-btn");
        let expanded = false;
        jwtBtn.addEventListener("click", function () {
          expanded = !expanded;
          jwtBtn.textContent = expanded ? "Hide" : "Decode JWT";
          if (expanded) {
            const token = h.value.replace(/^bearer\s+/i, "").trim();
            const decoded = decodeJWT(token);
            jwtRow.querySelector("td").innerHTML = `
              <div class="jwt-decoded">
                <div class="jwt-part">
                  <div class="jwt-part-title">JWT Payload</div>
                  <pre>${highlightJSON(
                    escHtml(JSON.stringify(decoded.payload, null, 2))
                  )}</pre>
                </div>
              </div>
            `;
          }
          jwtRow.style.display = expanded ? "table-row" : "none";
        });
      }
    });
    return;
  }

  if (tabName === "Response") {
    const raw = JSON.stringify(payload.response || {}, null, 2);
    if (!payload.response) {
      container.innerHTML = `<span class="no-data">No response captured</span>`;
      return;
    }
    renderCodeBlock(container, raw, highlightJSON(escHtml(raw)), "resp-copy");
    return;
  }
}

// ── Code block helper ────────────────────────────────────────────────
function renderCodeBlock(container, rawText, highlighted, copyId) {
  const wrapper = document.createElement("div");
  wrapper.className = "code-wrapper";
  wrapper.innerHTML = `
    <button class="copy-btn" id="${copyId}">Copy</button>
    <div class="code-block"><pre>${highlighted}</pre></div>
  `;
  container.appendChild(wrapper);
  document.getElementById(copyId).addEventListener("click", function (e) {
    copyText(rawText, e.target);
  });
}

// ── JWT decode ───────────────────────────────────────────────────────
function decodeJWT(token) {
  try {
    const parts = token.split(".");
    const decode = (str) => {
      try {
        return JSON.parse(atob(str.replace(/-/g, "+").replace(/_/g, "/")));
      } catch (e) {
        return str;
      }
    };
    return {
      header: decode(parts[0] || ""),
      payload: decode(parts[1] || ""),
      signature: parts[2] || "",
    };
  } catch (e) {
    return { header: {}, payload: {}, signature: "" };
  }
}

// ── GQL highlight ────────────────────────────────────────────────────
function highlightGQL(html) {
  html = html.replace(/(#[^\n]*)/g, `<span class="gql-comment">$1</span>`);
  html = html.replace(
    /\b(query|mutation|subscription|fragment|on|type|input|enum|interface|union|scalar|directive|extend|implements|repeatable)\b/g,
    `<span class="gql-keyword">$1</span>`
  );
  html = html.replace(
    /(<span class="gql-keyword">(?:query|mutation|subscription|fragment)<\/span>)\s+([A-Za-z_][A-Za-z0-9_]*)/g,
    `$1 <span class="gql-opname">$2</span>`
  );
  html = html.replace(
    /\b([A-Z][a-zA-Z0-9_]*)\b/g,
    `<span class="gql-type">$1</span>`
  );
  html = html.replace(
    /(\$[a-zA-Z_][a-zA-Z0-9_]*)/g,
    `<span class="gql-variable">$1</span>`
  );
  html = html.replace(
    /\b([a-z_][a-zA-Z0-9_]*)(\s*:)/g,
    `<span class="gql-arg">$1</span>$2`
  );
  html = html.replace(
    /(&quot;[^&]*&quot;)/g,
    `<span class="gql-string">$1</span>`
  );
  html = html.replace(
    /\b(\d+(?:\.\d+)?)\b/g,
    `<span class="gql-number">$1</span>`
  );
  html = html.replace(/([{}()\[\]])/g, `<span class="gql-bracket">$1</span>`);
  return html;
}

// ── JSON highlight ───────────────────────────────────────────────────
function highlightJSON(html) {
  return html.replace(
    /(&quot;)((?:\\.|[^\\&])*?)(&quot;)(\s*:)?|(\b(?:true|false|null)\b)|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g,
    function (match, q1, key, q3, colon, bool, num) {
      if (q1 !== undefined)
        return colon
          ? `<span class="token-key">${q1}${key}${q3}</span>${colon}`
          : `<span class="token-string">${q1}${key}${q3}</span>`;
      if (bool)
        return `<span class="token-${
          bool === "null" ? "null" : "boolean"
        }">${bool}</span>`;
      if (num) return `<span class="token-number">${num}</span>`;
      return match;
    }
  );
}

// ── Helpers ──────────────────────────────────────────────────────────
function copyText(text, btn) {
  navigator.clipboard.writeText(text).then(() => {
    const orig = btn.textContent;
    btn.textContent = "Copied!";
    btn.classList.add("copied");
    setTimeout(() => {
      btn.textContent = orig;
      btn.classList.remove("copied");
    }, 1500);
  });
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// ── Clear ────────────────────────────────────────────────────────────
clearBtn.addEventListener("click", function () {
  requests = [];
  activeIndex = null;
  compareMode = false;
  compareSelected = [];
  chrome.storage.session.remove(STORAGE_KEY);
  countBadge.textContent = 0;
  searchInput.value = "";
  searchQuery = "";
  requestListEl.innerHTML = `<div class="empty-state"><span>🔍</span><p>Waiting for GraphQL requests...</p></div>`;
  detailEl.innerHTML = `<div class="detail-empty"><span style="font-size:26px">👈</span><p>Select a request to inspect</p></div>`;
});

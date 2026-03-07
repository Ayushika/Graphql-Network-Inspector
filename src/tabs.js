// ─────────────────────────────────────────────────────────────────────
// tabs.js — Renders the content of each detail tab.
//
// Each tab renderer receives:
//   container  — the DOM element to render into
//   payload    — the full request payload object
// ─────────────────────────────────────────────────────────────────────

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

// ── Shared: code block with copy button ──────────────────────────────
function renderCodeBlock(container, rawText, highlightedHtml, copyBtnId) {
  const wrapper = document.createElement("div");
  wrapper.className = "code-wrapper";
  wrapper.innerHTML = `
    <button class="copy-btn" id="${copyBtnId}">Copy</button>
    <div class="code-block">
      <pre>${highlightedHtml}</pre>
    </div>
  `;
  container.appendChild(wrapper);
  document.getElementById(copyBtnId).addEventListener("click", function (e) {
    copyToClipboard(rawText, e.target);
  });
}

// ── Shared: code block with line numbers ─────────────────────────────
function renderCodeBlockWithLines(container, rawText, copyBtnId) {
  const lines = rawText.split("\n");
  const lineNums = lines
    .map((_, i) => `<div class="line-num">${i + 1}</div>`)
    .join("");
  const codeLines = lines
    .map(
      (line) => `<div class="code-line">${highlightGQL(escHtml(line))}</div>`
    )
    .join("");

  const wrapper = document.createElement("div");
  wrapper.className = "code-wrapper";
  wrapper.innerHTML = `
    <button class="copy-btn" id="${copyBtnId}">Copy</button>
    <div class="code-block">
      <div class="line-numbers">${lineNums}</div>
      <div class="code-body"><pre>${codeLines}</pre></div>
    </div>
  `;
  container.appendChild(wrapper);
  document.getElementById(copyBtnId).addEventListener("click", function (e) {
    copyToClipboard(rawText, e.target);
  });
}

// ── Tab: Query ────────────────────────────────────────────────────────
function renderQueryTab(container, payload) {
  const raw = payload.query || "";
  renderCodeBlockWithLines(container, raw, "query-copy-btn");
}

// ── Tab: Variables ────────────────────────────────────────────────────
function renderVariablesTab(container, payload) {
  const hasVars =
    payload.variables && Object.keys(payload.variables).length > 0;

  if (!hasVars) {
    container.innerHTML = `<span class="no-data">No variables sent with this request</span>`;
    return;
  }

  const raw = JSON.stringify(payload.variables, null, 2);
  renderCodeBlock(container, raw, highlightJSON(escHtml(raw)), "vars-copy-btn");
}

// ── Tab: Headers ──────────────────────────────────────────────────────
function renderHeadersTab(container, payload) {
  const headers = payload.headers || [];

  if (!headers.length) {
    container.innerHTML = `<span class="no-data">No headers captured</span>`;
    return;
  }

  const table = document.createElement("table");
  table.className = "headers-table";
  table.innerHTML = `
    <thead><tr><th>Name</th><th>Value</th></tr></thead>
    <tbody id="headers-tbody"></tbody>
  `;
  container.appendChild(table);
  const tbody = document.getElementById("headers-tbody");

  headers.forEach((h) => {
    const isSensitive = SENSITIVE_HEADERS.some((s) =>
      h.name.toLowerCase().includes(s)
    );
    const isJWT = isSensitive && isJWTValue(h.value);

    buildHeaderRow(h, isSensitive, isJWT, tbody);
  });
}

function buildHeaderRow(h, isSensitive, isJWT, tbody) {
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
        ${isSensitive ? `<button class="header-copy-btn">Copy</button>` : ""}
        ${isJWT ? `<button class="jwt-btn">Decode JWT</button>` : ""}
      </div>
    </td>
  `;

  // Copy button
  const copyBtn = tr.querySelector(".header-copy-btn");
  if (copyBtn) {
    copyBtn.addEventListener("click", () => copyToClipboard(h.value, copyBtn));
  }

  // Always append main row first
  tbody.appendChild(tr);

  // JWT expand row appended right after
  if (isJWT) {
    const jwtRow = buildJWTRow(h.value);
    tbody.appendChild(jwtRow);

    const jwtBtn = tr.querySelector(".jwt-btn");
    let expanded = false;
    jwtBtn.addEventListener("click", function () {
      expanded = !expanded;
      jwtBtn.textContent = expanded ? "Hide" : "Decode JWT";
      jwtRow.style.display = expanded ? "table-row" : "none";
    });
  }
}

function buildJWTRow(value) {
  const jwtRow = document.createElement("tr");
  jwtRow.className = "jwt-expand-row";
  jwtRow.style.display = "none";

  const decoded = decodeJWT(value);
  const pretty = JSON.stringify(decoded, null, 2);

  jwtRow.innerHTML = `
    <td colspan="2">
      <div class="jwt-decoded">
        <div class="jwt-part">
          <div class="jwt-part-title">JWT Payload</div>
          <pre>${highlightJSON(escHtml(pretty))}</pre>
        </div>
      </div>
    </td>
  `;
  return jwtRow;
}

// ── Tab: Response (collapsible JSON tree) ────────────────────────────
function renderResponseTab(container, payload) {
  if (!payload.response) {
    container.innerHTML = `<span class="no-data">No response captured</span>`;
    return;
  }

  const raw = JSON.stringify(payload.response, null, 2);

  // Toolbar: copy + expand all + collapse all
  const toolbar = document.createElement("div");
  toolbar.className = "json-toolbar";
  toolbar.innerHTML = `
    <button class="json-tool-btn" id="resp-copy-btn">Copy</button>
    <button class="json-tool-btn" id="expand-all-btn">Expand All</button>
    <button class="json-tool-btn" id="collapse-all-btn">Collapse All</button>
  `;
  container.appendChild(toolbar);

  document
    .getElementById("resp-copy-btn")
    .addEventListener("click", function (e) {
      copyToClipboard(raw, e.target);
    });

  // Build the tree
  const tree = document.createElement("div");
  tree.className = "json-tree";
  tree.appendChild(buildJSONNode(payload.response, null, true));
  container.appendChild(tree);

  // Expand / Collapse all
  document
    .getElementById("expand-all-btn")
    .addEventListener("click", function () {
      tree.querySelectorAll(".json-collapsible").forEach((el) => {
        el.classList.remove("collapsed");
        const toggle = el.previousSibling;
        if (
          toggle &&
          toggle.classList &&
          toggle.classList.contains("json-toggle")
        ) {
          toggle.textContent = "▾";
        }
      });
    });

  document
    .getElementById("collapse-all-btn")
    .addEventListener("click", function () {
      tree.querySelectorAll(".json-collapsible").forEach((el) => {
        // Don't collapse the root level
        if (el.dataset.depth !== "0") {
          el.classList.add("collapsed");
          const toggle = el.previousSibling;
          if (
            toggle &&
            toggle.classList &&
            toggle.classList.contains("json-toggle")
          ) {
            toggle.textContent = "▸";
          }
        }
      });
    });
}

/**
 * Recursively build a collapsible JSON tree node.
 * @param {*}       value   — any JSON value
 * @param {string}  key     — the key name (null for root)
 * @param {boolean} isRoot  — whether this is the top-level node
 * @param {number}  depth   — nesting depth (for collapse-all skip)
 * @returns HTMLElement
 */
function buildJSONNode(value, key, isRoot = false, depth = 0) {
  const row = document.createElement("div");
  row.className = "json-row";

  const keySpan =
    key !== null
      ? `<span class="json-key">"${escHtml(
          String(key)
        )}"</span><span class="json-colon">: </span>`
      : "";

  // ── Object ──
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    const keys = Object.keys(value);
    const isLeaf = keys.length === 0;

    if (isLeaf) {
      row.innerHTML = `${keySpan}<span class="json-brace">{}</span>`;
      return row;
    }

    const toggle = document.createElement("span");
    toggle.className = "json-toggle";
    toggle.textContent = "▾";

    const label = document.createElement("span");
    label.innerHTML = `${keySpan}<span class="json-brace">{</span><span class="json-preview">${
      keys.length
    } key${keys.length !== 1 ? "s" : ""}</span>`;

    const children = document.createElement("div");
    children.className = "json-collapsible";
    children.dataset.depth = depth;

    keys.forEach((k, i) => {
      const child = buildJSONNode(value[k], k, false, depth + 1);
      if (i < keys.length - 1) child.classList.add("json-has-comma");
      children.appendChild(child);
    });

    const close = document.createElement("div");
    close.className = "json-row";
    close.innerHTML = `<span class="json-brace">}</span>`;

    toggle.addEventListener("click", function () {
      const collapsed = children.classList.toggle("collapsed");
      toggle.textContent = collapsed ? "▸" : "▾";
    });

    row.appendChild(toggle);
    row.appendChild(label);
    row.appendChild(children);
    row.appendChild(close);
    return row;
  }

  // ── Array ──
  if (Array.isArray(value)) {
    const isLeaf = value.length === 0;

    if (isLeaf) {
      row.innerHTML = `${keySpan}<span class="json-brace">[]</span>`;
      return row;
    }

    const toggle = document.createElement("span");
    toggle.className = "json-toggle";
    toggle.textContent = "▾";

    const label = document.createElement("span");
    label.innerHTML = `${keySpan}<span class="json-brace">[</span><span class="json-preview">${
      value.length
    } item${value.length !== 1 ? "s" : ""}</span>`;

    const children = document.createElement("div");
    children.className = "json-collapsible";
    children.dataset.depth = depth;

    value.forEach((item, i) => {
      const child = buildJSONNode(item, i, false, depth + 1);
      if (i < value.length - 1) child.classList.add("json-has-comma");
      children.appendChild(child);
    });

    const close = document.createElement("div");
    close.className = "json-row";
    close.innerHTML = `<span class="json-brace">]</span>`;

    toggle.addEventListener("click", function () {
      const collapsed = children.classList.toggle("collapsed");
      toggle.textContent = collapsed ? "▸" : "▾";
    });

    row.appendChild(toggle);
    row.appendChild(label);
    row.appendChild(children);
    row.appendChild(close);
    return row;
  }

  // ── Primitive ──
  let valHtml;
  if (value === null) valHtml = `<span class="json-null">null</span>`;
  else if (typeof value === "boolean")
    valHtml = `<span class="json-boolean">${value}</span>`;
  else if (typeof value === "number")
    valHtml = `<span class="json-number">${value}</span>`;
  else valHtml = `<span class="json-string">"${escHtml(String(value))}"</span>`;

  row.innerHTML = `${keySpan}${valHtml}`;
  return row;
}

// ── Tab dispatcher ────────────────────────────────────────────────────
function renderTab(tabName, payload, container) {
  container.innerHTML = "";

  switch (tabName) {
    case "Query":
      return renderQueryTab(container, payload);
    case "Variables":
      return renderVariablesTab(container, payload);
    case "Headers":
      return renderHeadersTab(container, payload);
    case "Response":
      return renderResponseTab(container, payload);
  }
}

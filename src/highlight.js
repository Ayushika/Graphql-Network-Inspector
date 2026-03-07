// ─────────────────────────────────────────────────────────────────────
// highlight.js — Syntax highlighting for GraphQL and JSON.
// Takes an HTML-escaped string, returns an HTML string with <span> tags.
// ─────────────────────────────────────────────────────────────────────

/**
 * Apply syntax highlighting to a GraphQL query string.
 * Must receive an HTML-escaped string (run escHtml first).
 *
 * Replacement order matters:
 *   1. Comments     — must be first so keywords inside comments are not coloured
 *   2. Keywords     — before field names so "query" as a field name is not highlighted
 *   3. Op name      — the word directly after a keyword
 *   4. Type names   — PascalCase identifiers
 *   5. Variables    — $varName
 *   6. Arg names    — word before a colon
 *   7. Strings      — quoted values
 *   8. Numbers      — numeric literals
 *   9. Brackets     — { } ( ) [ ]
 */
function highlightGQL(html) {
  // 1. Comments (#...)
  html = html.replace(/(#[^\n]*)/g, `<span class="gql-comment">$1</span>`);

  // 2. Keywords
  html = html.replace(
    /\b(query|mutation|subscription|fragment|on|type|input|enum|interface|union|scalar|directive|extend|implements|repeatable)\b/g,
    `<span class="gql-keyword">$1</span>`
  );

  // 3. Operation name (word directly after a keyword span)
  html = html.replace(
    /(<span class="gql-keyword">(?:query|mutation|subscription|fragment)<\/span>)\s+([A-Za-z_][A-Za-z0-9_]*)/g,
    `$1 <span class="gql-opname">$2</span>`
  );

  // 4. Type names (PascalCase)
  html = html.replace(
    /\b([A-Z][a-zA-Z0-9_]*)\b/g,
    `<span class="gql-type">$1</span>`
  );

  // 5. Variables ($name)
  html = html.replace(
    /(\$[a-zA-Z_][a-zA-Z0-9_]*)/g,
    `<span class="gql-variable">$1</span>`
  );

  // 6. Argument names (word followed by colon)
  html = html.replace(
    /\b([a-z_][a-zA-Z0-9_]*)(\s*:)/g,
    `<span class="gql-arg">$1</span>$2`
  );

  // 7. Strings
  html = html.replace(
    /(&quot;[^&]*&quot;)/g,
    `<span class="gql-string">$1</span>`
  );

  // 8. Numbers
  html = html.replace(
    /\b(\d+(?:\.\d+)?)\b/g,
    `<span class="gql-number">$1</span>`
  );

  // 9. Brackets
  html = html.replace(/([{}()\[\]])/g, `<span class="gql-bracket">$1</span>`);

  return html;
}

/**
 * Apply syntax highlighting to a formatted JSON string.
 * Must receive an HTML-escaped string (run escHtml first).
 *
 * Handles: string keys, string values, numbers, booleans, null.
 */
function highlightJSON(html) {
  return html.replace(
    /(&quot;)((?:\\.|[^\\&])*?)(&quot;)(\s*:)?|(\b(?:true|false|null)\b)|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g,
    function (match, q1, key, q3, colon, bool, num) {
      if (q1 !== undefined) {
        // String — key (followed by colon) or value
        return colon
          ? `<span class="token-key">${q1}${key}${q3}</span>${colon}`
          : `<span class="token-string">${q1}${key}${q3}</span>`;
      }
      if (bool !== undefined) {
        const cls = bool === "null" ? "token-null" : "token-boolean";
        return `<span class="${cls}">${bool}</span>`;
      }
      if (num !== undefined) {
        return `<span class="token-number">${num}</span>`;
      }
      return match;
    }
  );
}

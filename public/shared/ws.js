// VLR // FEED — shared WebSocket client with reconnect.
// Usage:
//   const bus = vlrConnect({
//     onEvent: (msg) => { ... },
//     onState: (state) => { ... },
//   });

export function vlrConnect({ onEvent, onState } = {}) {
  let ws;
  let retry = 1000;
  let alive = true;

  function open() {
    const proto = location.protocol === "https:" ? "wss" : "ws";
    ws = new WebSocket(`${proto}://${location.host}/ws`);
    ws.onopen = () => {
      retry = 1000;
      onState?.("ws-open");
    };
    ws.onmessage = (e) => {
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      onEvent?.(msg);
    };
    ws.onclose = () => {
      onState?.("ws-closed");
      if (!alive) return;
      setTimeout(open, retry);
      retry = Math.min(retry * 2, 15000);
    };
    ws.onerror = () => ws.close();
  }
  open();

  return {
    close() { alive = false; ws?.close(); },
  };
}

// Build avatar element (hex frame) — same DOM shape across overlays.
export function vlrAvatar(user) {
  const wrap = document.createElement("div");
  wrap.className = "vlr-avatar";
  if (user?.avatar) {
    const img = document.createElement("img");
    img.src = user.avatar;
    img.alt = "";
    img.onerror = () => img.replaceWith(_fallback(user));
    wrap.appendChild(img);
  } else {
    wrap.appendChild(_fallback(user));
  }
  return wrap;
}

function _fallback(user) {
  const el = document.createElement("div");
  el.className = "vlr-avatar-fallback";
  el.textContent = (user?.nickname || user?.unique_id || "?").slice(0, 2).toUpperCase();
  return el;
}

// Apply preview background when ?bg=1 is set.
// Inject a theme stylesheet when ?theme=name is set.
// Override panel opacity with ?solid=N (0-100) — higher = more opaque.
const VALID_THEMES = new Set(["valorant", "cyberpunk", "pastel", "synthwave", "minimal"]);
export function vlrPreview() {
  const p = new URLSearchParams(location.search);
  if (p.has("bg")) document.body.classList.add("preview");

  const theme = p.get("theme");
  if (theme && VALID_THEMES.has(theme)) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `/themes/${theme}.css`;
    link.dataset.theme = theme;
    document.head.appendChild(link);
  }

  // Manual opacity override — useful if 50% default too transparent on bright streams.
  const solid = parseInt(p.get("solid") || "0", 10);
  if (solid > 0 && solid <= 100) {
    const a = (solid / 100).toFixed(2);
    const style = document.createElement("style");
    style.textContent = `:root {
      --panel: rgba(33, 37, 44, ${a});
      --panel-strong: rgba(33, 37, 44, ${a});
      --panel-soft: rgba(33, 37, 44, ${Math.max(0, solid - 20) / 100});
    }`;
    document.head.appendChild(style);
  }
}

// Helper: set body[data-state] from a Hub status payload.
export function vlrApplyStatus(msg, statusTextEl) {
  if (msg.type === "hello" || msg.type === "status") {
    const state = msg.state || msg.connection_state;
    if (state) document.body.dataset.state = state;
    if (statusTextEl) {
      statusTextEl.textContent =
        state === "connected"    ? "Live"        :
        state === "reconnecting" ? "Reconnecting" :
        state === "disconnected" ? "Offline"     :
        state === "connecting"   ? "Connecting"  :
                                   "Standby";
    }
  }
}

// Safe text fragment with @mention/#hashtag highlighting (no innerHTML).
export function vlrTextFragment(text) {
  const frag = document.createDocumentFragment();
  const parts = String(text ?? "").split(/(\s+|[@#][\p{L}\p{N}_.]+)/u);
  for (const part of parts) {
    if (!part) continue;
    if (/^@[\p{L}\p{N}_.]+/u.test(part)) {
      const s = document.createElement("span"); s.className = "mention"; s.textContent = part; frag.appendChild(s);
    } else if (/^#[\p{L}\p{N}_.]+/u.test(part)) {
      const s = document.createElement("span"); s.className = "hash"; s.textContent = part; frag.appendChild(s);
    } else {
      frag.appendChild(document.createTextNode(part));
    }
  }
  return frag;
}

// Compact integer formatter: 12,345 → "12,345"; 1,200,000 → "1.2M".
export function vlrFormat(n) {
  n = Number(n) || 0;
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
  if (n >= 10_000)    return (n / 1_000).toFixed(1).replace(/\.0$/, "") + "K";
  return n.toLocaleString("en-US");
}

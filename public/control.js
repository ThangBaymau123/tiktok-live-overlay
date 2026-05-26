import { vlrConnect, vlrApplyStatus, vlrFormat } from "/shared/ws.js";

const OVERLAYS = [
  { id: "chat",   title: "Chat",   desc: "Bình luận realtime, highlight @mention và #hashtag." },
  { id: "gifts",  title: "Gifts",  desc: "Alert lớn + top gifter podium." },
  { id: "events", title: "Events", desc: "Follow / share / join feed phía trên." },
  { id: "stats",  title: "Stats",  desc: "Viewers, likes, diamonds, uptime." },
  { id: "goal",   title: "Goal",   desc: "Progress bar diamond/like." },
  { id: "marquee", title: "Marquee", desc: "Ticker chạy dưới đáy — comment/follow/gift/share/join. Add ?comments=0 để tắt chat." },
  { id: "voice",  title: "Voice",  desc: "TTS đa giọng — chọn voice + lang trong panel; lưu localStorage. Click Kích hoạt.", utility: true },
];

const el = (id) => document.getElementById(id);

// ── Elements
const $username = el("username");
const $hint = el("connect-hint");
const $statusText = el("status-text");
const $statusTarget = el("status-target");
const $log = el("event-log");
const $toast = el("toast");

const stats = {
  viewers: el("s-viewers"),
  likes:   el("s-likes"),
  diamonds:el("s-diamonds"),
  comments:el("s-comments"),
  follows: el("s-follows"),
  shares:  el("s-shares"),
  uptime:  el("s-uptime"),
};

const goal = {
  label:  el("g-label"),
  type:   el("g-type"),
  target: el("g-target"),
  cur:    el("g-cur"),
  tgt:    el("g-tgt"),
  pct:    el("g-pct"),
  fill:   el("g-fill"),
};

let startedAt = Date.now() / 1000;

// ── Render overlay cards ───────────────────────────────────────
renderOverlayCards();
function renderOverlayCards() {
  const container = el("overlay-cards");
  container.innerHTML = "";
  OVERLAYS.forEach((o) => {
    const url = `${location.origin}/overlay/${o.id}`;
    const card = document.createElement("div");
    card.className = "overlay-card" + (o.utility ? " is-utility" : "");
    card.innerHTML = `
      <div class="overlay-head">
        <h3>${o.title}</h3>
        ${o.utility ? '<span class="overlay-badge">utility</span>' : ""}
      </div>
      <div class="desc">${o.desc}</div>
      <div class="url">
        <input readonly value="${url}" />
        <div class="url-actions">
          <button data-copy="${url}" title="Copy URL">Copy</button>
          <button data-open="${url}" title="Mở preview">Open</button>
        </div>
      </div>
    `;
    container.appendChild(card);
  });
  container.addEventListener("click", (e) => {
    const t = e.target;
    if (!(t instanceof HTMLElement)) return;
    if (t.dataset.copy) {
      navigator.clipboard.writeText(buildUrl(t.dataset.copy, { preview: false }))
        .then(() => toast("URL copied"));
    }
    if (t.dataset.open) {
      window.open(buildUrl(t.dataset.open, { preview: true }), "_blank");
    }
  });
}

// Compose URL with optional ?sound=1, ?theme=name, ?bg=1 (preview only).
function buildUrl(baseUrl, { preview = false } = {}) {
  const parts = [];
  if (preview) parts.push("bg=1");
  if (document.getElementById("opt-sound")?.checked) parts.push("sound=1");
  const theme = document.getElementById("opt-theme")?.value;
  if (theme) parts.push("theme=" + encodeURIComponent(theme));
  return parts.length === 0 ? baseUrl : `${baseUrl}?${parts.join("&")}`;
}

// ── REST helpers ───────────────────────────────────────────────
async function api(path, body) {
  const opts = body
    ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
    : {};
  const res = await fetch(path, opts);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

// ── Initial state from REST (fast first paint) ─────────────────
api("/api/status").then((s) => {
  if (s.config?.username) {
    const u = s.config.username.replace(/^@/, "");
    $username.value = u;
    $statusTarget.textContent = "@" + u;
  }
  if (s.config?.goal) {
    goal.label.value  = s.config.goal.label || "STREAM GOAL";
    goal.type.value   = s.config.goal.type || "diamonds";
    goal.target.value = s.config.goal.target || "";
  }
  if (s.config?.display) applyDisplayConfig(s.config.display);
  applyState(s.connection_state);
  applyStats(s.stats);
}).catch(() => {});

// ── Display toggles ────────────────────────────────────────────
const toggleEls = document.querySelectorAll("#display-toggles input[type=checkbox]");
function applyDisplayConfig(display) {
  for (const cb of toggleEls) {
    const k = cb.dataset.key;
    if (k in display) cb.checked = !!display[k];
  }
}
async function pushDisplayConfig() {
  const display = {};
  for (const cb of toggleEls) display[cb.dataset.key] = cb.checked;
  try {
    await api("/api/display", display);
    toast("DISPLAY UPDATED");
  } catch { toast("UPDATE FAILED", true); }
}
toggleEls.forEach(cb => cb.addEventListener("change", pushDisplayConfig));

// Per-type counters next to each toggle.
const countEls = {
  comments: document.getElementById("t-comments"),
  gifts:    document.getElementById("t-gifts"),
  likes:    document.getElementById("t-likes"),
  follows:  document.getElementById("t-follows"),
  shares:   document.getElementById("t-shares"),
  joins:    document.getElementById("t-joins"),
};

// ── WS for live updates ────────────────────────────────────────
// Coalesce DOM writes with rAF + drop log entries when offscreen.
let pendingStats = null;
let pendingGoal = null;
let pendingViewers = null;
let pendingLogs = [];
let renderScheduled = false;

vlrConnect({
  onEvent: (msg) => {
    vlrApplyStatus(msg, $statusText);

    if (msg.type === "hello" || msg.type === "status") {
      if (msg.config?.username) $statusTarget.textContent = formatTarget(msg.config.username);
      else if (msg.type === "status" && msg.user) $statusTarget.textContent = formatTarget(msg.user);
      if (msg.connection_state) applyState(msg.connection_state);
      else if (msg.state) applyState(msg.state);
    }

    if (msg.type === "hello" || msg.type === "stats") pendingStats = msg.stats;
    if (msg.type === "hello" && msg.config?.display) applyDisplayConfig(msg.config.display);
    if (msg.type === "display_config" && msg.display) applyDisplayConfig(msg.display);
    if (msg.goal) pendingGoal = msg.goal;
    if (msg.type === "viewers") pendingViewers = msg.total;

    // Cap pending log buffer too — don't queue more than 200 between frames.
    if (pendingLogs.length < 200) pendingLogs.push(msg);

    scheduleRender();
  },
});

function scheduleRender() {
  if (renderScheduled) return;
  renderScheduled = true;
  requestAnimationFrame(() => {
    renderScheduled = false;
    if (pendingStats)   { applyStats(pendingStats); pendingStats = null; }
    if (pendingGoal)    { applyGoal(pendingGoal); pendingGoal = null; }
    if (pendingViewers !== null) { stats.viewers.textContent = vlrFormat(pendingViewers); pendingViewers = null; }
    // Flush log batch in one DOM operation (DocumentFragment).
    if (pendingLogs.length > 0) {
      flushLogs(pendingLogs);
      pendingLogs = [];
    }
  });
}

function applyState(state) {
  document.body.dataset.state = state;
  $statusText.textContent =
    state === "connected"    ? "Live"        :
    state === "reconnecting" ? "Reconnecting" :
    state === "disconnected" ? "Offline"     :
    state === "connecting"   ? "Connecting"  :
                               "Standby";
}

function applyStats(s) {
  if (!s) return;
  if (s.started_at) startedAt = s.started_at;
  stats.viewers.textContent  = vlrFormat(s.viewers ?? 0);
  stats.likes.textContent    = vlrFormat(s.likes_total ?? 0);
  stats.diamonds.textContent = vlrFormat(s.diamonds_total ?? 0);
  stats.comments.textContent = vlrFormat(s.comment_count ?? 0);
  stats.follows.textContent  = vlrFormat(s.follow_count ?? 0);
  stats.shares.textContent   = vlrFormat(s.share_count ?? 0);

  // Mirror counts next to each display toggle.
  countEls.comments.textContent = vlrFormat(s.comment_count ?? 0);
  countEls.likes.textContent    = vlrFormat(s.likes_total ?? 0);
  countEls.follows.textContent  = vlrFormat(s.follow_count ?? 0);
  countEls.shares.textContent   = vlrFormat(s.share_count ?? 0);
  // Joins/gifts: stats don't track every join (no counter) — leave gifts to leaderboard sum.
  countEls.gifts.textContent = vlrFormat((s.leaderboard || []).reduce((a, b) => a + b.diamonds, 0));
}

function applyGoal(g) {
  goal.cur.textContent = vlrFormat(g.current ?? 0);
  goal.tgt.textContent = vlrFormat(g.target ?? 0);
  const pct = Math.round((g.ratio || 0) * 100);
  goal.pct.textContent = pct + "%";
  goal.fill.style.width = pct + "%";
}

function formatTarget(u) { return u?.startsWith("@") ? u : "@" + (u || "—"); }

// ── Uptime ticker
setInterval(() => {
  const s = Math.max(0, Math.floor(Date.now() / 1000 - startedAt));
  const h = String(Math.floor(s / 3600)).padStart(2, "0");
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const sec = String(s % 60).padStart(2, "0");
  stats.uptime.textContent = `${h}:${m}:${sec}`;
}, 1000);

// ── Event log (last 60) — batched insert per frame ─────────────
const LOG_MAX = 60;

function flushLogs(batch) {
  // Filter out synthetic + dedupe within batch.
  const items = batch.filter((m) => m.type !== "hello" && m.type !== "stats");
  if (items.length === 0) return;

  // If burst is larger than the visible log size, only keep the newest N.
  const keep = items.slice(-LOG_MAX);
  const frag = document.createDocumentFragment();
  for (let i = keep.length - 1; i >= 0; i--) frag.appendChild(buildLogRow(keep[i]));

  $log.insertBefore(frag, $log.firstChild);
  while ($log.children.length > LOG_MAX) $log.lastChild.remove();
}

function buildLogRow(msg) {
  const li = document.createElement("li");
  const ts = new Date(msg.t || Date.now());
  const time = `${pad(ts.getHours())}:${pad(ts.getMinutes())}:${pad(ts.getSeconds())}`;

  const t = document.createElement("span");
  t.className = "ts"; t.textContent = time;

  const kind = document.createElement("span");
  kind.className = `kind ${msg.type}`;
  kind.textContent = msg.type.toUpperCase();

  const body = document.createElement("span");
  body.className = "body";
  body.textContent = describe(msg);

  li.append(t, kind, body);
  return li;
}

const pad = (n) => String(n).padStart(2, "0");

function describe(msg) {
  switch (msg.type) {
    case "comment": return `${msg.user?.nickname || "?"}: ${msg.comment}`;
    case "gift":    return `${msg.user?.nickname || "?"} → ${msg.gift?.name} ×${msg.gift?.repeat_count || 1} (${msg.gift?.total_diamonds || 0}💎)`;
    case "follow":  return `${msg.user?.nickname || "?"} followed`;
    case "share":   return `${msg.user?.nickname || "?"} shared` + (msg.users_joined ? ` (+${msg.users_joined})` : "");
    case "join":    return `${msg.user?.nickname || "?"} joined`;
    case "like":    return `${msg.user?.nickname || "?"} +${msg.count} likes`;
    case "viewers": return `viewers: ${msg.total}`;
    case "status":  return `state: ${msg.state}${msg.in_ ? ` (retry in ${msg.in_}s)` : ""}${msg.error ? ` — ${msg.error}` : ""}`;
    case "goal_config": return `goal updated`;
    default:        return JSON.stringify(msg).slice(0, 120);
  }
}

// ── Toast helper ───────────────────────────────────────────────
let toastTimer;
function toast(text, isError = false) {
  $toast.textContent = text;
  $toast.classList.toggle("error", isError);
  $toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $toast.classList.remove("show"), 2200);
}

// ── Form handlers ──────────────────────────────────────────────
el("connect-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const raw = $username.value.trim().replace(/^@+/, "");
  if (!raw) {
    $hint.classList.add("error");
    $hint.textContent = "Cần nhập username trước khi connect.";
    return;
  }
  $hint.classList.remove("error");
  $hint.textContent = "Đang gửi lệnh connect…";
  try {
    await api("/api/connect", { username: "@" + raw });
    $statusTarget.textContent = "@" + raw;
    toast("CONNECTING…");
  } catch (err) {
    $hint.classList.add("error");
    $hint.textContent = "Lỗi: " + err.message;
    toast("CONNECT FAILED", true);
  }
});

el("btn-disconnect").addEventListener("click", async () => {
  try {
    await api("/api/disconnect");
    toast("DISCONNECTED");
  } catch (err) { toast("DISCONNECT FAILED", true); }
});

el("btn-reset-stats").addEventListener("click", async () => {
  try {
    await api("/api/reset-stats");
    toast("STATS RESET");
  } catch (err) { toast("RESET FAILED", true); }
});

el("goal-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const target = parseInt(goal.target.value, 10) || 0;
  try {
    await api("/api/goal", {
      label: goal.label.value || "STREAM GOAL",
      type:  goal.type.value,
      target,
    });
    toast("GOAL UPDATED");
  } catch (err) { toast("GOAL FAILED", true); }
});

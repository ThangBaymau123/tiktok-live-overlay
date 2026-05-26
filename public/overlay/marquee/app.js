// ──────────────────────────────────────────────────────────────────
// Marquee — bottom news-ticker style overlay.
//
// Scrolls comments / follows / gifts / shares / joins from right to left.
// Placeholder pills only fill the queue when nothing else is flowing, so
// real events surface within seconds instead of waiting behind a long buffer.
//
// URL params:
//   ?speed=60      — px/sec scroll speed (10–300, default 60)
//   ?comments=0    — hide chat comments (default: show)
//   ?maxlen=80     — truncate comment text past N chars (default 80)
//   ?placeholder=… — text used when nothing is flowing (default "Lắng nghe events…")
// ──────────────────────────────────────────────────────────────────

import { vlrConnect, vlrPreview } from "/shared/ws.js";

vlrPreview();

const params = new URLSearchParams(location.search);
const SPEED         = Math.max(10, Math.min(300, parseFloat(params.get("speed") || "60")));
const PLACEHOLDER   = params.get("placeholder") || "Lắng nghe events…";
const SHOW_COMMENTS = params.get("comments") !== "0";
const COMMENT_MAX   = Math.max(20, Math.min(200, parseInt(params.get("maxlen") || "80", 10)));
const MAX_ITEMS     = 60;

const container = document.getElementById("marquee");
const track     = document.getElementById("track");
let offset = 0;
let lastFrame = performance.now();

// Seed one placeholder so the bar isn't empty on first paint.
track.appendChild(makePlaceholder());

function tick(now) {
  // Clamp dt on tab-resume so we don't fast-forward 30 minutes of scroll.
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  offset += SPEED * dt;

  // Drop items fully off the left edge; subtract their width from offset.
  while (track.firstElementChild) {
    const w = track.firstElementChild.getBoundingClientRect().width;
    if (offset >= w) {
      offset -= w;
      track.firstElementChild.remove();
    } else break;
  }

  // Pad with a placeholder when the buffer ahead of the viewport gets thin.
  // Keeping the buffer small (~half a viewport) means real events surface
  // within ~3s at default speed instead of half a minute.
  const containerW = container.clientWidth;
  const aheadOfView = track.scrollWidth - offset - containerW;
  if (aheadOfView < containerW * 0.5) {
    track.appendChild(makePlaceholder());
  }

  track.style.transform = `translateX(${-offset}px)`;

  // Cap memory — placeholders evict themselves as the track scrolls.
  while (track.children.length > MAX_ITEMS) track.lastElementChild.remove();

  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

vlrConnect({
  onEvent: (msg) => {
    let item = null;
    if      (msg.type === "follow")  item = makeItem("is-follow",  nickOf(msg), "đã follow");
    else if (msg.type === "gift")    item = makeGift(msg);
    else if (msg.type === "share")   item = makeItem("is-share",   nickOf(msg), "chia sẻ live");
    else if (msg.type === "join")    item = makeItem("is-join",    nickOf(msg), "vào live");
    else if (msg.type === "comment" && SHOW_COMMENTS) item = makeComment(msg);
    if (!item) return;

    // Strip trailing placeholders so the real event shows up next instead
    // of waiting behind a queue of "Lắng nghe events…" pills.
    while (track.lastElementChild?.classList.contains("is-placeholder")) {
      track.lastElementChild.remove();
    }
    track.appendChild(item);
  },
});

function makeGift(msg) {
  const name = msg.gift?.name || "gift";
  const cnt  = msg.gift?.repeat_count || 1;
  return makeItem("is-gift", nickOf(msg), `tặng ${name}`, cnt > 1 ? `×${cnt}` : null);
}

function makeComment(msg) {
  const raw = (msg.comment || "").trim();
  if (!raw) return null;
  const text = raw.length > COMMENT_MAX ? raw.slice(0, COMMENT_MAX - 1) + "…" : raw;

  const wrap = document.createElement("span");
  wrap.className = "m-item is-comment";

  const n = document.createElement("span");
  n.className = "m-nick";
  n.textContent = nickOf(msg);
  wrap.appendChild(n);

  const colon = document.createElement("span");
  colon.className = "m-action";
  colon.textContent = ":";
  wrap.appendChild(colon);

  const c = document.createElement("span");
  c.className = "m-comment";
  c.textContent = text;
  wrap.appendChild(c);

  const s = document.createElement("span");
  s.className = "m-sep";
  s.textContent = "▶";
  wrap.appendChild(s);
  return wrap;
}

function nickOf(msg) {
  return msg.user?.nickname || msg.user?.unique_id || "anon";
}

function makeItem(klass, name, action, extra) {
  const wrap = document.createElement("span");
  wrap.className = `m-item ${klass}`;

  const n = document.createElement("span");
  n.className = "m-nick";
  n.textContent = name;
  wrap.appendChild(n);

  const a = document.createElement("span");
  a.className = "m-action";
  a.textContent = action;
  wrap.appendChild(a);

  if (extra) {
    const e = document.createElement("span");
    e.className = "m-extra";
    e.textContent = extra;
    wrap.appendChild(e);
  }

  const s = document.createElement("span");
  s.className = "m-sep";
  s.textContent = "▶";
  wrap.appendChild(s);
  return wrap;
}

function makePlaceholder() {
  const wrap = document.createElement("span");
  wrap.className = "m-item is-placeholder";

  const a = document.createElement("span");
  a.className = "m-action";
  a.textContent = PLACEHOLDER;
  wrap.appendChild(a);

  const s = document.createElement("span");
  s.className = "m-sep";
  s.textContent = "▶";
  wrap.appendChild(s);
  return wrap;
}

// ──────────────────────────────────────────────────────────────────
// Marquee — bottom news-ticker style overlay.
//
// Scrolls follows / gifts / shares / joins from right to left in a
// continuous loop. Placeholder pills keep the bar moving when events
// are quiet so the track never empties mid-scroll.
//
// URL params:
//   ?speed=60      — px/sec scroll speed (default 60)
//   ?placeholder=… — text used when no events (default "Lắng nghe events…")
// ──────────────────────────────────────────────────────────────────

import { vlrConnect, vlrPreview } from "/shared/ws.js";

vlrPreview();

const params = new URLSearchParams(location.search);
const SPEED = Math.max(10, Math.min(300, parseFloat(params.get("speed") || "60")));
const PLACEHOLDER = params.get("placeholder") || "Lắng nghe events…";
const MAX_ITEMS = 40;

const container = document.getElementById("marquee");
const track     = document.getElementById("track");
let offset = 0;
let lastFrame = performance.now();

// Pre-fill so the bar isn't empty on first paint.
for (let i = 0; i < 4; i++) track.appendChild(makePlaceholder());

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

  // Keep at least 2× viewport of content queued so scrolling never stalls.
  const target = container.clientWidth * 2;
  let guard = 0;
  while (track.scrollWidth < target && guard++ < 20) {
    track.appendChild(makePlaceholder());
  }

  track.style.transform = `translateX(${-offset}px)`;

  // Cap memory — real events evict placeholders over time anyway.
  while (track.children.length > MAX_ITEMS) track.lastElementChild.remove();

  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

vlrConnect({
  onEvent: (msg) => {
    let item = null;
    if      (msg.type === "follow") item = makeItem("is-follow", nickOf(msg), "đã follow");
    else if (msg.type === "gift")   item = makeGift(msg);
    else if (msg.type === "share")  item = makeItem("is-share",  nickOf(msg), "chia sẻ live");
    else if (msg.type === "join")   item = makeItem("is-join",   nickOf(msg), "vào live");
    if (item) track.appendChild(item);
  },
});

function makeGift(msg) {
  const name = msg.gift?.name || "gift";
  const cnt  = msg.gift?.repeat_count || 1;
  return makeItem("is-gift", nickOf(msg), `tặng ${name}`, cnt > 1 ? `×${cnt}` : null);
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

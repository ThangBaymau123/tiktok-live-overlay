import { vlrConnect, vlrPreview, vlrFormat } from "/shared/ws.js";

vlrPreview();

const els = {
  viewers:  document.getElementById("v-viewers"),
  likes:    document.getElementById("v-likes"),
  diamonds: document.getElementById("v-diamonds"),
  comments: document.getElementById("v-comments"),
  follows:  document.getElementById("v-follows"),
  shares:   document.getElementById("v-shares"),
  uptime:   document.getElementById("v-uptime"),
};

let startedAt = Date.now() / 1000;
let latestStats = null;
let rafScheduled = false;

vlrConnect({
  onEvent: (msg) => {
    if (msg.type === "hello" || msg.type === "stats") {
      latestStats = msg.stats || {};
      if (latestStats.started_at) startedAt = latestStats.started_at;
      scheduleRender();
    } else if (msg.type === "viewers") {
      if (!latestStats) latestStats = {};
      latestStats.viewers = msg.total;
      scheduleRender();
    }
  },
});

// Coalesce many messages per frame into a single DOM write. On viral
// streams stats messages come in bursts — without batching every message
// triggered 6 layout flushes + 6 bump-animation restarts.
function scheduleRender() {
  if (rafScheduled) return;
  rafScheduled = true;
  requestAnimationFrame(() => {
    rafScheduled = false;
    const s = latestStats || {};
    bump(els.viewers,  vlrFormat(s.viewers ?? 0));
    bump(els.likes,    vlrFormat(s.likes_total ?? 0));
    bump(els.diamonds, vlrFormat(s.diamonds_total ?? 0));
    bump(els.comments, vlrFormat(s.comment_count ?? 0));
    bump(els.follows,  vlrFormat(s.follow_count ?? 0));
    bump(els.shares,   vlrFormat(s.share_count ?? 0));
  });
}

function bump(el, text) {
  if (el.textContent === text) return;
  el.textContent = text;
  const tile = el.closest(".tile");
  tile.classList.remove("bump");
  void tile.offsetWidth;
  tile.classList.add("bump");
}

setInterval(() => {
  const s = Math.max(0, Math.floor(Date.now() / 1000 - startedAt));
  const h = String(Math.floor(s / 3600)).padStart(2, "0");
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const sec = String(s % 60).padStart(2, "0");
  els.uptime.textContent = `${h}:${m}:${sec}`;
}, 1000);

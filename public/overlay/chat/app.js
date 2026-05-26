import { vlrConnect, vlrAvatar, vlrPreview, vlrApplyStatus, vlrTextFragment } from "/shared/ws.js";

vlrPreview();

// Visible window of comments. With justify-content: flex-end, newest = bottom.
const MAX_CARDS = 20;
// Insert per frame cap — when server bursts past rate limit, render gradually
// instead of choking the main thread.
const MAX_INSERT_PER_FRAME = 3;

const feed = document.getElementById("feed");
const targetEl = document.getElementById("target");
const statusText = document.getElementById("status-text");

let pending = [];           // queued comment renders awaiting next frame
let rafScheduled = false;

vlrConnect({
  onEvent: (msg) => {
    vlrApplyStatus(msg, statusText);
    if (msg.config?.username) targetEl.textContent = formatTarget(msg.config.username);
    else if (msg.type === "status" && msg.user) targetEl.textContent = formatTarget(msg.user);

    if (msg.type === "comment") pending.push({ kind: "comment", msg });
    else if (msg.type === "gift") pending.push({ kind: "gift", msg });
    else if (msg.type === "follow") pending.push({ kind: "follow", msg });
    else if (msg.type === "share") pending.push({ kind: "share", msg });
    else return;

    // Drop oldest pending if queue grows huge — server limits should prevent
    // this, but be defensive.
    if (pending.length > 60) pending = pending.slice(-60);

    if (!rafScheduled) {
      rafScheduled = true;
      requestAnimationFrame(flush);
    }
  },
});

function flush() {
  rafScheduled = false;
  if (pending.length === 0) return;

  const frag = document.createDocumentFragment();
  const slice = pending.splice(0, MAX_INSERT_PER_FRAME);
  for (const item of slice) frag.appendChild(buildCard(item));

  feed.appendChild(frag);

  // Trim excess from the top so total stays at MAX_CARDS.
  while (feed.children.length > MAX_CARDS) feed.firstElementChild.remove();

  // If more pending, schedule again.
  if (pending.length > 0) {
    rafScheduled = true;
    requestAnimationFrame(flush);
  }
}

function buildCard({ kind, msg }) {
  let tag, variant, fragment;
  switch (kind) {
    case "comment": {
      const cls = classifyComment(msg.comment, msg.user);
      tag = cls.tag; variant = cls.variant;
      fragment = vlrTextFragment(msg.comment);
      break;
    }
    case "gift": {
      tag = `GIFT ${msg.gift.total_diamonds || msg.gift.diamond_count || ""}💎`;
      variant = "is-gift";
      fragment = document.createDocumentFragment();
      fragment.appendChild(document.createTextNode("đã tặng "));
      const s = document.createElement("strong");
      s.style.color = "var(--gold)";
      s.textContent = msg.gift.name || "gift";
      fragment.appendChild(s);
      if (msg.gift.repeat_count > 1) {
        const x = document.createElement("span");
        x.style.color = "var(--cyan)";
        x.textContent = ` ×${msg.gift.repeat_count}`;
        fragment.appendChild(x);
      }
      break;
    }
    case "follow":
      tag = "FOLLOW"; variant = "is-green";
      fragment = document.createDocumentFragment();
      fragment.appendChild(document.createTextNode("đã follow streamer"));
      break;
    case "share":
      tag = "SHARE"; variant = "is-red";
      fragment = document.createDocumentFragment();
      fragment.appendChild(document.createTextNode("đã chia sẻ live"));
      break;
  }
  return makeCardEl(msg.user, tag, variant, fragment);
}

function makeCardEl(user, tag, variant, fragment) {
  const card = document.createElement("article");
  card.className = `vlr-card card vlr-anim-slide ${variant || ""}`;
  card.appendChild(vlrAvatar(user));

  const body = document.createElement("div");
  body.className = "body";

  const row = document.createElement("div");
  row.className = "row";

  const nick = document.createElement("span");
  nick.className = "nickname";
  nick.textContent = user?.nickname || user?.unique_id || "anon";
  row.appendChild(nick);

  if (tag) {
    const t = document.createElement("span");
    t.className = "tag";
    t.textContent = tag;
    row.appendChild(t);
  }

  const text = document.createElement("div");
  text.className = "text";
  text.appendChild(fragment);

  body.appendChild(row);
  body.appendChild(text);
  card.appendChild(body);
  return card;
}

function formatTarget(u) { return u?.startsWith("@") ? u : "@" + (u || "—"); }

// ─────────────────────────────────────────────────────────────
// classifyComment(comment, user) → { tag, variant }
//   variant: "is-cmd" | "is-gift" | "is-red" | "is-green" | null
// MOD beats CMD beats ASK so moderator commands still read as MOD.
// Commands: comments starting with ! / or . followed by a word.
// ─────────────────────────────────────────────────────────────
const CMD_RE = /^[!/.]([\p{L}\p{N}_-]{1,16})/u;

function classifyComment(comment, user) {
  const c = (comment || "").trim();
  if (user?.is_moderator) return { tag: "MOD", variant: "is-gift" };
  const m = c.match(CMD_RE);
  if (m) return { tag: "!" + m[1].toUpperCase(), variant: "is-cmd" };
  if (c.endsWith("?")) return { tag: "ASK", variant: null };
  return { tag: null, variant: null };
}

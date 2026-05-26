import { vlrConnect, vlrAvatar, vlrPreview, vlrFormat } from "/shared/ws.js";
import { sound } from "/shared/sound.js";

vlrPreview();

// Thresholds for what qualifies as "spotlight-worthy".
// ?diamonds=50 to override gift threshold via URL.
const params = new URLSearchParams(location.search);
const GIFT_DIAMOND_THRESHOLD = parseInt(params.get("diamonds") || "10", 10);
const HOLD_MS = parseInt(params.get("hold") || "4500", 10);
const SHOW_FOLLOWS = params.get("follows") !== "0";

const spot = document.getElementById("spot");
const tag = document.getElementById("spot-tag");
const avatar = document.getElementById("spot-avatar");
const user = document.getElementById("spot-user");
const text = document.getElementById("spot-text");

let showing = false;
let queue = [];   // {kind, msg, priority}

vlrConnect({
  onEvent: (msg) => {
    if (msg.type === "gift" && (msg.gift.total_diamonds || 0) >= GIFT_DIAMOND_THRESHOLD) {
      enqueue({ kind: "gift", msg, priority: 10 + msg.gift.total_diamonds });
    } else if (msg.type === "follow" && SHOW_FOLLOWS) {
      enqueue({ kind: "follow", msg, priority: 3 });
    }
    // (share / big comments could be added — keep narrow by default)
  },
});

function enqueue(item) {
  queue.push(item);
  // Keep only 3 most important pending.
  queue.sort((a, b) => b.priority - a.priority);
  queue = queue.slice(0, 3);
  drain();
}

async function drain() {
  if (showing) return;
  showing = true;
  while (queue.length > 0) await present(queue.shift());
  showing = false;
}

function present({ kind, msg }) {
  return new Promise((done) => {
    spot.className = "spot kind-" + kind;
    avatar.innerHTML = "";
    const inner = vlrAvatar(msg.user);
    while (inner.firstChild) avatar.appendChild(inner.firstChild);

    user.textContent = msg.user?.nickname || msg.user?.unique_id || "anon";
    text.innerHTML = ""; // clear

    if (kind === "gift") {
      sound.gift({ big: (msg.gift.total_diamonds || 0) >= 100 });
      tag.textContent = "Big Gift";
      text.appendChild(document.createTextNode("đã tặng "));
      const em = document.createElement("span");
      em.className = "em";
      em.textContent = msg.gift.name + (msg.gift.repeat_count > 1 ? ` ×${msg.gift.repeat_count}` : "");
      text.appendChild(em);
      const dia = document.createElement("span");
      dia.style.color = "var(--text-muted)";
      dia.textContent = `  · ${vlrFormat(msg.gift.total_diamonds || 0)} 💎`;
      text.appendChild(dia);
    } else if (kind === "follow") {
      sound.follow();
      tag.textContent = "New Follower";
      text.textContent = "vừa bấm follow streamer";
    }

    spot.classList.remove("bye");
    void spot.offsetWidth;
    spot.classList.add("show");

    setTimeout(() => {
      spot.classList.remove("show");
      spot.classList.add("bye");
      setTimeout(done, 280);
    }, HOLD_MS);
  });
}

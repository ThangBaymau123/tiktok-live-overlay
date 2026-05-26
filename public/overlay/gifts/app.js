import { vlrConnect, vlrAvatar, vlrPreview, vlrApplyStatus, vlrFormat } from "/shared/ws.js";
import { sound } from "/shared/sound.js";

vlrPreview();

const alertEl   = document.getElementById("alert");
const aAvatar   = document.getElementById("alert-avatar");
const aUser     = document.getElementById("alert-user");
const aGift     = document.getElementById("alert-gift");
const aCombo    = document.getElementById("alert-combo");
const aDiamonds = document.getElementById("alert-diamonds");
const podiumList = document.getElementById("podium-list");
const targetEl = document.getElementById("target");
const statusText = document.getElementById("status-text");

// Cap queue tight — overlay is for big-moment events, not noise.
const MAX_QUEUE = 4;
let alertQueue = [];
let showing = false;

vlrConnect({
  onEvent: (msg) => {
    vlrApplyStatus(msg, statusText);
    if (msg.config?.username) targetEl.textContent = formatTarget(msg.config.username);
    else if (msg.type === "status" && msg.user) targetEl.textContent = formatTarget(msg.user);

    if (msg.type === "hello" || msg.type === "stats") {
      renderPodium(msg.stats?.leaderboard || []);
    }
    if (msg.type === "gift") {
      sound.gift({ big: (msg.gift.total_diamonds || 0) >= 100 });
      alertQueue.push(msg);
      if (alertQueue.length > MAX_QUEUE) {
        alertQueue.sort((a, b) => (b.gift.total_diamonds || 0) - (a.gift.total_diamonds || 0));
        alertQueue = alertQueue.slice(0, MAX_QUEUE);
      }
      drainQueue();
    }
  },
});

function formatTarget(u) { return u?.startsWith("@") ? u : "@" + (u || "—"); }

async function drainQueue() {
  if (showing) return;
  showing = true;
  while (alertQueue.length > 0) await showAlert(alertQueue.shift());
  showing = false;
}

function showAlert(msg) {
  return new Promise((done) => {
    aUser.textContent = msg.user?.nickname || msg.user?.unique_id || "anon";
    aGift.textContent = msg.gift.name || "gift";
    aCombo.textContent = msg.gift.repeat_count || 1;
    aDiamonds.textContent = `${vlrFormat(msg.gift.total_diamonds || 0)} 💎`;

    aAvatar.innerHTML = "";
    const inner = vlrAvatar(msg.user);
    while (inner.firstChild) aAvatar.appendChild(inner.firstChild);

    alertEl.classList.remove("bye");
    void alertEl.offsetWidth;
    alertEl.classList.add("show");

    // Modest hold time, scale slightly by value.
    const hold = Math.min(3500, 1600 + (msg.gift.total_diamonds || 0) * 3);
    setTimeout(() => {
      alertEl.classList.remove("show");
      alertEl.classList.add("bye");
      setTimeout(done, 220);
    }, hold);
  });
}

function renderPodium(list) {
  podiumList.innerHTML = "";
  if (!list || list.length === 0) {
    const li = document.createElement("li");
    li.className = "podium-empty";
    li.textContent = "chưa có gift";
    podiumList.appendChild(li);
    return;
  }
  list.slice(0, 5).forEach((entry, i) => {
    const li = document.createElement("li");
    li.className = "podium-row";
    if (i === 0) li.classList.add("is-gold");
    else if (i === 1) li.classList.add("is-silver");
    else if (i === 2) li.classList.add("is-bronze");

    const rank = document.createElement("span");
    rank.className = "podium-rank";
    rank.textContent = String(i + 1).padStart(2, "0");

    const avatarWrap = document.createElement("div");
    avatarWrap.className = "podium-avatar";
    const inner = vlrAvatar({ avatar: entry.avatar, nickname: entry.nickname, unique_id: entry.unique_id });
    while (inner.firstChild) avatarWrap.appendChild(inner.firstChild);

    const name = document.createElement("span");
    name.className = "podium-name";
    name.textContent = entry.nickname || entry.unique_id;

    const score = document.createElement("span");
    score.className = "podium-score";
    score.textContent = `${vlrFormat(entry.diamonds)}💎`;

    li.append(rank, avatarWrap, name, score);
    podiumList.appendChild(li);
  });
}

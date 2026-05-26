// ──────────────────────────────────────────────────────────────────
// Quest Board — co-op missions driven by stream events.
// Viewers contribute to shared goals. No teams, no losers, no winners.
// Every cycle: 4 random quests pulled from a pool; complete all to
// trigger a cycle-clear splash. Targets scale with each cycle done.
// ──────────────────────────────────────────────────────────────────

import { vlrConnect, vlrPreview, vlrFormat } from "/shared/ws.js";
import { sound } from "/shared/sound.js";

vlrPreview();

const params = new URLSearchParams(location.search);
const SLOTS = Math.max(2, Math.min(6, parseInt(params.get("slots") || "4", 10)));

// Quest templates. {kind, label, icon, baseTarget, scaleMult}
// baseTarget = target lần đầu; mỗi cycle hoàn thành toàn bộ → ×scaleMult.
const TEMPLATES = [
  { kind: "likes",    label: "Đạt {n} likes",         icon: "♥", baseTarget: 50,  scale: 1.5 },
  { kind: "likes",    label: "Spam {n} likes",        icon: "♥", baseTarget: 100, scale: 1.4 },
  { kind: "likes",    label: "Liên tục {n} likes",    icon: "♥", baseTarget: 200, scale: 1.3 },
  { kind: "comments", label: "Có {n} bình luận",       icon: "✎", baseTarget: 30,  scale: 1.4 },
  { kind: "comments", label: "Chat {n} comment",       icon: "✎", baseTarget: 60,  scale: 1.35 },
  { kind: "gifts",    label: "Gom {n} 💎",             icon: "◆", baseTarget: 50,  scale: 1.4 },
  { kind: "gifts",    label: "Tích {n} 💎",            icon: "◆", baseTarget: 100, scale: 1.35 },
  { kind: "follows",  label: "Nhận {n} follow mới",    icon: "✦", baseTarget: 5,   scale: 1.4 },
  { kind: "follows",  label: "Welcome {n} follower",   icon: "✦", baseTarget: 10,  scale: 1.3 },
  { kind: "shares",   label: "Đạt {n} share",          icon: "↗", baseTarget: 3,   scale: 1.4 },
  { kind: "any",      label: "Tổng {n} events",         icon: "✸", baseTarget: 150, scale: 1.35 },
];

// ── State ────────────────────────────────────────────────────────
let cycle = 1;
let cleared = 0;
let quests = [];   // {id, kind, label, icon, target, current, complete}
let nextId = 1;

const listEl = document.getElementById("quest-list");
const cycleEl = document.getElementById("cycle");
const clearedEl = document.getElementById("cleared");
const splashEl = document.getElementById("cycle-splash");
const splashSub = document.getElementById("cycle-splash-sub");

seedCycle();

// ── Event hookup ─────────────────────────────────────────────────
vlrConnect({
  onEvent: (msg) => {
    let kind = null, amount = 0;
    switch (msg.type) {
      case "like":    kind = "likes";    amount = msg.count || 1; break;
      case "comment": kind = "comments"; amount = 1; break;
      case "gift":    kind = "gifts";    amount = msg.gift?.total_diamonds || 0; break;
      case "follow":  kind = "follows";  amount = 1; break;
      case "share":   kind = "shares";   amount = 1; break;
      default: return;
    }
    if (amount <= 0) return;
    applyProgress(kind, amount);
  },
});

function applyProgress(kind, amount) {
  let any = false;
  for (const q of quests) {
    if (q.complete) continue;
    if (q.kind === kind || q.kind === "any") {
      q.current += amount;
      any = true;
      if (q.current >= q.target) markComplete(q);
      else renderQuest(q);
    }
  }
  if (any && allComplete()) onCycleClear();
}

function markComplete(q) {
  q.complete = true;
  q.current = q.target;
  cleared += 1;
  clearedEl.textContent = cleared;
  sound.follow();  // pleasant chime
  renderQuest(q);

  // After fade animation, replace with a fresh quest (if cycle isn't fully done).
  setTimeout(() => {
    if (!allComplete()) {
      const idx = quests.indexOf(q);
      if (idx >= 0) {
        const fresh = spawnQuest();
        quests[idx] = fresh;
        renderQuest(fresh);
      }
    }
  }, 1700);
}

function allComplete() {
  return quests.length > 0 && quests.every(q => q.complete);
}

function onCycleClear() {
  sound.defeat();   // celebration flourish
  splashSub.textContent = `Cycle ${cycle} hoàn thành · ${cleared} missions cleared`;
  splashEl.classList.remove("show");
  void splashEl.offsetWidth;
  splashEl.classList.add("show");

  // Reset for next cycle after splash.
  setTimeout(() => {
    cycle += 1;
    cycleEl.textContent = `Cycle ${cycle}`;
    seedCycle();
  }, 2800);
}

// ── Cycle / quest spawning ───────────────────────────────────────
function seedCycle() {
  quests = [];
  const picked = pickDistinct(TEMPLATES, SLOTS);
  for (const t of picked) quests.push(buildQuestFrom(t));
  renderAll();
}

function spawnQuest() {
  // Avoid duplicating kinds currently incomplete.
  const activeKinds = quests.filter(q => !q.complete).map(q => q.kind);
  const candidates = TEMPLATES.filter(t => !activeKinds.includes(t.kind));
  const pool = candidates.length > 0 ? candidates : TEMPLATES;
  return buildQuestFrom(pool[Math.floor(Math.random() * pool.length)]);
}

function buildQuestFrom(t) {
  const target = Math.round(t.baseTarget * Math.pow(t.scale, cycle - 1));
  return {
    id: nextId++,
    kind: t.kind,
    icon: t.icon,
    label: t.label.replace("{n}", vlrFormat(target)),
    target,
    current: 0,
    complete: false,
  };
}

function pickDistinct(arr, n) {
  // Prefer distinct kinds.
  const seen = new Set();
  const out = [];
  const shuffled = arr.slice().sort(() => Math.random() - 0.5);
  for (const t of shuffled) {
    if (seen.has(t.kind)) continue;
    out.push(t);
    seen.add(t.kind);
    if (out.length === n) break;
  }
  // Fill rest if we ran out of distinct kinds.
  while (out.length < n) out.push(arr[Math.floor(Math.random() * arr.length)]);
  return out;
}

// ── Render ───────────────────────────────────────────────────────
function renderAll() {
  listEl.innerHTML = "";
  for (const q of quests) listEl.appendChild(buildQuestEl(q));
}

function renderQuest(q) {
  const el = document.querySelector(`[data-qid="${q.id}"]`);
  if (!el) {
    listEl.appendChild(buildQuestEl(q));
    return;
  }
  el.querySelector(".quest-bar-fill").style.width = Math.min(100, q.current / q.target * 100) + "%";
  el.querySelector(".quest-progress-text").textContent = `${vlrFormat(q.current)} / ${vlrFormat(q.target)}`;
  el.classList.toggle("complete", q.complete);
}

function buildQuestEl(q) {
  const li = document.createElement("li");
  li.className = `quest kind-${q.kind}` + (q.complete ? " complete" : "");
  li.dataset.qid = q.id;
  li.innerHTML = `
    <div class="quest-icon">${q.icon}</div>
    <div class="quest-name"></div>
    <div class="quest-progress-text"></div>
    <div class="quest-bar"><div class="quest-bar-fill"></div></div>
  `;
  li.querySelector(".quest-name").textContent = q.label;
  li.querySelector(".quest-progress-text").textContent = `${vlrFormat(q.current)} / ${vlrFormat(q.target)}`;
  li.querySelector(".quest-bar-fill").style.width = Math.min(100, q.current / q.target * 100) + "%";
  return li;
}

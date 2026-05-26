import { vlrConnect, vlrPreview, vlrFormat } from "/shared/ws.js";
import { sound } from "/shared/sound.js";

vlrPreview();

// ── Boss config — Fluent Emoji 3D sprites via jsdelivr CDN ──
// MIT licensed, illustrated style. Each entry: name + sprite + palette
// theme (used by .boss-sprite[data-theme] CSS for aura color).
const FLUENT = "https://cdn.jsdelivr.net/gh/microsoft/fluentui-emoji@main/assets";
const BOSSES = [
  { name: "Quỷ Đầu Lửa",          img: `${FLUENT}/Ogre/3D/ogre_3d.png`,                                           theme: "fire" },
  { name: "Bóng Tối Ăn Hồn",      img: `${FLUENT}/Ghost/3D/ghost_3d.png`,                                         theme: "shadow" },
  { name: "Hổ Vương Núi Xa",      img: `${FLUENT}/Tiger%20face/3D/tiger_face_3d.png`,                             theme: "tiger" },
  { name: "Mãng Xà Cửu Đầu",      img: `${FLUENT}/Dragon%20face/3D/dragon_face_3d.png`,                           theme: "serpent" },
  { name: "Quái Vật Ngoài Hành Tinh", img: `${FLUENT}/Alien%20monster/3D/alien_monster_3d.png`,                   theme: "ice" },
  { name: "Khủng Long Bạo Chúa",  img: `${FLUENT}/T-rex/3D/t-rex_3d.png`,                                         theme: "thunder" },
  { name: "Tiểu Yêu Tinh Quái",   img: `${FLUENT}/Goblin/3D/goblin_3d.png`,                                       theme: "shadow" },
  { name: "Rồng Thiên Sấm",       img: `${FLUENT}/Dragon/3D/dragon_3d.png`,                                       theme: "thunder" },
  { name: "Quỷ Hài Hài Hước",     img: `${FLUENT}/Smiling%20face%20with%20horns/3D/smiling_face_with_horns_3d.png`, theme: "shadow" },
  { name: "Đầu Lâu Cổ Đại",       img: `${FLUENT}/Skull/3D/skull_3d.png`,                                         theme: "ice" },
];
const BASE_HP = parseInt(new URLSearchParams(location.search).get("hp") || "300", 10);
const HP_SCALE = 1.5;

// Damage table per event type.
const DMG = { like: 1, comment: 2, share: 30, follow: 50 };
const GIFT_PER_DIAMOND = 10;

// ── State ──────────────────────────────────────────────────
let level = 1;
let maxHp = BASE_HP;
let hp = BASE_HP;
let damageBy = new Map();  // uid -> { name, total }
let hits = 0;              // counts toward shake/animation cooldown

const hpFill = document.getElementById("hp-fill");
const hpCur = document.getElementById("hp-cur");
const hpMax = document.getElementById("hp-max");
const bossName = document.getElementById("boss-name");
const bossSprite = document.getElementById("boss-sprite");
const bossImg = document.getElementById("boss-img");
const dmgLayer = document.getElementById("dmg-layer");
const huntersList = document.getElementById("hunters-list");
const defeatEl = document.getElementById("defeat");
const defeatSub = document.getElementById("defeat-sub");

render();

vlrConnect({
  onEvent: (msg) => {
    switch (msg.type) {
      case "like":    return applyDamage(DMG.like * (msg.count || 1), msg.user, "like");
      case "comment": return applyDamage(DMG.comment, msg.user, "comment");
      case "share":   return applyDamage(DMG.share, msg.user, "share");
      case "follow":  return applyDamage(DMG.follow, msg.user, "follow");
      case "gift":    return applyDamage((msg.gift.total_diamonds || 1) * GIFT_PER_DIAMOND, msg.user, "gift");
    }
  },
});

function applyDamage(amount, user, kind) {
  if (hp <= 0) return;
  hp = Math.max(0, hp - amount);
  trackDamage(user, amount);
  spawnDamageNumber(amount, kind);
  shakeBoss();
  sound.bossHit();
  render();

  if (hp === 0) onDefeated();
}

function trackDamage(user, amount) {
  if (!user) return;
  const uid = user.unique_id || "anon";
  const e = damageBy.get(uid) || { name: user.nickname || user.unique_id || "anon", total: 0 };
  e.total += amount;
  e.name = user.nickname || e.name;
  damageBy.set(uid, e);
}

function spawnDamageNumber(amount, kind) {
  const el = document.createElement("div");
  let cls = "dmg";
  if (kind === "follow") cls += " follow";
  else if (kind === "like") cls += " like";
  else if (amount >= 200) cls += " huge";
  else if (amount >= 50) cls += " big";

  el.className = cls;
  el.textContent = (kind === "follow" ? "+" : "-") + vlrFormat(amount);
  const rect = bossSprite.getBoundingClientRect();
  const layerRect = dmgLayer.getBoundingClientRect();
  // Random offset around the boss center.
  const cx = rect.left - layerRect.left + rect.width / 2 + (Math.random() * 80 - 40);
  const cy = rect.top  - layerRect.top  + 40 + Math.random() * 40;
  el.style.left = cx + "px";
  el.style.top  = cy + "px";
  el.style.transform = "translate(-50%, 0)";
  dmgLayer.appendChild(el);
  setTimeout(() => el.remove(), 1200);
}

function shakeBoss() {
  hits++;
  // Only restart shake animation every few hits — fewer GPU reflows.
  if (hits % 3 !== 1) return;
  bossSprite.classList.remove("hit");
  void bossSprite.offsetWidth;
  bossSprite.classList.add("hit");
}

function render() {
  hpCur.textContent = vlrFormat(hp);
  hpMax.textContent = vlrFormat(maxHp);
  hpFill.style.width = (hp / maxHp * 100) + "%";
  const b = BOSSES[(level - 1) % BOSSES.length];
  bossName.textContent = `Lvl ${level} · ${b.name}`;
  bossSprite.dataset.theme = b.theme;
  // Only swap src if it changed (avoid repaint flicker every render call).
  if (bossImg.dataset.src !== b.img) {
    bossImg.src = b.img;
    bossImg.dataset.src = b.img;
    bossImg.alt = b.name;
  }
  renderHunters();
}

function renderHunters() {
  huntersList.innerHTML = "";
  const top = [...damageBy.values()].sort((a, b) => b.total - a.total).slice(0, 5);
  if (top.length === 0) {
    const li = document.createElement("li");
    li.className = "hunter-empty";
    li.textContent = "Chưa có hunter";
    huntersList.appendChild(li);
    return;
  }
  top.forEach((h, i) => {
    const li = document.createElement("li");
    li.className = "hunter";
    const rank = document.createElement("span");
    rank.className = "rank";
    rank.textContent = String(i + 1).padStart(2, "0");
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = h.name;
    const dmg = document.createElement("span");
    dmg.className = "dmg-total";
    dmg.textContent = vlrFormat(h.total);
    li.append(rank, name, dmg);
    huntersList.appendChild(li);
  });
}

function onDefeated() {
  sound.defeat();
  const winners = [...damageBy.values()].sort((a, b) => b.total - a.total);
  const top = winners[0];
  defeatSub.textContent = top ? `Top Hunter: ${top.name} · ${vlrFormat(top.total)} dmg` : "—";
  defeatEl.classList.remove("show");
  void defeatEl.offsetWidth;
  defeatEl.classList.add("show");

  // Level up after defeat splash. Scale HP, reset damage tally so new boss
  // has a fresh leaderboard for fairness.
  setTimeout(() => {
    level += 1;
    maxHp = Math.floor(BASE_HP * Math.pow(HP_SCALE, level - 1));
    hp = maxHp;
    damageBy = new Map();
    render();
  }, 2400);
}

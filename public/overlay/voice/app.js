// ──────────────────────────────────────────────────────────────────
// Voice — TTS announcer overlay using Web Speech API.
//
// Reads follow / big gift / share / comment events out loud.
//
// Templates (URL params, %20 for space):
//   ?follow=Cảm ơn {nick} đã follow         — follow message
//   ?gift={nick} tặng {gift} nhân {count}    — gift message
//   ?share={nick} đã chia sẻ live            — share message ("" disables)
//   ?comment={nick} chat {comment}           — comment message ("" disables, default off)
//   ?minDiamonds=5                            — min gift value to read
//   ?lang=vi-VN                               — speech language
//   ?rate=1                                   — speech rate (0.5-2)
//   ?pitch=1                                  — speech pitch (0-2)
//   ?volume=1                                 — volume (0-1)
// ──────────────────────────────────────────────────────────────────

import { vlrConnect } from "/shared/ws.js";

const params = new URLSearchParams(location.search);
const cfg = {
  follow:       params.get("follow")  || "Cảm ơn {nick} đã follow",
  gift:         params.get("gift")    || "{nick} tặng {gift} nhân {count}",
  share:        params.get("share")   || "",       // empty = disabled
  comment:      params.get("comment") || (params.get("comments") === "1" ? "{nick} chat {comment}" : ""),
  minDiamonds:  parseInt(params.get("minDiamonds") || "5", 10),
  lang:         params.get("lang")    || "vi-VN",
  rate:         parseFloat(params.get("rate")   || "1"),
  pitch:        parseFloat(params.get("pitch")  || "1"),
  volume:       parseFloat(params.get("volume") || "1"),
};

const hud   = document.getElementById("hud");
const hint  = document.getElementById("hint");
const last  = document.getElementById("last");
const lang  = document.getElementById("lang");
const btn   = document.getElementById("activate");

lang.textContent = cfg.lang;

let enabled = false;
let queue = [];
let speaking = false;
let voice = null;
let stats = { spoken: 0, dropped: 0, events: 0 };

function pickVoice() {
  const voices = speechSynthesis.getVoices();
  if (voices.length === 0) return null;
  // Best: exact lang match (e.g. "vi-VN")
  let v = voices.find(v => v.lang === cfg.lang);
  if (v) return v;
  // Next: language family match (e.g. "vi*")
  const family = cfg.lang.split("-")[0];
  v = voices.find(v => v.lang.startsWith(family));
  if (v) return v;
  // Fallback: first available voice (e.g. "en-US")
  return voices[0];
}

function updateHUD() {
  const v = voice;
  if (!enabled) {
    last.innerHTML = `<span style="color: var(--text-muted)"><i>Chưa kích hoạt</i></span>`;
    return;
  }
  const langOk = v && (v.lang === cfg.lang || v.lang.startsWith(cfg.lang.split("-")[0]));
  if (!langOk) {
    last.innerHTML = `<span style="color: var(--accent-warm)">⚠ Không có voice ${cfg.lang} · dùng fallback <b>${v?.name || "?"}</b> (${v?.lang || "?"})</span>`;
  } else {
    last.innerHTML = `<span style="color: var(--accent-success)">✓ Voice: <b>${v.name}</b> (${v.lang})</span> · <span style="color: var(--text-muted)">spoken ${stats.spoken} / events ${stats.events}</span>`;
  }
}

// Voices load async — refresh when they arrive.
speechSynthesis.addEventListener("voiceschanged", () => {
  voice = pickVoice();
  if (enabled) updateHUD();
});
voice = pickVoice();
updateHUD();

btn.addEventListener("click", () => {
  enabled = true;
  hud.classList.remove("muted");
  hint.style.display = "none";
  voice = pickVoice();
  updateHUD();
  // Speak welcome to confirm audio path works.
  enqueue("Giọng đọc đã sẵn sàng");
});

vlrConnect({
  onEvent: (msg) => {
    if (!enabled) return;
    stats.events++;
    let text = null;
    if (msg.type === "follow") {
      text = format(cfg.follow, { nick: nickOf(msg) });
    } else if (msg.type === "gift") {
      if ((msg.gift?.total_diamonds || 0) < cfg.minDiamonds) return;
      text = format(cfg.gift, {
        nick: nickOf(msg),
        gift: msg.gift?.name || "quà",
        count: msg.gift?.repeat_count || 1,
        diamonds: msg.gift?.total_diamonds || 0,
      });
    } else if (msg.type === "share" && cfg.share) {
      text = format(cfg.share, { nick: nickOf(msg) });
    } else if (msg.type === "comment" && cfg.comment) {
      text = format(cfg.comment, { nick: nickOf(msg), comment: msg.comment || "" });
    }
    if (text) enqueue(text);
    updateHUD();
  },
});

function nickOf(msg) {
  return msg.user?.nickname || msg.user?.unique_id || "ẩn danh";
}

function format(tpl, vars) {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}

function enqueue(text) {
  if (queue.length > 4) {
    // Drop oldest, keep only most recent N.
    queue = queue.slice(-4);
    stats.dropped++;
  }
  queue.push(text);
  drain();
}

function drain() {
  if (speaking || queue.length === 0) return;
  const text = queue.shift();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang   = cfg.lang;
  utter.rate   = clamp(cfg.rate, 0.5, 2);
  utter.pitch  = clamp(cfg.pitch, 0, 2);
  utter.volume = clamp(cfg.volume, 0, 1);
  if (voice) utter.voice = voice;
  utter.onend   = () => { speaking = false; stats.spoken++; updateHUD(); drain(); };
  utter.onerror = (e) => { speaking = false; console.warn("TTS error:", e.error); drain(); };
  speaking = true;
  speechSynthesis.speak(utter);
}

function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }

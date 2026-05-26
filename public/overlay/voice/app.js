// ──────────────────────────────────────────────────────────────────
// Voice — invisible-ish TTS announcer overlay.
// Uses Web Speech API (synth) to read follow / big gift events out loud
// so streamer can react without dropping focus on game.
//
// Templates (URL params, %20 for space):
//   ?follow=Cảm ơn {nick} đã follow         — follow announcement template
//   ?gift={nick} tặng {gift} ×{count}        — gift announcement template
//   ?share={nick} đã chia sẻ live            — share announcement template
//   ?minDiamonds=5                            — minimum gift value to announce
//   ?lang=vi-VN                               — speech language code
//   ?rate=1                                   — speech rate (0.5 - 2)
//   ?pitch=1                                  — speech pitch (0 - 2)
//   ?volume=1                                 — volume (0 - 1)
//
// Place {nick}, {gift}, {count}, {diamonds} in templates as needed.
// ──────────────────────────────────────────────────────────────────

import { vlrConnect } from "/shared/ws.js";

const params = new URLSearchParams(location.search);
const cfg = {
  follow:       params.get("follow") || "Cảm ơn {nick} đã follow",
  gift:         params.get("gift")   || "{nick} tặng {gift} nhân {count}",
  share:        params.get("share")  || "",                       // empty = disabled
  minDiamonds:  parseInt(params.get("minDiamonds") || "5", 10),
  lang:         params.get("lang")   || "vi-VN",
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

// Find best Vietnamese voice when available. Voices load async in some browsers.
function pickVoice() {
  const voices = speechSynthesis.getVoices();
  if (voices.length === 0) return null;
  return voices.find(v => v.lang === cfg.lang)
      || voices.find(v => v.lang.startsWith(cfg.lang.split("-")[0]))
      || voices[0];
}
speechSynthesis.addEventListener("voiceschanged", () => { voice = pickVoice(); });

btn.addEventListener("click", () => {
  enabled = true;
  hud.classList.remove("muted");
  hint.style.display = "none";
  voice = pickVoice();
  // Speak welcome to confirm audio path works.
  enqueue("Giọng đọc đã sẵn sàng");
});

vlrConnect({
  onEvent: (msg) => {
    if (!enabled) return;
    if (msg.type === "follow") {
      announce(format(cfg.follow, { nick: nickOf(msg) }));
    } else if (msg.type === "gift") {
      if ((msg.gift?.total_diamonds || 0) < cfg.minDiamonds) return;
      announce(format(cfg.gift, {
        nick: nickOf(msg),
        gift: msg.gift?.name || "quà",
        count: msg.gift?.repeat_count || 1,
        diamonds: msg.gift?.total_diamonds || 0,
      }));
    } else if (msg.type === "share" && cfg.share) {
      announce(format(cfg.share, { nick: nickOf(msg) }));
    }
  },
});

function nickOf(msg) {
  return msg.user?.nickname || msg.user?.unique_id || "ẩn danh";
}

function format(tpl, vars) {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? "");
}

function announce(text) {
  last.textContent = text;
  enqueue(text);
}

function enqueue(text) {
  // Cap queue to prevent backlog spiral on viral streams.
  if (queue.length > 4) queue = queue.slice(-4);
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
  utter.onend = () => { speaking = false; drain(); };
  utter.onerror = () => { speaking = false; drain(); };
  speaking = true;
  speechSynthesis.speak(utter);
}

function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }

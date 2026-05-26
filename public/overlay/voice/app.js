// ──────────────────────────────────────────────────────────────────
// Voice — TTS announcer overlay using Web Speech API.
//
// Reads follow / big gift / share / comment events out loud.
//
// All voice / rate / pitch / volume / language settings are persisted to
// localStorage so an OBS browser source remembers them across restarts.
// URL params still work as initial overrides and as a way to lock the
// voice in OBS (without needing to click).
//
// Templates (URL params, %20 for space):
//   ?follow=Cảm ơn {nick} đã follow         — follow message
//   ?gift={nick} tặng {gift} nhân {count}    — gift message
//   ?share={nick} đã chia sẻ live            — share message ("" disables)
//   ?comment={nick} chat {comment}           — comment message ("" disables, default off)
//   ?minDiamonds=5                            — min gift value to read
//   ?lang=vi-VN                               — filter voices by language
//   ?voice=Microsoft%20HoaiMy%20Online        — pick a specific voice by name
//   ?rate=1                                   — speech rate (0.5-2)
//   ?pitch=1                                  — speech pitch (0-2)
//   ?volume=1                                 — volume (0-1)
//   ?autohide=1                               — collapse the settings panel after activation
// ──────────────────────────────────────────────────────────────────

import { vlrConnect } from "/shared/ws.js";

const params = new URLSearchParams(location.search);
const STORE_KEY = "vlr-voice-prefs";

// ── Settings ──────────────────────────────────────────────────────
const stored = loadPrefs();

const cfg = {
  follow:      params.get("follow")  ?? "Cảm ơn {nick} đã follow",
  gift:        params.get("gift")    ?? "{nick} tặng {gift} nhân {count}",
  share:       params.get("share")   ?? "",
  comment:     params.get("comment") ?? (params.get("comments") === "1" ? "{nick} chat {comment}" : ""),
  minDiamonds: parseInt(params.get("minDiamonds") || "5", 10),
  lang:        params.get("lang")    ?? stored.lang  ?? "vi-VN",
  voiceName:   params.get("voice")   ?? stored.voiceName ?? null,
  rate:        clamp(parseFloat(params.get("rate")   ?? stored.rate   ?? 1), 0.5, 2),
  pitch:       clamp(parseFloat(params.get("pitch")  ?? stored.pitch  ?? 1), 0, 2),
  volume:      clamp(parseFloat(params.get("volume") ?? stored.volume ?? 1), 0, 1),
  autohide:    params.get("autohide") === "1",
};

// ── DOM ───────────────────────────────────────────────────────────
const hud         = document.getElementById("hud");
const last        = document.getElementById("last");
const langDisplay = document.getElementById("lang");
const panel       = document.getElementById("panel");
const voiceSelect = document.getElementById("voice-select");
const voiceCount  = document.getElementById("voice-count");
const langInput   = document.getElementById("lang-input");
const rateInput   = document.getElementById("rate-input");
const pitchInput  = document.getElementById("pitch-input");
const volumeInput = document.getElementById("volume-input");
const rateVal     = document.getElementById("rate-val");
const pitchVal    = document.getElementById("pitch-val");
const volumeVal   = document.getElementById("volume-val");
const testBtn     = document.getElementById("test-btn");
const activateBtn = document.getElementById("activate");

// Initial UI sync.
langInput.value   = cfg.lang;
rateInput.value   = cfg.rate;
pitchInput.value  = cfg.pitch;
volumeInput.value = cfg.volume;
rateVal.textContent   = cfg.rate.toFixed(1);
pitchVal.textContent  = cfg.pitch.toFixed(1);
volumeVal.textContent = cfg.volume.toFixed(1);
langDisplay.textContent = cfg.lang;

// ── State ─────────────────────────────────────────────────────────
let enabled  = false;
let queue    = [];
let speaking = false;
let voice    = null;
const stats  = { spoken: 0, dropped: 0, events: 0 };

// ── Voice list ────────────────────────────────────────────────────
function allVoices() {
  return ("speechSynthesis" in window) ? speechSynthesis.getVoices() : [];
}

function buildVoiceSelect() {
  const voices = allVoices();
  const filter = (langInput.value || "").trim().toLowerCase();

  // Group voices by language. Filter if user typed in the filter box.
  const matching = voices.filter(v => !filter || v.lang.toLowerCase().includes(filter));
  const byLang = new Map();
  for (const v of matching) {
    const lang = v.lang || "?";
    if (!byLang.has(lang)) byLang.set(lang, []);
    byLang.get(lang).push(v);
  }

  // Sort: cfg.lang exact first, then family match, then alphabetical.
  const family = cfg.lang.split("-")[0].toLowerCase();
  const sortedLangs = [...byLang.keys()].sort((a, b) => {
    const aE = a === cfg.lang, bE = b === cfg.lang;
    if (aE !== bE) return aE ? -1 : 1;
    const aF = a.toLowerCase().startsWith(family);
    const bF = b.toLowerCase().startsWith(family);
    if (aF !== bF) return aF ? -1 : 1;
    return a.localeCompare(b);
  });

  voiceSelect.innerHTML = "";
  if (sortedLangs.length === 0) {
    const opt = document.createElement("option");
    opt.textContent = filter ? `Không có voice khớp "${filter}"` : "Không có voice nào";
    opt.disabled = true;
    voiceSelect.appendChild(opt);
  }
  for (const lang of sortedLangs) {
    const group = document.createElement("optgroup");
    group.label = lang;
    for (const v of byLang.get(lang)) {
      const opt = document.createElement("option");
      opt.value = v.name;
      opt.textContent = `${v.name}${v.default ? " · default" : ""}${v.localService ? "" : " · online"}`;
      group.appendChild(opt);
    }
    voiceSelect.appendChild(group);
  }
  voiceCount.textContent = String(matching.length);

  // Restore selection: previously-chosen name → first match of cfg.lang → first overall.
  voice = pickInitialVoice(matching);
  if (voice) voiceSelect.value = voice.name;
  updateHUD();
}

function pickInitialVoice(list) {
  if (list.length === 0) return null;
  if (cfg.voiceName) {
    const exact = list.find(v => v.name === cfg.voiceName);
    if (exact) return exact;
  }
  const exactLang = list.find(v => v.lang === cfg.lang);
  if (exactLang) return exactLang;
  const family = cfg.lang.split("-")[0].toLowerCase();
  const familyMatch = list.find(v => v.lang.toLowerCase().startsWith(family));
  return familyMatch || list[0];
}

if ("speechSynthesis" in window) {
  speechSynthesis.addEventListener("voiceschanged", buildVoiceSelect);
  buildVoiceSelect();
} else {
  voiceCount.textContent = "0";
  last.innerHTML = `<span style="color: var(--accent-danger)">Trình duyệt không hỗ trợ Web Speech API.</span>`;
}

// ── Event handlers ────────────────────────────────────────────────
voiceSelect.addEventListener("change", () => {
  const v = allVoices().find(x => x.name === voiceSelect.value);
  if (v) {
    voice = v;
    cfg.voiceName = v.name;
    cfg.lang = v.lang;
    langDisplay.textContent = v.lang;
    savePrefs();
    updateHUD();
  }
});

langInput.addEventListener("input", () => {
  buildVoiceSelect();
});

rateInput.addEventListener("input", () => {
  cfg.rate = parseFloat(rateInput.value);
  rateVal.textContent = cfg.rate.toFixed(1);
  savePrefs();
});
pitchInput.addEventListener("input", () => {
  cfg.pitch = parseFloat(pitchInput.value);
  pitchVal.textContent = cfg.pitch.toFixed(1);
  savePrefs();
});
volumeInput.addEventListener("input", () => {
  cfg.volume = parseFloat(volumeInput.value);
  volumeVal.textContent = cfg.volume.toFixed(1);
  savePrefs();
});

testBtn.addEventListener("click", () => {
  // Test doesn't require activation — it bypasses the queue and speaks immediately.
  if (!("speechSynthesis" in window) || !voice) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(`Xin chào, tôi là ${voice.name}.`);
  u.voice = voice;
  u.lang  = voice.lang;
  u.rate  = clamp(cfg.rate, 0.5, 2);
  u.pitch = clamp(cfg.pitch, 0, 2);
  u.volume = clamp(cfg.volume, 0, 1);
  speechSynthesis.speak(u);
});

activateBtn.addEventListener("click", () => {
  enabled = true;
  hud.classList.remove("muted");
  if (cfg.autohide) panel.classList.add("hide");
  activateBtn.textContent = "Đã kích hoạt";
  activateBtn.disabled = true;
  enqueue("Giọng đọc đã sẵn sàng");
  updateHUD();
});

// ── Event bus ─────────────────────────────────────────────────────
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
        nick:     nickOf(msg),
        gift:     msg.gift?.name || "quà",
        count:    msg.gift?.repeat_count || 1,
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

// ── TTS pipeline ──────────────────────────────────────────────────
function nickOf(msg) {
  return msg.user?.nickname || msg.user?.unique_id || "ẩn danh";
}

function format(tpl, vars) {
  return tpl.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ""));
}

function enqueue(text) {
  if (queue.length > 4) {
    queue = queue.slice(-4);
    stats.dropped++;
  }
  queue.push(text);
  drain();
}

function drain() {
  if (speaking || queue.length === 0 || !voice) return;
  const text = queue.shift();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang   = voice.lang || cfg.lang;
  utter.voice  = voice;
  utter.rate   = clamp(cfg.rate, 0.5, 2);
  utter.pitch  = clamp(cfg.pitch, 0, 2);
  utter.volume = clamp(cfg.volume, 0, 1);
  utter.onend   = () => { speaking = false; stats.spoken++; updateHUD(); drain(); };
  utter.onerror = (e) => { speaking = false; console.warn("TTS error:", e.error); drain(); };
  speaking = true;
  speechSynthesis.speak(utter);
}

function updateHUD() {
  if (!voice) {
    last.innerHTML = `<span style="color: var(--accent-warm)">⚠ Chưa có giọng đọc</span>`;
    return;
  }
  if (!enabled) {
    last.innerHTML = `<span style="color: var(--text-muted)"><i>Sẵn sàng: <b>${voice.name}</b> (${voice.lang}). Bấm Kích hoạt để bắt đầu.</i></span>`;
    return;
  }
  last.innerHTML = `<span style="color: var(--accent-success)">✓ Voice: <b>${voice.name}</b> (${voice.lang})</span> · <span style="color: var(--text-muted)">spoken ${stats.spoken} / events ${stats.events}</span>`;
}

// ── Persistence ───────────────────────────────────────────────────
function loadPrefs() {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) || "{}"); }
  catch { return {}; }
}
function savePrefs() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify({
      voiceName: cfg.voiceName,
      lang:      cfg.lang,
      rate:      cfg.rate,
      pitch:     cfg.pitch,
      volume:    cfg.volume,
    }));
  } catch { /* private mode etc. */ }
}

function clamp(n, min, max) {
  n = Number(n);
  if (Number.isNaN(n)) n = min;
  return Math.min(max, Math.max(min, n));
}

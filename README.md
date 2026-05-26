<!--
  ─────────────────────────────────────────────────────────────
  VLR // FEED  —  README
  Production-grade TikTok Live overlay studio.
  ─────────────────────────────────────────────────────────────
-->

<div align="center">

```
  ██╗   ██╗██╗     ██████╗      ██╗██╗     ███████╗███████╗███████╗██████╗
  ██║   ██║██║     ██╔══██╗    ██╔╝██║     ██╔════╝██╔════╝██╔════╝██╔══██╗
  ██║   ██║██║     ██████╔╝   ██╔╝ ██║     █████╗  █████╗  █████╗  ██║  ██║
  ╚██╗ ██╔╝██║     ██╔══██╗  ██╔╝  ██║     ██╔══╝  ██╔══╝  ██╔══╝  ██║  ██║
   ╚████╔╝ ███████╗██║  ██║ ██╔╝   ███████╗██║     ███████╗███████╗██████╔╝
    ╚═══╝  ╚══════╝╚═╝  ╚═╝ ╚═╝    ╚══════╝╚═╝     ╚══════╝╚══════╝╚═════╝
```

### TikTok Live overlay studio with gamification — for OBS Browser Sources

Dashboard + 8 overlay realtime cho streamer TikTok Live. Co-op mini-games (Boss Battle, Quest Board, Spotlight) kích thích interaction & gift mà không vi phạm policy gambling.

[![CI](https://img.shields.io/github/actions/workflow/status/ThangBaymau123/tiktok-live-overlay/ci.yml?branch=main&label=CI&logo=github)](https://github.com/ThangBaymau123/tiktok-live-overlay/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/ThangBaymau123/tiktok-live-overlay?color=blue)](LICENSE)
[![Node](https://img.shields.io/badge/node-%E2%89%A518-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Stars](https://img.shields.io/github/stars/ThangBaymau123/tiktok-live-overlay?style=flat&logo=github)](https://github.com/ThangBaymau123/tiktok-live-overlay/stargazers)
[![Last commit](https://img.shields.io/github/last-commit/ThangBaymau123/tiktok-live-overlay)](https://github.com/ThangBaymau123/tiktok-live-overlay/commits/main)
[![Latest release](https://img.shields.io/github/v/release/ThangBaymau123/tiktok-live-overlay?include_prereleases&color=orange)](https://github.com/ThangBaymau123/tiktok-live-overlay/releases)

[Quick start](#quick-start) · [Overlays](#overlays) · [Games](#games) · [Dashboard](#dashboard) · [API](#rest-api) · [Customization](#customization)

---

</div>

## Preview

<table>
  <tr>
    <td><img src="docs/screenshots/dashboard.png" alt="Dashboard" /></td>
    <td><img src="docs/screenshots/boss.png" alt="Boss Battle overlay" /></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Dashboard</b> — connect, toggle event types, set goal, copy overlay URLs</sub></td>
    <td align="center"><sub><b>Boss Battle</b> — co-op mini-game: viewer chung tay đánh boss bằng like/gift</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/chat.png" alt="Chat overlay" /></td>
    <td><img src="docs/screenshots/quests.png" alt="Quests overlay" /></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Chat</b> — bình luận realtime, mention/hashtag highlight, anti-OOM rate limit</sub></td>
    <td align="center"><sub><b>Quest Board</b> — 4 missions co-op, target scale theo cycle</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/stats.png" alt="Stats overlay" /></td>
    <td><img src="docs/screenshots/goal.png" alt="Goal overlay" /></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Stats</b> — HUD viewers/likes/diamonds/comments/follows/shares/uptime</sub></td>
    <td align="center"><sub><b>Goal</b> — progress bar diamond/like với animation complete</sub></td>
  </tr>
</table>

## Tính năng

| Module      | Mô tả                                                                       |
| ----------- | --------------------------------------------------------------------------- |
| **Dashboard**    | Đổi username, set goal, xem stats live, copy/open overlay URL — qua browser  |
| **Chat**         | Bình luận realtime, highlight `@mention` + `#hashtag`, badge MOD/ASK    |
| **Gifts**        | Alert lớn center stage + top gifter podium 5 người           |
| **Events**       | Follow / share / join feed phía trên          |
| **Stats**        | HUD tactical với viewers, likes, diamonds, comments, follows, shares, uptime |
| **Goal**         | Progress bar diamond/like goal với animation hoàn thành                      |
| **Boss Battle** ⚔️ | Co-op mini-game — viewer chung tay đánh boss với 10 sprite + 6 theme |
| **Quest Board** ⚒️ | 4 missions song song, complete → cycle mới với target ×1.4         |
| **Spotlight** ✨ | Pin gift lớn / follow ra center stage 4-5s              |
| **Sound effects** | Web Audio synth — gentle tones cho gift/follow/defeat (no .mp3 deps) |
| **Stack**         | Node.js · [tiktok-live-connector](https://github.com/zerodytrash/TikTok-Live-Connector) (vendored) · Fastify · vanilla JS · WebSocket |

Không có build step. Frontend là vanilla ES modules. Chỉnh CSS là apply ngay.

---

## Quick start

### Yêu cầu

- **Node.js 18+** (đã test trên 25)
- Tài khoản TikTok đang **LIVE**

### Cài đặt

```bash
git clone https://github.com/ThangBaymau123/tiktok-live-overlay.git
cd tiktok-live-overlay
npm install
npm start
```

Hoặc dev mode (auto-reload khi sửa file):

```bash
npm run dev
```

Mở dashboard: <http://localhost:8080>

### Cấu hình môi trường (tùy chọn)

```bash
cp .env.example .env
```

```dotenv
TIKTOK_USERNAME=@your_target   # auto-connect khi server khởi động
HTTP_PORT=8080
```

> Khi bạn đổi username từ dashboard, server sẽ lưu vào `config.json` — lần sau khởi động sẽ tự kết nối lại tài khoản đó. `.env` chỉ dùng làm giá trị mặc định ban đầu.

---

## Overlays

Mỗi overlay là 1 URL. Add từng cái vào OBS Browser Source với canvas 1920×1080.

| Overlay   | URL                                  | Khuyến nghị vị trí           |
| --------- | ------------------------------------ | ----------------------------- |
| Chat      | `http://localhost:8080/overlay/chat`  | Góc dưới trái, 460×800        |
| Gifts     | `http://localhost:8080/overlay/gifts` | Toàn màn hình, 1920×1080      |
| Events    | `http://localhost:8080/overlay/events`| Top center, 1200×140          |
| Stats     | `http://localhost:8080/overlay/stats` | Dưới giữa, 1200×120           |
| Goal      | `http://localhost:8080/overlay/goal`  | Trên giữa, 800×100            |

Thêm `?bg=1` vào URL để xem preview với background (không trong suốt) — tiện cho debug ngoài OBS.

### Thêm overlay vào OBS

1. **+** → **Browser** → New
2. URL = một trong những URL trên
3. Width × Height = theo bảng trên
4. **Shutdown source when not visible** → OFF
5. **Refresh browser when scene becomes active** → ON

---

## Games

3 mini-games co-op kích thích interaction — đều **không có PvP / không win-lose binary** để tránh policy moderation TikTok về gambling.

### Boss Battle (`/overlay/boss`)

Viewer cùng đánh boss qua các action thường:

| Event | Damage |
| ----- | ------ |
| Like  | +1 |
| Chat  | +2 |
| Share | +30 |
| Follow | +50 |
| Gift  | +10 × 💎 |

- 10 boss sprites khác nhau (Microsoft Fluent Emoji 3D) — Ogre, Ghost, Tiger, Dragon, Alien, T-Rex…
- HP scale ×1.5 mỗi level — vô tận
- Top Hunters leaderboard realtime
- URL params: `?hp=500` (custom starting HP) · `?sound=1` (enable audio)

### Quest Board (`/overlay/quests`)

4 missions song song từ pool 11 templates (likes/comments/gifts/follows/shares/any). Hoàn thành 1 → mission mới spawn ngay. Clear all 4 → cycle next với target ×1.4.

- URL params: `?slots=6` (6 missions cùng lúc thay vì 4)

### Spotlight (`/overlay/spotlight`)

Pin gift lớn hoặc follow lên center stage 4.5s. Background-friendly — chạy chung với overlay khác.

- URL params: `?diamonds=50` (threshold gift) · `?follows=0` (tắt follow) · `?hold=6000` (thời gian hold ms)

---

## Dashboard

Truy cập `http://localhost:8080`:

- **Connection** — nhập username TikTok, bấm `CONNECT`. Bấm `DISCONNECT` để ngắt.
- **Live Stats** — viewers, likes, diamonds, comments, follows, shares, uptime cập nhật realtime.
- **Stream Goal** — đặt nhãn, chọn metric (diamonds/likes), nhập target. Tất cả overlay `goal` sẽ cập nhật.
- **OBS Browser Sources** — danh sách overlay với nút COPY URL và OPEN preview.
- **Event Log** — 60 event gần nhất, mã màu theo type.

Server ghi cấu hình vào `config.json` — restart vẫn nhớ username và goal.

---

## REST API

| Endpoint               | Method | Body                                                  |
| ---------------------- | ------ | ------------------------------------------------------ |
| `/api/status`         | GET    | —                                                      |
| `/api/connect`        | POST   | `{"username": "@target"}`                              |
| `/api/disconnect`     | POST   | —                                                      |
| `/api/goal`           | POST   | `{"type": "diamonds\|likes", "target": 1000, "label": "..."}` |
| `/api/reset-stats`    | POST   | —                                                      |
| `/ws`                 | WS     | Server → client broadcasts events as JSON              |

Ví dụ thao tác qua curl:

```bash
curl -X POST -H 'Content-Type: application/json' \
  -d '{"username":"@tv_asahi_news"}' \
  http://localhost:8080/api/connect

curl http://localhost:8080/api/status | jq .stats
```

### WebSocket message types

```json
{ "type": "hello",    "config": {...}, "connection_state": "...", "stats": {...}, "goal": {...} }
{ "type": "status",   "state": "connected|reconnecting|disconnected|connecting|idle", "user": "@..." }
{ "type": "comment",  "user": {...}, "comment": "..." }
{ "type": "gift",     "user": {...}, "gift": { "name", "image", "diamond_count", "repeat_count", "total_diamonds", "value_usd" } }
{ "type": "follow",   "user": {...} }
{ "type": "share",    "user": {...}, "users_joined": 0 }
{ "type": "join",     "user": {...}, "member_count": 0 }
{ "type": "like",     "user": {...}, "count": 1, "total": 0 }
{ "type": "viewers",  "total": 0, "anonymous": 0 }
{ "type": "stats",    "stats": {...}, "goal": {...} }
{ "type": "goal_config", "goal": {...} }
```

---

## Customization

### Đổi bảng màu

Sửa biến CSS đầu file `public/shared/vlr.css`:

```css
:root {
  --red:  #ff4655;  /* signature red */
  --cyan: #84e5f4;  /* radiant tech */
  --gold: #ffce5a;  /* gift accent */
}
```

### Logic highlight comment

Sửa hàm `classifyComment()` trong `public/overlay/chat/app.js`:

```js
function classifyComment(comment, user) {
  if (user?.is_moderator) return { tag: "MOD", variant: "is-gift" };
  if (comment.trim().endsWith("?")) return { tag: "QUESTION", variant: null };
  if (/cháy|huyền thoại|gg/i.test(comment)) return { tag: "HYPE", variant: "is-red" };
  return { tag: "CHAT", variant: null };
}
```

`variant` ∈ `is-gift` (gold) · `is-red` · `is-green` · `null`.

### Tốc độ animation

`public/shared/vlr.css` có keyframes `vlr-slide-in`, `vlr-pop`, `vlr-rise`. Đổi `duration` trong các class `.vlr-anim-*`.

### Throttle stats broadcast

Server chỉ flush stats mỗi 500ms (config trong `server.js` qua `Hub.STATS_FLUSH_INTERVAL_MS`). Nếu bạn cần realtime hơn → giảm xuống 250ms, hoặc tăng lên 1000ms để tiết kiệm bandwidth khi stream rất bận.

### Sửa lib TikTok-Live-Connector

Lib được vendor sẵn trong `vendor/tiktok-live-connector/`. Toàn bộ source (`src/`) và build output (`dist/`) đều có trong repo. `package.json` trỏ tới local path qua `file:./vendor/tiktok-live-connector`, nên `npm install` sẽ symlink chứ không tải từ npm registry.

Sửa lib → rebuild:

```bash
npm run vendor:rebuild   # cài deps của lib + build TS → dist/
```

Lý do vendor:
- Source visible & modifiable — fix bug tại chỗ
- Không phụ thuộc npm registry uptime
- Khi TikTok đổi internal API, ta có thể patch ngay mà không đợi maintainer release

---

## Cấu trúc dự án

```
.
├── server.js                # Fastify + tiktok-live-connector bridge
├── package.json
├── .env.example
├── config.json              # auto-generated, persists username + goal
├── vendor/
│   └── tiktok-live-connector/   # Vendored lib source (src + dist committed)
└── public/
    ├── index.html           # Dashboard
    ├── control.css
    ├── control.js
    ├── shared/
    │   ├── vlr.css          # Design tokens + primitives
    │   └── ws.js            # WS client + DOM helpers
    └── overlay/
        ├── chat/      (index.html, style.css, app.js)
        ├── gifts/     (index.html, style.css, app.js)
        ├── events/    (index.html, style.css, app.js)
        ├── stats/     (index.html, style.css, app.js)
        └── goal/      (index.html, style.css, app.js)
```

---

## Troubleshooting

<details>
<summary><b>Server log báo "is not capable of going LIVE"</b></summary>

Tài khoản chưa từng live hoặc đang không live. Đợi tài khoản bật live rồi server sẽ tự reconnect.
</details>

<details>
<summary><b>OBS không hiển thị overlay (trắng đen)</b></summary>

- Đảm bảo `server.py` đang chạy
- Browser Source URL đúng port (8080 mặc định)
- Tick **Shutdown source when not visible** = OFF
- Right-click source → Properties → Refresh
</details>

<details>
<summary><b>WebSocket cứ disconnect liên tục</b></summary>

Server có heartbeat 30s. Nếu vẫn rớt: check firewall, hoặc đổi port qua `HTTP_PORT` trong `.env`.
</details>

<details>
<summary><b>Gift không hiện</b></summary>

TikTokLive lọc gift streakable trong khi đang streak để giảm noise — gift sẽ chỉ hiện 1 lần khi streak kết thúc, với `repeat_count` là tổng.
</details>

---

## Contributing

PR welcome. Ý tưởng đang để dành:

- [ ] Sound effect khi gift lớn (Howler.js)
- [ ] TTS đọc tên người follow / gift (Web Speech API)
- [ ] Custom overlay layout từ dashboard (drag-and-drop)
- [ ] Multi-stream (theo dõi nhiều tài khoản cùng lúc)
- [ ] Docker compose để chạy 1-shot
- [ ] Translation EN / JP

---

## License

MIT — xem [LICENSE](./LICENSE).

## Acknowledgements

- [@zerodytrash/TikTok-Live-Connector](https://github.com/zerodytrash/TikTok-Live-Connector) — Node.js TikTok Live client
- [Fastify](https://fastify.dev/) — HTTP + WebSocket server
- Riot Games — Valorant design language inspiration (không liên quan / không endorse)

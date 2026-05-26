# Contributing

Cảm ơn bạn quan tâm đến VLR // FEED. Project rất chào đón contribution — từ fix typo, sửa CSS, thêm theme, đến viết overlay mới.

## Dev setup

```bash
git clone https://github.com/ThangBaymau123/tiktok-live-overlay.git
cd tiktok-live-overlay
npm install
npm run dev       # auto-reload khi sửa server.js
```

Vendored lib trong `vendor/tiktok-live-connector/`. Nếu sửa src của lib, rebuild:

```bash
npm run vendor:rebuild
```

## Cấu trúc

```
server.js                       # Fastify + WS bridge
public/
├── index.html                  # Dashboard
├── control.{js,css}            # Dashboard logic + style
├── shared/
│   ├── vlr.css                 # Design tokens (CSS variables)
│   ├── ws.js                   # WebSocket client + DOM helpers
│   └── sound.js                # Web Audio synth
├── themes/                     # Theme presets — chỉ override CSS vars
└── overlay/
    ├── chat/  gifts/  events/  stats/  goal/  voice/
    └── {name}/                 # Mỗi overlay 3 file: index.html, style.css, app.js
```

## Quy ước code

- **Vanilla JS / no build step**: frontend ES modules, không Webpack/Vite
- **CSS variables > hardcoded colors**: dùng `var(--accent)` thay vì `#ff4655` để theme presets work
- **Defensive over assertive**: server-side `getattr`-style với fallbacks (lib protobuf data hay đổi shape)
- **Throttle / rate-limit**: viral stream → server đã có token bucket per event type. Khi add overlay mới, đảm bảo client cũng rAF-batch DOM updates
- **No emoji trong code**: trừ khi user-facing string. Comments thuần chữ
- **Vietnamese OK**: hint text, comments, README — Việt hoặc Anh đều được. Cài đặt CSS chú thích thì English

## Thêm overlay mới

1. Tạo `public/overlay/{name}/index.html`, `style.css`, `app.js`
2. Import `vlrConnect`, `vlrPreview`, `vlrApplyStatus` từ `/shared/ws.js`
3. Subscribe events qua `vlrConnect({ onEvent: (msg) => {...} })`
4. Thêm entry vào `OVERLAYS` array trong `public/control.js` để xuất hiện trong dashboard

Mẫu tối thiểu xem `public/overlay/stats/`.

## Thêm theme

1. Tạo `public/themes/{name}.css` chỉ với block `:root { --... }` override
2. Add `{name}` vào `VALID_THEMES` set trong `public/shared/ws.js`
3. Add `<option>` mới trong `public/index.html` dashboard theme dropdown
4. Add tên vào `/api/themes` response trong `server.js`

## Pull request

- 1 PR = 1 thay đổi logic (feature/fix). Nhiều chuyện nhỏ → nhiều PR
- Cập nhật README nếu PR đổi behavior công khai
- CI phải pass trên Node 18/20/22
- Không cần test (project chưa setup test suite — nếu add test, dùng Vitest)

## Báo lỗi

Mở issue dùng template phù hợp:
- **Bug** — code không hoạt động đúng
- **Feature** — đề xuất tính năng
- **Question** — cần help setup

## License

MIT. Khi đóng góp, bạn đồng ý code sẽ dưới license MIT giống repo.

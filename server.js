/**
 * VLR // FEED — TikTok Live multi-overlay studio (Node.js).
 *
 * Single Node process that:
 *  • Manages a TikTokLiveConnection (start / stop / swap username at runtime)
 *  • Broadcasts events to every connected overlay over /ws
 *  • Exposes a REST control API for the dashboard
 *  • Persists user-config (target username, goal) to config.json
 *
 * Mirrors server.py 1:1 to keep frontend (public/) unchanged.
 */

import 'dotenv/config';
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import { TikTokLiveConnection, WebcastEvent, ControlEvent } from 'tiktok-live-connector';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { ok, info, warn, err, dim, startupBanner } from './lib/log.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = join(__dirname, 'public');
const CONFIG_PATH = join(__dirname, 'config.json');
const PKG = JSON.parse(readFileSync(join(__dirname, 'package.json'), 'utf8'));
const PORT = parseInt(process.env.HTTP_PORT || '8080', 10);

// ── Config persistence ────────────────────────────────────────────
const DEFAULT_CONFIG = {
  username: process.env.TIKTOK_USERNAME || '@username_here',
  goal: { type: 'diamonds', target: 1000, label: 'STREAM GOAL' },
  display: {
    comments: true,
    gifts: true,
    likes: false,     // off by default — likes are spam on TikTok
    follows: true,
    shares: true,
    joins: false,     // off by default — joins flood on busy streams
  },
};

function loadConfig() {
  if (existsSync(CONFIG_PATH)) {
    try { return { ...DEFAULT_CONFIG, ...JSON.parse(readFileSync(CONFIG_PATH, 'utf8')) }; }
    catch { return { ...DEFAULT_CONFIG }; }
  }
  return { ...DEFAULT_CONFIG };
}

function saveConfig(cfg) {
  writeFileSync(CONFIG_PATH, JSON.stringify(cfg, null, 2), 'utf8');
}

// ── Live stats ─────────────────────────────────────────────────────
class Stats {
  // On viral streams `topGifters` would grow unbounded (one entry per
  // unique gifter ID). We only ever display the top 5, so evict aggressively.
  static MAX_GIFTERS = 100;

  constructor() { this.reset(); }

  reset() {
    this.startedAt = Date.now() / 1000;
    this.viewers = 0;
    this.likesTotal = 0;
    this.diamondsTotal = 0;
    this.commentCount = 0;
    this.followCount = 0;
    this.shareCount = 0;
    this.topGifters = new Map();
  }

  addGift(user, diamonds) {
    if (diamonds <= 0) return;
    this.diamondsTotal += diamonds;
    const uid = user.unique_id || 'anon';
    const entry = this.topGifters.get(uid) || {
      nickname: user.nickname, unique_id: uid, avatar: user.avatar, diamonds: 0,
    };
    entry.diamonds += diamonds;
    entry.nickname = user.nickname || entry.nickname;
    entry.avatar = user.avatar || entry.avatar;
    this.topGifters.set(uid, entry);

    if (this.topGifters.size > Stats.MAX_GIFTERS) {
      const keep = [...this.topGifters.values()]
        .sort((a, b) => b.diamonds - a.diamonds)
        .slice(0, Math.floor(Stats.MAX_GIFTERS / 2));
      this.topGifters = new Map(keep.map(g => [g.unique_id, g]));
    }
  }

  leaderboard(n = 5) {
    return [...this.topGifters.values()].sort((a, b) => b.diamonds - a.diamonds).slice(0, n);
  }

  snapshot() {
    return {
      started_at: this.startedAt,
      uptime_s: Math.floor(Date.now() / 1000 - this.startedAt),
      viewers: this.viewers,
      likes_total: this.likesTotal,
      diamonds_total: this.diamondsTotal,
      comment_count: this.commentCount,
      follow_count: this.followCount,
      share_count: this.shareCount,
      leaderboard: this.leaderboard(),
    };
  }
}

// ── Token-bucket rate limiter ──────────────────────────────────────
// On viral streams (100+ comments/sec, 50+ likes/sec) we drop excess events
// at the source — they never reach the browser. This is the single biggest
// fix against OOM: browser does ~7 DOM ops per comment, and a 100/sec rate
// would queue 700 DOM ops/sec which the main thread can't keep up with.
class TokenBucket {
  constructor(capacity, refillPerSec) {
    this.capacity = capacity;
    this.refillPerSec = refillPerSec;
    this.tokens = capacity;
    this.last = Date.now();
  }
  take() {
    const now = Date.now();
    const elapsed = (now - this.last) / 1000;
    this.tokens = Math.min(this.capacity, this.tokens + elapsed * this.refillPerSec);
    this.last = now;
    if (this.tokens >= 1) { this.tokens -= 1; return true; }
    return false;
  }
}

// ── Hub ────────────────────────────────────────────────────────────
class Hub {
  // Stats broadcasts are debounced — events dirty the flag, a single
  // flusher emits at most once every STATS_FLUSH_INTERVAL_MS ms.
  static STATS_FLUSH_INTERVAL_MS = 500;

  // Per-event-type rate limits (burst, sustained per second).
  static LIMITS = {
    comment: { burst: 20, rate: 12 },   // ~12 comments/sec sustained
    like:    { burst: 4,  rate: 2 },    // likes are batched anyway
    follow:  { burst: 10, rate: 5 },
    share:   { burst: 6,  rate: 3 },
    join:    { burst: 8,  rate: 4 },
    gift:    { burst: 20, rate: 10 },   // gifts always pass (rarely viral)
  };

  constructor() {
    this.config = loadConfig();
    this.stats = new Stats();
    this.wsClients = new Set();
    this.connection = null;
    this.connectionState = 'idle';
    this.lastError = null;
    this.statsDirty = false;
    this.lastViewerTotal = null;
    this.reconnectBackoff = 5000;
    this.reconnectTimer = null;
    this.flusherTimer = null;
    this.stopping = false;
    this.giftDiamondMap = new Map(); // giftId -> diamond_count cache
    this.buckets = Object.fromEntries(
      Object.entries(Hub.LIMITS).map(([k, v]) => [k, new TokenBucket(v.burst, v.rate)])
    );
    this.dropped = { comment: 0, like: 0, follow: 0, share: 0, join: 0, gift: 0 };
  }

  startFlusher() {
    this.flusherTimer = setInterval(() => {
      if (this.statsDirty && this.wsClients.size > 0) {
        this.statsDirty = false;
        this.broadcast({ type: 'stats', stats: this.stats.snapshot(), goal: this.goalProgress() });
      }
    }, Hub.STATS_FLUSH_INTERVAL_MS);
  }

  stopFlusher() {
    if (this.flusherTimer) clearInterval(this.flusherTimer);
    this.flusherTimer = null;
  }

  markStatsDirty() { this.statsDirty = true; }

  displayOn(kind) {
    return this.config.display?.[kind] !== false;  // default true if missing
  }

  broadcast(payload) {
    payload.t = Date.now();
    if (this.wsClients.size === 0) return;
    const msg = JSON.stringify(payload);
    for (const ws of this.wsClients) {
      if (ws.readyState === 1) {
        try { ws.send(msg); } catch { /* dead socket */ }
      }
    }
  }

  setState(state, extra = {}) {
    this.connectionState = state;
    this.broadcast({ type: 'status', state, user: this.config.username, ...extra });
  }

  statusSnapshot() {
    return {
      connection_state: this.connectionState,
      config: this.config,
      stats: this.stats.snapshot(),
      ws_clients: this.wsClients.size,
      last_error: this.lastError,
    };
  }

  goalProgress() {
    const goal = this.config.goal || {};
    const kind = goal.type || 'diamonds';
    const target = parseInt(goal.target || 0, 10) || 0;
    const current = kind === 'diamonds' ? this.stats.diamondsTotal : this.stats.likesTotal;
    const ratio = target > 0 ? current / target : 0;
    return {
      type: kind,
      label: goal.label || 'STREAM GOAL',
      target,
      current,
      ratio: Math.min(1, Math.max(0, ratio)),
      complete: target > 0 && current >= target,
    };
  }

  async connect(username) {
    if (username && username !== this.config.username) {
      this.config.username = username.trim();
      saveConfig(this.config);
    }
    await this.stop();
    this.stopping = false;
    this.stats.reset();
    this.lastError = null;
    this.reconnectBackoff = 5000;
    this.setState('connecting');
    this._runWithRetry();
  }

  async stop() {
    this.stopping = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.connection) {
      try { await this.connection.disconnect(); } catch { /* ignore */ }
      this.connection = null;
    }
    this.setState('idle');
  }

  async _runWithRetry() {
    if (this.stopping) return;
    const conn = this._makeConnection();
    this.connection = conn;
    try {
      const state = await conn.connect();
      ok(`Connected to ${this.config.username} ${dim(`(room ${state.roomId})`)}`);
      this.setState('connected', { room_id: String(state.roomId) });
      this.reconnectBackoff = 5000;
      // Cache extended gift info (diamond cost lookup).
      try {
        const gifts = await conn.fetchAvailableGifts();
        for (const g of gifts || []) this.giftDiamondMap.set(g.id, g.diamond_count || 0);
      } catch { /* not always available */ }
    } catch (e) {
      this.lastError = e.message || String(e);
      const inSec = Math.floor(this.reconnectBackoff / 1000);
      warn(`TikTok client error: ${this.lastError}. Reconnect in ${inSec}s.`);
      this.setState('reconnecting', { in_: inSec, error: this.lastError });
      this.reconnectTimer = setTimeout(() => this._runWithRetry(), this.reconnectBackoff);
      this.reconnectBackoff = Math.min(this.reconnectBackoff * 2, 60000);
    }
  }

  _makeConnection() {
    let username = this.config.username;
    if (!username.startsWith('@')) username = '@' + username;

    const conn = new TikTokLiveConnection(username, {
      enableExtendedGiftInfo: true,
    });

    conn.on(ControlEvent.DISCONNECTED, () => {
      if (this.stopping) return;
      warn('TikTok disconnected.');
      const inSec = Math.floor(this.reconnectBackoff / 1000);
      this.setState('reconnecting', { in_: inSec });
      this.reconnectTimer = setTimeout(() => this._runWithRetry(), this.reconnectBackoff);
      this.reconnectBackoff = Math.min(this.reconnectBackoff * 2, 60000);
    });

    conn.on(ControlEvent.ERROR, (e) => {
      err('TikTok error:', e?.message || e);
    });

    conn.on(WebcastEvent.CHAT, (data) => {
      // tiktok-live-connector ≥2.x emits raw v3 proto: `content` holds the
      // comment text. Older versions used `comment`. Keep both for safety.
      const text = data.content ?? data.comment ?? '';
      this.stats.commentCount++;
      this.markStatsDirty();
      if (!this.displayOn('comments')) return;
      if (!this.buckets.comment.take()) { this.dropped.comment++; return; }
      this.broadcast({
        type: 'comment',
        user: userPayload(data.user),
        comment: text,
      });
    });

    conn.on(WebcastEvent.GIFT, (data) => {
      // Filter mid-streak: streakable gifts only emit on streak end.
      // v3 proto: data.gift.type ; legacy: data.giftType. repeatEnd is 0/1 (number) in v3.
      const giftType = data.gift?.type ?? data.giftType;
      if (giftType === 1 && !data.repeatEnd) return;

      const repeat = Math.max(parseInt(data.repeatCount ?? 1, 10) || 1, 1);
      const diamondUnit = parseInt(
        data.gift?.diamondCount ??
        data.diamondCount ??
        data.gift?.diamond_count ??
        this.giftDiamondMap.get(data.giftId) ??
        0,
        10,
      ) || 0;
      const totalDiamonds = diamondUnit * repeat;
      const user = userPayload(data.user);
      this.stats.addGift(user, totalDiamonds);
      this.markStatsDirty();

      if (!this.displayOn('gifts')) return;
      this.broadcast({
        type: 'gift',
        user,
        gift: {
          name: data.gift?.name ?? data.giftName ?? 'gift',
          image: extractFirstUrl(data.gift?.image),
          diamond_count: diamondUnit,
          repeat_count: repeat,
          total_diamonds: totalDiamonds,
          value_usd: null,
        },
      });
    });

    conn.on(WebcastEvent.LIKE, (data) => {
      // v3 proto: `count` (number) + `total` (string). Legacy: `likeCount`+`totalLikeCount`.
      const count = parseInt(data.count ?? data.likeCount ?? 1, 10) || 1;
      this.stats.likesTotal += count;
      const totalReported = parseInt(data.total ?? data.totalLikeCount ?? 0, 10) || 0;
      if (totalReported > this.stats.likesTotal) this.stats.likesTotal = totalReported;
      this.markStatsDirty();
      if (!this.displayOn('likes')) return;
      if (!this.buckets.like.take()) { this.dropped.like++; return; }
      this.broadcast({
        type: 'like',
        user: userPayload(data.user),
        count,
        total: this.stats.likesTotal,
      });
    });

    conn.on(WebcastEvent.FOLLOW, (data) => {
      this.stats.followCount++;
      this.markStatsDirty();
      if (!this.displayOn('follows')) return;
      if (!this.buckets.follow.take()) { this.dropped.follow++; return; }
      this.broadcast({ type: 'follow', user: userPayload(data.user) });
    });

    conn.on(WebcastEvent.SHARE, (data) => {
      this.stats.shareCount++;
      this.markStatsDirty();
      if (!this.displayOn('shares')) return;
      if (!this.buckets.share.take()) { this.dropped.share++; return; }
      this.broadcast({
        type: 'share',
        user: userPayload(data.user),
        users_joined: parseInt(data.usersJoined ?? 0, 10) || 0,
      });
    });

    conn.on(WebcastEvent.MEMBER, (data) => {
      if (!this.displayOn('joins')) return;
      if (!this.buckets.join.take()) { this.dropped.join++; return; }
      this.broadcast({
        type: 'join',
        user: userPayload(data.user),
        member_count: parseInt(data.memberCount ?? 0, 10) || 0,
      });
    });

    conn.on(WebcastEvent.ROOM_USER, (data) => {
      // v3 proto: `totalUser` (string). Legacy: `viewerCount` (number).
      const total = parseInt(data.totalUser ?? data.viewerCount ?? data.total ?? 0, 10) || 0;
      this.stats.viewers = total;
      if (total !== this.lastViewerTotal) {
        this.lastViewerTotal = total;
        this.broadcast({ type: 'viewers', total, anonymous: 0 });
        this.markStatsDirty();
      }
    });

    return conn;
  }
}

// ── Helpers ────────────────────────────────────────────────────────
// v3 proto User has `displayId` (the @handle) and `avatarThumb`/`avatarMedium`
// ImageModels. Older legacy shapes used `uniqueId` and `profilePicture`. Try
// both so we keep working across library versions.
function userPayload(user) {
  if (!user) return { nickname: 'anon', unique_id: 'anon', avatar: null };
  const uid = user.displayId || user.uniqueId || 'anon';
  return {
    nickname: user.nickname || uid,
    unique_id: uid,
    avatar:
      extractFirstUrl(user.avatarThumb) ||
      extractFirstUrl(user.avatarMedium) ||
      extractFirstUrl(user.profilePicture) ||
      extractFirstUrl(user.avatar) ||
      null,
    is_moderator: !!(user.isModerator || user.isModeratorOfAnchor),
    is_subscriber: !!user.isSubscriber,
  };
}

function extractFirstUrl(img) {
  if (!img) return null;
  const urls = img.urls || img.url_list || img.m_urls || [];
  return urls[0] || null;
}

// ── HTTP + WS server ───────────────────────────────────────────────
const hub = new Hub();
const fastify = Fastify({ logger: false });

await fastify.register(fastifyWebsocket);
await fastify.register(fastifyStatic, {
  root: PUBLIC_DIR,
  prefix: '/',
  index: ['index.html'],
});

// Explicit listing endpoint so dashboard can populate the theme dropdown.
fastify.get('/api/themes', async () => ({
  themes: ['valorant', 'cyberpunk', 'pastel', 'synthwave', 'minimal'],
}));

// Pretty URL for overlays (no trailing /).
fastify.get('/overlay/:name', async (req, reply) => {
  return reply.sendFile(`overlay/${req.params.name}/index.html`);
});

fastify.get('/api/status', async () => hub.statusSnapshot());

fastify.post('/api/connect', async (req, reply) => {
  const username = ((req.body || {}).username || '').trim();
  if (!username) return reply.code(400).send({ error: 'username required' });
  hub.connect(username);
  return { ok: true, username };
});

fastify.post('/api/disconnect', async () => {
  hub.stop();
  return { ok: true };
});

fastify.post('/api/goal', async (req, reply) => {
  const { type = 'diamonds', target = 0, label = 'STREAM GOAL' } = req.body || {};
  if (!['diamonds', 'likes'].includes(type)) {
    return reply.code(400).send({ error: "type must be 'diamonds' or 'likes'" });
  }
  hub.config.goal = {
    type,
    target: parseInt(target, 10) || 0,
    label: String(label).slice(0, 48),
  };
  saveConfig(hub.config);
  hub.broadcast({ type: 'goal_config', goal: hub.goalProgress() });
  return { ok: true, goal: hub.config.goal };
});

fastify.post('/api/reset-stats', async () => {
  hub.stats.reset();
  hub.broadcast({ type: 'stats', stats: hub.stats.snapshot(), goal: hub.goalProgress() });
  return { ok: true };
});

fastify.post('/api/display', async (req, reply) => {
  const body = req.body || {};
  const allowed = ['comments', 'gifts', 'likes', 'follows', 'shares', 'joins'];
  const current = hub.config.display || {};
  for (const k of allowed) {
    if (k in body) current[k] = !!body[k];
  }
  hub.config.display = current;
  saveConfig(hub.config);
  hub.broadcast({ type: 'display_config', display: hub.config.display });
  return { ok: true, display: hub.config.display };
});

fastify.get('/ws', { websocket: true }, (socket) => {
  hub.wsClients.add(socket);
  info(`Overlay connected ${dim(`(${hub.wsClients.size} active)`)}`);
  socket.send(JSON.stringify({
    type: 'hello',
    config: hub.config,
    connection_state: hub.connectionState,
    stats: hub.stats.snapshot(),
    goal: hub.goalProgress(),
  }));
  socket.on('close', () => {
    hub.wsClients.delete(socket);
    info(`Overlay disconnected ${dim(`(${hub.wsClients.size} active)`)}`);
  });
  socket.on('error', () => hub.wsClients.delete(socket));
});

// ── Startup ────────────────────────────────────────────────────────
hub.startFlusher();
if (hub.config.username && hub.config.username !== '@username_here') {
  hub.connect(hub.config.username);
}

try {
  await fastify.listen({ port: PORT, host: '0.0.0.0' });
  if (process.stdout.isTTY) console.clear();
  console.log(startupBanner({ port: PORT, version: PKG.version }));
} catch (e) {
  err('Failed to start server:', e);
  process.exit(1);
}

// ── Graceful shutdown ──────────────────────────────────────────────
const shutdown = async (signal) => {
  console.log();
  info(`Received ${signal}, shutting down…`);
  hub.stopFlusher();
  await hub.stop();
  await fastify.close();
  process.exit(0);
};
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(ROOT, "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
const PORT = Number(process.env.PORT || 8788);
const UPSTREAM = "https://codelyric.pages.dev";
const CLI_MODE = process.argv.includes("--proxy")
  ? "proxy"
  : process.argv.includes("--offline")
    ? "offline"
    : null;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
};

const DEFAULT_CONFIG = {
  pricing: {
    minExportXu: 0,
    pricePerSecXu: 0,
    maxExportXu: 0,
    signupBonusXu: 0,
    firstTopupBonusXu: 0,
    aiLyricsXu: 0,
    minTopupVnd: 0,
  },
  aiLyrics: false,
  listens: true,
  watermarkText: "made with lyriccode.vn",
  allowCustomWatermark: true,
  upstreamMode: "hybrid", // "hybrid" | "offline" | "proxy"
  adminPassword: process.env.ADMIN_PASSWORD || "admin123",
  sessionSecret: "",
};

function loadDb() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_FILE)) {
    const fresh = {
      config: { ...structuredClone(DEFAULT_CONFIG), sessionSecret: crypto.randomBytes(32).toString("hex") },
      exports: [],
      sounds: {},
    };
    fs.writeFileSync(DB_FILE, JSON.stringify(fresh, null, 2), "utf8");
    return fresh;
  }
  const parsed = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  const cfg = {
    ...structuredClone(DEFAULT_CONFIG),
    ...(parsed.config || {}),
    pricing: { ...DEFAULT_CONFIG.pricing, ...(parsed.config?.pricing || {}) },
  };
  let needsSave = false;
  if (!cfg.sessionSecret) {
    cfg.sessionSecret = crypto.randomBytes(32).toString("hex");
    needsSave = true;
  }
  const out = {
    config: cfg,
    exports: Array.isArray(parsed.exports) ? parsed.exports : [],
    sounds: parsed.sounds || {},
  };
  if (needsSave) fs.writeFileSync(DB_FILE, JSON.stringify(out, null, 2), "utf8");
  return out;
}

const db = loadDb();

function saveDb() {
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmp, DB_FILE);
}

function getUpstreamMode() {
  return CLI_MODE || db.config.upstreamMode || "hybrid";
}

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || "";
  for (const part of raw.split(";")) {
    const idx = part.indexOf("=");
    if (idx > 0) out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function signAdminToken() {
  const payload = Buffer.from(JSON.stringify({ role: "admin", iat: Date.now() })).toString("base64url");
  const key = `${db.config.sessionSecret}:${db.config.adminPassword}`;
  const sig = crypto.createHmac("sha256", key).update(payload).digest("base64url");
  return `${payload}.${sig}`;
}

function isAdmin(req) {
  const token = parseCookies(req).admin_sid;
  if (!token || !token.includes(".")) return false;
  const [payload, sig] = token.split(".", 2);
  const key = `${db.config.sessionSecret}:${db.config.adminPassword}`;
  const expected = crypto.createHmac("sha256", key).update(payload).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function readJson(req) {
  const buf = await readBody(req);
  if (!buf.length) return {};
  try {
    return JSON.parse(buf.toString("utf8"));
  } catch {
    throw new Error("JSON không hợp lệ.");
  }
}

function sendJson(res, status, data, headers = {}) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    ...headers,
  });
  res.end(body);
}

async function proxyUpstream(req, res, rawBody) {
  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) {
    const lk = k.toLowerCase();
    if (["host", "connection", "content-length", "origin", "referer", "accept-encoding", "cookie"].includes(lk)) continue;
    headers[k] = v;
  }
  headers.origin = UPSTREAM;
  headers.referer = `${UPSTREAM}/studio`;

  const upstream = await fetch(`${UPSTREAM}${req.url}`, {
    method: req.method,
    headers,
    body: rawBody?.length && !["GET", "HEAD"].includes(req.method) ? rawBody : undefined,
  });
  const outHeaders = {};
  upstream.headers.forEach((v, k) => {
    if (!["content-encoding", "transfer-encoding", "connection", "content-length"].includes(k.toLowerCase())) {
      outHeaders[k] = v;
    }
  });
  const buf = Buffer.from(await upstream.arrayBuffer());
  outHeaders["content-length"] = String(buf.length);
  res.writeHead(upstream.status, outHeaders);
  res.end(buf);
}

async function tikwmFallback(link, res) {
  const metaRes = await fetch(`https://www.tikwm.com/api/?url=${encodeURIComponent(link)}`);
  const meta = await metaRes.json().catch(() => null);
  const d = meta?.data;
  if (!d?.play && !d?.music) {
    return sendJson(res, 400, { error: "Không tải được video TikTok này." });
  }
  const mediaUrl = d.play || d.music;
  const mediaRes = await fetch(mediaUrl);
  if (!mediaRes.ok) return sendJson(res, 502, { error: "Không tải được file media từ TikTok." });
  const buf = Buffer.from(await mediaRes.arrayBuffer());
  const track = {
    id: String(d.id || ""),
    sound: String(d.music_info?.id || ""),
    title: String(d.music_info?.title || d.title || "Nhạc TikTok"),
    author: String(d.music_info?.author || d.author?.nickname || ""),
    caption: String(d.title || ""),
    music: String(d.music_info?.title || ""),
    spotify: "",
  };
  res.writeHead(200, {
    "Content-Type": mediaRes.headers.get("content-type") || "video/mp4",
    "Content-Length": String(buf.length),
    "x-track": encodeURIComponent(JSON.stringify(track)),
  });
  res.end(buf);
}

function isMediaOrPublicUpstream(pathname) {
  return (
    pathname === "/api/import/tiktok" ||
    pathname === "/api/listen" ||
    pathname === "/api/read" ||
    pathname === "/api/ai-lyrics" ||
    pathname.startsWith("/api/ai-lyrics/") ||
    pathname === "/api/sounds" ||
    pathname.startsWith("/api/sounds/")
  );
}

async function handleAdminApi(req, res, pathname) {
  if (req.method === "GET" && pathname === "/api/admin/me") {
    return sendJson(res, 200, { authenticated: isAdmin(req) });
  }

  if (req.method === "POST" && pathname === "/api/admin/login") {
    const { password = "" } = await readJson(req);
    if (String(password) !== String(db.config.adminPassword)) {
      return sendJson(res, 401, { error: "Sai mật khẩu Admin." });
    }
    const token = signAdminToken();
    return sendJson(
      res,
      200,
      { ok: true },
      { "Set-Cookie": `admin_sid=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000` },
    );
  }

  if (req.method === "POST" && pathname === "/api/admin/logout") {
    return sendJson(res, 200, { ok: true }, { "Set-Cookie": "admin_sid=; Path=/; Max-Age=0" });
  }

  if (!isAdmin(req)) {
    return sendJson(res, 401, { error: "Chưa đăng nhập Admin." });
  }

  if (req.method === "GET" && pathname === "/api/admin/state") {
    const stats = {
      totalExports: db.exports.length,
      proExports: db.exports.filter((e) => e.resolution === "1080p").length,
      freeExports: db.exports.filter((e) => e.resolution !== "1080p").length,
      localSounds: Object.keys(db.sounds).length,
    };
    const { adminPassword: _pw, sessionSecret: _sec, ...safeConfig } = db.config;
    return sendJson(res, 200, {
      config: safeConfig,
      stats,
      exports: db.exports.slice(0, 200),
      sounds: Object.entries(db.sounds).map(([sound, v]) => ({ sound, ...v })),
    });
  }

  if (req.method === "PUT" && pathname === "/api/admin/config") {
    const body = await readJson(req);
    for (const k of ["aiLyrics", "listens", "allowCustomWatermark"]) {
      if (typeof body[k] === "boolean") db.config[k] = body[k];
    }
    if (typeof body.watermarkText === "string") db.config.watermarkText = body.watermarkText.trim().slice(0, 80);
    if (["hybrid", "offline", "proxy"].includes(body.upstreamMode)) db.config.upstreamMode = body.upstreamMode;
    let passwordChanged = false;
    if (typeof body.newAdminPassword === "string" && body.newAdminPassword.trim().length >= 4) {
      db.config.adminPassword = body.newAdminPassword.trim();
      passwordChanged = true;
    }
    saveDb();
    const { adminPassword: _pw, sessionSecret: _sec, ...safeConfig } = db.config;
    const headers = passwordChanged
      ? { "Set-Cookie": `admin_sid=${encodeURIComponent(signAdminToken())}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000` }
      : {};
    return sendJson(res, 200, { ok: true, config: safeConfig }, headers);
  }

  const delExpMatch = pathname.match(/^\/api\/admin\/exports\/([^/]+)$/);
  if (req.method === "DELETE" && delExpMatch) {
    const idx = db.exports.findIndex((e) => e.id === delExpMatch[1]);
    if (idx < 0) return sendJson(res, 404, { error: "Không tìm thấy lượt xuất." });
    db.exports.splice(idx, 1);
    saveDb();
    return sendJson(res, 200, { ok: true });
  }

  const adminSoundMatch = pathname.match(/^\/api\/admin\/sounds\/([^/]+)$/);
  if (adminSoundMatch) {
    const id = decodeURIComponent(adminSoundMatch[1]);
    if (req.method === "PUT") {
      db.sounds[id] = await readJson(req);
      saveDb();
      return sendJson(res, 200, { ok: true });
    }
    if (req.method === "DELETE") {
      delete db.sounds[id];
      saveDb();
      return sendJson(res, 200, { ok: true });
    }
  }

  return sendJson(res, 404, { error: "Không tìm thấy endpoint admin." });
}

async function handleApi(req, res, pathname) {
  if (pathname.startsWith("/api/admin")) {
    return handleAdminApi(req, res, pathname);
  }

  if (!isAdmin(req)) {
    return sendJson(res, 401, { error: "Chỉ Admin mới được phép sử dụng. Vui lòng đăng nhập tại /admin." });
  }

  if (req.method === "GET" && pathname.startsWith("/api/import/lyrics/")) {
    return sendJson(res, 200, { lines: null });
  }

  if (req.method === "POST" && pathname === "/api/import/lyrics") {
    const mode = getUpstreamMode();
    if (mode === "offline") {
      return sendJson(res, 501, { error: "Chế độ Offline không gọi AI nghe lời. Bạn chuyển sang Hybrid hoặc Proxy trong /admin." });
    }
    const rawBody = await readBody(req);
    const form = await new Request("http://local/upload", {
      method: "POST",
      headers: { "content-type": req.headers["content-type"] || "" },
      body: rawBody,
    }).formData();
    const audioFile = form.get("audio");
    if (!audioFile || typeof audioFile.arrayBuffer !== "function") {
      return sendJson(res, 400, { error: "Thiếu dữ liệu âm thanh." });
    }
    const wavBuf = Buffer.from(await audioFile.arrayBuffer());
    const upstream = await fetch(`${UPSTREAM}/api/listen?lang=vi`, {
      method: "POST",
      headers: {
        "content-type": "audio/wav",
        origin: UPSTREAM,
        referer: `${UPSTREAM}/studio`,
      },
      body: wavBuf,
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      return sendJson(res, upstream.status, { error: data.error || "AI chưa nghe được lời." });
    }
    return sendJson(res, 200, { lines: data.lines || [], costXu: 0, xuBalance: 0 });
  }

  const mode = getUpstreamMode();
  if (mode === "proxy" && isMediaOrPublicUpstream(pathname)) {
    const rawBody = await readBody(req);
    return proxyUpstream(req, res, rawBody);
  }

  if (mode !== "offline" && isMediaOrPublicUpstream(pathname)) {
    const rawBody = await readBody(req);
    try {
      await proxyUpstream(req, res, rawBody);
      return;
    } catch (err) {
      if (pathname === "/api/import/tiktok") {
        try {
          const { link } = JSON.parse(rawBody.toString("utf8") || "{}");
          if (link) return await tikwmFallback(link, res);
        } catch {
          // fall through to error
        }
      }
      if (!pathname.startsWith("/api/sounds")) {
        return sendJson(res, 502, { error: `Không kết nối được tới máy chủ gốc: ${err.message}` });
      }
    }
  }

  if (req.method === "GET" && pathname === "/api/pricing") {
    return sendJson(res, 200, {
      pricing: {
        ...db.config.pricing,
        ownMinuteXu: 0,
        giftXu: 0,
        firstTopupThresholdVnd: 0,
      },
      packages: [],
      topupEnabled: false,
      shopeeUrl: "",
      aiLyrics: db.config.aiLyrics,
      listens: mode !== "offline" && db.config.listens,
      reads: mode !== "offline",
      sellsOwn: false,
      gifts: false,
      invite: null,
      sandboxMode: false,
      sample30sXu: 0,
      watermarkText: db.config.watermarkText,
      allowCustomWatermark: db.config.allowCustomWatermark,
      adminOnly: true,
    });
  }

  if (req.method === "GET" && pathname === "/api/auth/me") {
    return sendJson(res, 200, {
      user: { email: "Admin", xu_balance: 0, bonus_granted: true },
      inbox: [],
      adminOnly: true,
    });
  }

  if (pathname === "/api/keep-match" || pathname.startsWith("/api/keep-match/")) {
    return sendJson(res, 200, { ok: true, paid: true, costXu: 0, xuBalance: 0 });
  }

  if (pathname.startsWith("/api/invite")) {
    return sendJson(res, 200, { ok: true, invited: 0, done: false });
  }

  if (pathname.startsWith("/api/feedback")) {
    return sendJson(res, 200, { ok: true, replies: [] });
  }

  if (req.method === "POST" && pathname === "/api/auth/logout") {
    return sendJson(res, 200, { ok: true }, { "Set-Cookie": "admin_sid=; Path=/; Max-Age=0" });
  }

  if (pathname.startsWith("/api/auth/") || pathname.startsWith("/api/topups") || pathname === "/api/wallet") {
    return sendJson(res, 403, { error: "Chế độ chỉ dành riêng cho Admin — không dùng tài khoản khách." });
  }

  if (req.method === "POST" && pathname === "/api/exports/authorize") {
    const { durationSeconds = 10, resolution = "1080p", aspectRatio = "9:16", fps = 30, motion = "gimbal", theme = "" } = await readJson(req);
    const dur = Number(durationSeconds);
    if (!Number.isFinite(dur) || dur < 1 || dur > 600) {
      return sendJson(res, 400, { error: "Thời lượng xuất không hợp lệ (1s – 600s)." });
    }
    const exportId = crypto.randomUUID();
    const resTag = ["720p", "1080p", "4k"].includes(resolution) ? resolution : "1080p";
    db.exports.unshift({
      id: exportId,
      email: "Admin",
      resolution: resTag,
      aspectRatio,
      fps,
      motion,
      durationSeconds: Math.ceil(dur),
      costXu: 0,
      theme,
      status: "authorized",
      createdAt: new Date().toISOString(),
    });
    if (db.exports.length > 500) db.exports.length = 500;
    saveDb();
    return sendJson(res, 200, {
      ok: true,
      exportId,
      resolution: resTag,
      costXu: 0,
      reused: false,
      allowNoWatermark: resTag !== "720p",
      maxDuration: dur,
      xuBalance: 0,
    });
  }

  const expCompleteMatch = pathname.match(/^\/api\/exports\/([^/]+)\/complete$/);
  if (req.method === "POST" && expCompleteMatch) {
    const exp = db.exports.find((e) => e.id === expCompleteMatch[1]);
    if (exp && exp.status === "authorized") {
      exp.status = "completed";
      exp.completedAt = new Date().toISOString();
      saveDb();
    }
    return sendJson(res, 200, { ok: true });
  }

  if (req.method === "GET" && pathname === "/api/sounds") {
    return sendJson(res, 200, {
      sounds: Object.entries(db.sounds).map(([sound, v]) => ({ sound, print: v.print })),
    });
  }

  const soundMatch = pathname.match(/^\/api\/sounds\/([^/]+)$/);
  if (soundMatch) {
    const id = decodeURIComponent(soundMatch[1]);
    if (req.method === "GET") {
      return sendJson(res, 200, db.sounds[id] || { title: "", artist: "", lines: null, print: null });
    }
    if (req.method === "PUT") {
      db.sounds[id] = await readJson(req);
      saveDb();
      return sendJson(res, 200, { ok: true });
    }
  }

  return sendJson(res, 501, {
    error: "Endpoint này cần chuyển sang chế độ Hybrid hoặc Proxy trong /admin.",
  });
}

function isPublicStaticPath(pathname) {
  return (
    pathname === "/admin" ||
    pathname === "/admin/" ||
    pathname === "/admin.html" ||
    pathname === "/admin.css" ||
    pathname === "/admin.js" ||
    pathname === "/base.css" ||
    pathname.startsWith("/assets/")
  );
}

function resolveStatic(pathname) {
  let rel = decodeURIComponent(pathname);
  if (rel === "/") rel = "/index.html";
  else if (rel === "/studio" || rel === "/studio/") rel = "/studio.html";
  else if (rel === "/admin" || rel === "/admin/") rel = "/admin.html";
  const candidate = path.resolve(ROOT, "." + rel);
  if (!candidate.startsWith(ROOT)) return null;
  if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate;
  const htmlCandidate = candidate + ".html";
  if (fs.existsSync(htmlCandidate) && fs.statSync(htmlCandidate).isFile()) return htmlCandidate;
  return null;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    if (url.pathname.startsWith("/api/")) {
      await handleApi(req, res, url.pathname);
      return;
    }
    if (!isPublicStaticPath(url.pathname) && !isAdmin(req)) {
      const next = encodeURIComponent(`${url.pathname}${url.search}`);
      res.writeHead(302, { Location: `/admin?next=${next}` });
      res.end();
      return;
    }
    const filePath = resolveStatic(url.pathname);
    if (!filePath) {
      const fallback = path.join(ROOT, "404.html");
      const body = fs.readFileSync(fallback);
      res.writeHead(404, { "Content-Type": "text/html; charset=utf-8", "Content-Length": body.length });
      res.end(body);
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const stat = fs.statSync(filePath);
    const mime = MIME[ext] || "application/octet-stream";
    const range = req.headers.range;
    if (range) {
      const m = range.match(/bytes=(\d+)-(\d*)/);
      if (m) {
        const start = Number(m[1]);
        const end = m[2] ? Math.min(stat.size - 1, Number(m[2])) : stat.size - 1;
        res.writeHead(206, {
          "Content-Type": mime,
          "Content-Range": `bytes ${start}-${end}/${stat.size}`,
          "Accept-Ranges": "bytes",
          "Content-Length": end - start + 1,
        });
        fs.createReadStream(filePath, { start, end }).pipe(res);
        return;
      }
    }
    res.writeHead(200, {
      "Content-Type": mime,
      "Content-Length": stat.size,
      "Accept-Ranges": "bytes",
    });
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    sendJson(res, 500, { error: err.message || "Internal Server Error" });
  }
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`LyricCode Admin-only server: http://127.0.0.1:${PORT}/admin (mode: ${getUpstreamMode()})`);
});

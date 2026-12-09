/**
 * 集结点 RALLY POINT · 零依赖后端
 * Node 22+（node:sqlite）｜ 静态站点 + 报名/名册/行动 API
 *
 * 启动:  node server/server.mjs
 * 端口:  PORT=8787
 * 令牌:  ADMIN_TOKEN=xxxx  或自动生成到 data/admin-token.txt
 */
import { createServer } from "node:http";
import { readFile, writeFile, mkdir, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, extname, resolve, normalize, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { gzipSync } from "node:zlib";
import { DatabaseSync } from "node:sqlite";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const SITE = join(ROOT, "site");
const DATA = join(ROOT, "data");
const DB_PATH = join(DATA, "rally.db");
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || "0.0.0.0";
const VERSION = "1.0.0";

await mkdir(DATA, { recursive: true });

/* ------------------------------------------------------------------ */
/* 令牌                                                                */
/* ------------------------------------------------------------------ */
let ADMIN_TOKEN = process.env.ADMIN_TOKEN || "";
if (!ADMIN_TOKEN) {
  const tokenFile = join(DATA, "admin-token.txt");
  if (existsSync(tokenFile)) {
    ADMIN_TOKEN = (await readFile(tokenFile, "utf8")).trim();
  } else {
    ADMIN_TOKEN = randomBytes(18).toString("base64url");
    await writeFile(tokenFile, ADMIN_TOKEN + "\n", "utf8");
  }
}

/* ------------------------------------------------------------------ */
/* 数据库                                                              */
/* ------------------------------------------------------------------ */
const db = new DatabaseSync(DB_PATH);
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA busy_timeout = 3000;
CREATE TABLE IF NOT EXISTS applications (
  id TEXT PRIMARY KEY,
  callsign TEXT NOT NULL,
  qq TEXT NOT NULL,
  discord TEXT DEFAULT '',
  age INTEGER,
  hours TEXT DEFAULT '',
  availability TEXT DEFAULT '',
  roles TEXT DEFAULT '[]',
  server TEXT DEFAULT '',
  message TEXT DEFAULT '',
  referrer TEXT DEFAULT '',
  status TEXT DEFAULT 'new',
  note TEXT DEFAULT '',
  demo INTEGER DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  callsign TEXT NOT NULL,
  squad TEXT DEFAULT '预备队',
  role TEXT DEFAULT '步兵',
  status TEXT DEFAULT 'active',
  joined_at TEXT NOT NULL,
  demo INTEGER DEFAULT 0
);
CREATE TABLE IF NOT EXISTS ops (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  map TEXT DEFAULT '',
  mode TEXT DEFAULT '',
  start_at TEXT NOT NULL,
  capacity INTEGER DEFAULT 36,
  status TEXT DEFAULT 'open',
  demo INTEGER DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_app_status ON applications(status);
CREATE INDEX IF NOT EXISTS idx_ops_start ON ops(start_at);
`);

const nowISO = () => new Date().toISOString();
const rid = (prefix, n = 4) => prefix + "-" + randomBytes(n).toString("hex").toUpperCase();
const appId = () => {
  const d = new Date();
  const y = String(d.getFullYear()).slice(2);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `RP-${y}${m}${day}-${randomBytes(3).toString("hex").toUpperCase()}`;
};

/* 首次启动写入示例数据（管理台可一键清空） */
function seedOnce() {
  const row = db.prepare("SELECT COUNT(*) AS c FROM members").get();
  if (row.c > 0) return;
  const demo = [
    ["老K", "HQ", "队长", "active", 39],
    ["北风", "HQ", "副队长", "active", 36],
    ["参谋", "HQ", "战术参谋", "active", 30],
    ["灰狼", "ALPHA", "队长", "active", 28],
    ["阿七", "ALPHA", "步兵", "active", 20],
    ["老白", "ALPHA", "医疗", "active", 18],
    ["石头", "ALPHA", "步兵", "active", 16],
    ["铁蛋", "ALPHA", "工程", "active", 14],
    ["山药", "ALPHA", "步兵", "active", 12],
    ["鸽子", "ALPHA", "步兵", "trial", 3],
    ["大炮", "BRAVO", "火力支援", "active", 33],
    ["二营长", "BRAVO", "火力支援", "active", 27],
    ["老狗", "BRAVO", "后勤", "active", 22],
    ["麻子", "BRAVO", "火力支援", "active", 11],
    ["小五", "BRAVO", "医疗", "trial", 2],
    ["车轮", "CHARLIE", "队长", "active", 31],
    ["油条", "CHARLIE", "载具", "active", 25],
    ["扳手", "CHARLIE", "工程", "active", 19],
    ["阿飞", "CHARLIE", "载具", "active", 9],
    ["短腿", "CHARLIE", "载具", "reserve", 6],
    ["影子", "DELTA", "侦察", "active", 29],
    ["夜枭", "DELTA", "侦察", "active", 17],
    ["草帽", "DELTA", "侦察", "active", 8],
    ["闷油瓶", "DELTA", "侦察", "trial", 1]
  ];
  const ins = db.prepare("INSERT INTO members (id,callsign,squad,role,status,joined_at,demo) VALUES (?,?,?,?,?,?,1)");
  const today = new Date();
  for (const [callsign, squad, role, status, ago] of demo) {
    const d = new Date(today.getTime() - ago * 86400000);
    ins.run(rid("M", 3), callsign, squad, role, status, d.toISOString().slice(0, 10));
  }
  const ops = [
    ["新兵训练夜", "Jensen", "训练", 1, 20],
    ["战队训练赛", "Gorodok", "RAAS", 2, 20.5],
    ["散人夜", "Narva", "AAS", 3, 20]
  ];
  const opIns = db.prepare("INSERT INTO ops (id,title,map,mode,start_at,capacity,status,demo,created_at) VALUES (?,?,?,?,?,?,?,1,?)");
  for (const [title, map, mode, dayOffset, hour] of ops) {
    const d = new Date();
    const delta = ((dayOffset - d.getDay() + 7) % 7) || 7;
    d.setDate(d.getDate() + delta);
    d.setHours(Math.floor(hour), Math.round((hour % 1) * 60), 0, 0);
    opIns.run(rid("O", 3), title, map, mode, d.toISOString(), 36, "open", nowISO());
  }
  console.log("[seed] 已写入示例名册与行动（管理台可清空）");
}
seedOnce();

/* ------------------------------------------------------------------ */
/* 工具                                                                */
/* ------------------------------------------------------------------ */
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".csv": "text/csv; charset=utf-8"
};
const COMPRESSIBLE = new Set([".html", ".css", ".js", ".mjs", ".json", ".svg", ".xml", ".txt", ".webmanifest"]);

function send(res, status, body, headers = {}) {
  const h = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "SAMEORIGIN",
    ...headers
  };
  res.writeHead(status, h);
  res.end(body);
}
function json(res, status, obj) {
  send(res, status, JSON.stringify(obj), { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
}
function bad(res, status, error) { json(res, status, { ok: false, error }); }

function readBody(req, limit = 32 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) { reject(Object.assign(new Error("payload too large"), { code: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch (e) { reject(Object.assign(new Error("bad json"), { code: 400 })); }
    });
    req.on("error", reject);
  });
}

function auth(req) {
  const h = req.headers.authorization || "";
  const m = /^Bearer\s+(.+)$/.exec(h);
  if (!m) return false;
  const a = Buffer.from(m[1]);
  const b = Buffer.from(ADMIN_TOKEN);
  if (a.length !== b.length) return false;
  try { return timingSafeEqual(a, b); } catch (e) { return false; }
}

/* 简单限流 */
const buckets = new Map();
function limited(key, max, windowMs) {
  const t = Date.now();
  let b = buckets.get(key);
  if (!b || t > b.reset) { b = { n: 0, reset: t + windowMs }; buckets.set(key, b); }
  b.n++;
  return b.n > max;
}
setInterval(() => {
  const t = Date.now();
  for (const [k, b] of buckets) if (t > b.reset) buckets.delete(k);
}, 60000).unref();

const ipOf = (req) => (req.headers["cf-connecting-ip"] || req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").toString().split(",")[0].trim();

const ROLES = new Set(["步兵", "队长", "医疗", "火力支援", "载具", "侦察", "工程", "后勤"]);
const HOURS = new Set(["0-100", "100-500", "500-1500", "1500+"]);
const AVAIL = new Set(["1-2", "3+", "weekend", "unstable"]);
const STATUSES = new Set(["new", "interview", "accepted", "rejected"]);

const clean = (v, max) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);

function csv(rows, cols) {
  const esc = (v) => {
    const s = v == null ? "" : String(v);
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  const head = cols.map((c) => c[0]).join(",");
  const body = rows.map((r) => cols.map((c) => esc(r[c[1]])).join(",")).join("\n");
  return "\uFEFF" + head + "\n" + body;
}

/* ------------------------------------------------------------------ */
/* API                                                                 */
/* ------------------------------------------------------------------ */
async function handleApi(req, res, url) {
  const p = url.pathname;
  const method = req.method;

  if (p === "/api/health" && method === "GET") {
    return json(res, 200, { ok: true, version: VERSION, time: nowISO() });
  }

  if (p === "/api/auth" && method === "POST") {
    const ip = ipOf(req);
    if (limited("auth:" + ip, 20, 10 * 60 * 1000)) return bad(res, 429, "尝试太频繁，10 分钟后再试。");
    const body = await readBody(req);
    const t = String(body.token || "");
    const a = Buffer.from(t), b = Buffer.from(ADMIN_TOKEN);
    const ok = a.length === b.length && timingSafeEqual(a, b);
    return json(res, ok ? 200 : 401, ok ? { ok: true } : { ok: false, error: "令牌不对" });
  }

  /* 公开站点数据 */
  if (p === "/api/site" && method === "GET") {
    const active = db.prepare("SELECT COUNT(*) c FROM members WHERE status='active'").get().c;
    const ops = db.prepare("SELECT id,title,map,mode,start_at,status FROM ops WHERE start_at >= ? ORDER BY start_at ASC LIMIT 6").all(nowISO());
    return json(res, 200, {
      ok: true,
      stats: { seats: 39, active, squads: 4, weeklyOps: 3 },
      ops
    });
  }

  /* 报名（公开写） */
  if (p === "/api/applications" && method === "POST") {
    const ip = ipOf(req);
    if (limited("apply:" + ip, 5, 60 * 60 * 1000)) return bad(res, 429, "提交太频繁，一小时后再试。");
    const b = await readBody(req);
    if (b.website) return json(res, 200, { ok: true, id: "RP-000000-OK" }); // 蜜罐
    const callsign = clean(b.callsign, 24);
    const qq = clean(b.qq, 12);
    const age = parseInt(b.age, 10);
    const roles = Array.isArray(b.roles) ? b.roles.filter((r) => ROLES.has(r)).slice(0, 8) : [];
    const message = clean(b.message, 800);
    if (!callsign) return bad(res, 400, "呼号不能为空");
    if (!/^\d{5,12}$/.test(qq)) return bad(res, 400, "QQ 号格式不对");
    if (!(age >= 14 && age <= 70)) return bad(res, 400, "年龄需在 14–70");
    if (!HOURS.has(b.hours)) return bad(res, 400, "游戏时长不合法");
    if (!AVAIL.has(b.availability)) return bad(res, 400, "在线时段不合法");
    if (!roles.length) return bad(res, 400, "至少选一个兵种");
    if (message.length < 10) return bad(res, 400, "介绍太短");
    const id = appId();
    const t = nowISO();
    db.prepare(`INSERT INTO applications
      (id,callsign,qq,discord,age,hours,availability,roles,server,message,referrer,status,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,'new',?,?)`).run(
      id, callsign, qq, clean(b.discord, 40), age, b.hours, b.availability,
      JSON.stringify(roles), clean(b.server, 60), message, clean(b.referrer, 24), t, t
    );
    console.log(`[apply] ${id} ${callsign}`);
    return json(res, 201, { ok: true, id });
  }

  /* 以下需要令牌 */
  if (!auth(req)) return bad(res, 401, "未授权：令牌缺失或错误");

  if (p === "/api/applications" && method === "GET") {
    const items = db.prepare("SELECT * FROM applications ORDER BY created_at DESC LIMIT 500").all();
    return json(res, 200, { ok: true, items });
  }

  let m = /^\/api\/applications\/([\w-]+)$/.exec(p);
  if (m && method === "PATCH") {
    const b = await readBody(req);
    const sets = [], vals = [];
    if (b.status != null) {
      if (!STATUSES.has(b.status)) return bad(res, 400, "状态不合法");
      sets.push("status=?"); vals.push(b.status);
    }
    if (b.note != null) { sets.push("note=?"); vals.push(clean(b.note, 500)); }
    if (!sets.length) return bad(res, 400, "没有要改的字段");
    sets.push("updated_at=?"); vals.push(nowISO()); vals.push(m[1]);
    db.prepare(`UPDATE applications SET ${sets.join(",")} WHERE id=?`).run(...vals);
    return json(res, 200, { ok: true });
  }
  if (m && method === "DELETE") {
    db.prepare("DELETE FROM applications WHERE id=?").run(m[1]);
    return json(res, 200, { ok: true });
  }

  if (p === "/api/members" && method === "GET") {
    return json(res, 200, { ok: true, items: db.prepare("SELECT * FROM members ORDER BY squad, joined_at").all() });
  }
  if (p === "/api/members" && method === "POST") {
    const b = await readBody(req);
    const callsign = clean(b.callsign, 24);
    if (!callsign) return bad(res, 400, "呼号不能为空");
    const id = rid("M", 4);
    db.prepare("INSERT INTO members (id,callsign,squad,role,status,joined_at,demo) VALUES (?,?,?,?,?,?,0)")
      .run(id, callsign, clean(b.squad, 12) || "预备队", clean(b.role, 12) || "步兵", clean(b.status, 10) || "active", nowISO().slice(0, 10));
    return json(res, 201, { ok: true, item: db.prepare("SELECT * FROM members WHERE id=?").get(id) });
  }
  m = /^\/api\/members\/([\w-]+)$/.exec(p);
  if (m && method === "DELETE") {
    db.prepare("DELETE FROM members WHERE id=?").run(m[1]);
    return json(res, 200, { ok: true });
  }

  if (p === "/api/ops" && method === "GET") {
    return json(res, 200, { ok: true, items: db.prepare("SELECT * FROM ops ORDER BY start_at DESC").all() });
  }
  if (p === "/api/ops" && method === "POST") {
    const b = await readBody(req);
    const title = clean(b.title, 60);
    if (!title) return bad(res, 400, "行动名称不能为空");
    const t = new Date(b.start_at);
    if (isNaN(t)) return bad(res, 400, "时间格式不对");
    const id = rid("O", 4);
    db.prepare("INSERT INTO ops (id,title,map,mode,start_at,capacity,status,demo,created_at) VALUES (?,?,?,?,?,?,?,0,?)")
      .run(id, title, clean(b.map, 30), clean(b.mode, 30), t.toISOString(), parseInt(b.capacity, 10) || 36, "open", nowISO());
    return json(res, 201, { ok: true, item: db.prepare("SELECT * FROM ops WHERE id=?").get(id) });
  }
  m = /^\/api\/ops\/([\w-]+)$/.exec(p);
  if (m && method === "PATCH") {
    const b = await readBody(req);
    if (!["open", "full"].includes(b.status)) return bad(res, 400, "状态不合法");
    db.prepare("UPDATE ops SET status=? WHERE id=?").run(b.status, m[1]);
    return json(res, 200, { ok: true });
  }
  if (m && method === "DELETE") {
    db.prepare("DELETE FROM ops WHERE id=?").run(m[1]);
    return json(res, 200, { ok: true });
  }

  if (p === "/api/demo/seed" && method === "POST") {
    const members = db.prepare("SELECT COUNT(*) c FROM members WHERE demo=1").get().c;
    return json(res, 200, { ok: true, members, ops: 0, note: "示例数据已在首次启动写入；如需重写先清空。" });
  }
  if (p === "/api/demo/clear" && method === "POST") {
    const a = db.prepare("DELETE FROM applications WHERE demo=1").run().changes;
    const m2 = db.prepare("DELETE FROM members WHERE demo=1").run().changes;
    const o = db.prepare("DELETE FROM ops WHERE demo=1").run().changes;
    return json(res, 200, { ok: true, applications: a, members: m2, ops: o });
  }

  if (p === "/api/export/applications.csv" && method === "GET") {
    const rows = db.prepare("SELECT * FROM applications ORDER BY created_at DESC").all();
    const out = csv(rows, [
      ["编号", "id"], ["呼号", "callsign"], ["QQ", "qq"], ["Discord", "discord"],
      ["年龄", "age"], ["时长", "hours"], ["在线", "availability"], ["兵种", "roles"],
      ["常用服", "server"], ["介绍", "message"], ["推荐人", "referrer"],
      ["状态", "status"], ["提交时间", "created_at"]
    ]);
    return send(res, 200, out, { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="rally-applications.csv"' });
  }
  if (p === "/api/export/members.csv" && method === "GET") {
    const rows = db.prepare("SELECT * FROM members ORDER BY squad, joined_at").all();
    const out = csv(rows, [["呼号", "callsign"], ["小队", "squad"], ["位置", "role"], ["状态", "status"], ["入队", "joined_at"]]);
    return send(res, 200, out, { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="rally-members.csv"' });
  }

  return bad(res, 404, "没有这个接口");
}

/* ------------------------------------------------------------------ */
/* 静态                                                                */
/* ------------------------------------------------------------------ */
async function serveStatic(req, res, url) {
  let p = decodeURIComponent(url.pathname);
  if (p === "/") p = "/index.html";
  const target = normalize(join(SITE, p));
  if (!target.startsWith(SITE)) return send(res, 403, "forbidden", { "Content-Type": "text/plain" });
  let file = target;
  try {
    const st = await stat(file);
    if (st.isDirectory()) file = join(file, "index.html");
  } catch (e) {
    // 404 页
    try {
      const nf = await readFile(join(SITE, "404.html"));
      return send(res, 404, nf, { "Content-Type": "text/html; charset=utf-8" });
    } catch (e2) {
      return send(res, 404, "not found", { "Content-Type": "text/plain; charset=utf-8" });
    }
  }
  const ext = extname(file).toLowerCase();
  let buf;
  try { buf = await readFile(file); } catch (e) { return send(res, 404, "not found", { "Content-Type": "text/plain" }); }

  const headers = {
    "Content-Type": MIME[ext] || "application/octet-stream",
    "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600"
  };
  if (COMPRESSIBLE.has(ext) && /\bgzip\b/.test(req.headers["accept-encoding"] || "") && buf.length > 860) {
    buf = gzipSync(buf, { level: 6 });
    headers["Content-Encoding"] = "gzip";
    headers["Vary"] = "Accept-Encoding";
  }
  send(res, 200, buf, headers);
}

/* ------------------------------------------------------------------ */
/* 服务器                                                              */
/* ------------------------------------------------------------------ */
const server = createServer(async (req, res) => {
  const t0 = Date.now();
  let url;
  try { url = new URL(req.url, "http://localhost"); } catch (e) { return send(res, 400, "bad request", { "Content-Type": "text/plain" }); }

  res.on("finish", () => {
    const ms = Date.now() - t0;
    if (url.pathname.startsWith("/api/")) console.log(`${req.method} ${url.pathname} ${res.statusCode} ${ms}ms`);
  });

  try {
    if (url.pathname.startsWith("/api/")) return await handleApi(req, res, url);
    if (req.method === "GET" || req.method === "HEAD") return await serveStatic(req, res, url);
    return send(res, 405, "method not allowed", { "Content-Type": "text/plain" });
  } catch (e) {
    if (e && e.code === 413) return bad(res, 413, "提交内容过大");
    if (e && e.code === 400) return bad(res, 400, "请求格式不对");
    console.error("[error]", e);
    return bad(res, 500, "服务器内部错误");
  }
});

server.listen(PORT, HOST, () => {
  const lines = [
    "",
    "  ┌─────────────────────────────────────────────┐",
    "  │  集结点 RALLY POINT · 服务已启动             │",
    "  └─────────────────────────────────────────────┘",
    `  本机   http://127.0.0.1:${PORT}`,
    `  局域网 http://<本机IP>:${PORT}`,
    `  管理台 http://127.0.0.1:${PORT}/admin.html`,
    `  令牌   ${join(DATA, "admin-token.txt")}`,
    `  数据   ${DB_PATH}`,
    ""
  ];
  console.log(lines.join("\n"));
});

process.on("SIGINT", () => { console.log("\n关闭中…"); db.close(); server.close(() => process.exit(0)); });
process.on("SIGTERM", () => { db.close(); server.close(() => process.exit(0)); });

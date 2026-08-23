import fs from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { AListClient, walkAList } from "./alist.js";
import { loadConfig, validateRuntimeConfig } from "./config.js";
import { openCatalogDatabase } from "./database.js";
import { decryptJson, encryptJson, verifyPassword } from "./security.js";
import { buildV2Snapshot } from "./v2-sync.js";

const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp"
};

function json(res, status, body) {
  const payload = Buffer.from(JSON.stringify(body));
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": payload.length,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff"
  });
  res.end(payload);
}

function isLoopback(address = "") {
  return address === "127.0.0.1" || address === "::1" || address.endsWith(":127.0.0.1");
}

const sessionCookieName = "software_harbor_admin";
const sessionLifetimeSeconds = 8 * 60 * 60;

function safeEqual(left = "", right = "") {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function cookies(req) {
  return Object.fromEntries(String(req.headers.cookie || "").split(";").map((part) => part.trim().split(/=(.*)/s, 2)).filter(([key]) => key));
}

function sessionSignature(payload, secret) {
  return crypto.createHmac("sha256", secret).update(payload).digest("base64url");
}

function createSession(config) {
  const payload = Buffer.from(JSON.stringify({ sub: config.admin.username, exp: Math.floor(Date.now() / 1000) + sessionLifetimeSeconds })).toString("base64url");
  return `${payload}.${sessionSignature(payload, config.admin.sessionSecret)}`;
}

function validSession(req, config) {
  const value = cookies(req)[sessionCookieName];
  if (!value || !config.admin.sessionSecret) return false;
  const [payload, signature, extra] = value.split(".");
  if (!payload || !signature || extra || !safeEqual(signature, sessionSignature(payload, config.admin.sessionSecret))) return false;
  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString());
    return session.sub === config.admin.username && session.exp > Math.floor(Date.now() / 1000);
  } catch { return false; }
}

function adminAllowed(req, config) {
  if (config.admin.sessionSecret) return validSession(req, config);
  return config.nodeEnv !== "production" && isLoopback(req.socket.remoteAddress);
}

function clientAddress(req, config) {
  if (config.trustProxy) {
    const forwarded = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
    if (forwarded) return forwarded;
  }
  return req.socket.remoteAddress || "unknown";
}

function sessionCookie(req, config, value, maxAge) {
  const forwardedProtocol = config.trustProxy
    ? String(req.headers["x-forwarded-proto"] || "").split(",")[0].trim()
    : "";
  const secure = forwardedProtocol === "https" || Boolean(req.socket.encrypted);
  return `${sessionCookieName}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

async function readJson(req, limit = 8192) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new Error("请求内容过大");
    chunks.push(chunk);
  }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { throw new Error("请求内容格式无效"); }
}

function safeUpstreamHeaders(value) {
  if (!value) return {};
  if (typeof value === "object" && !Array.isArray(value)) return value;
  if (typeof value === "string" && value.trim().startsWith("{")) {
    try { return JSON.parse(value); } catch { return {}; }
  }
  return {};
}

async function redirectDownload(res, alistConfig, id, client, db) {
  if (!client.hasCredentials()) return json(res, 503, { error: "下载服务尚未配置 AList 凭据" });
  const item = await db.getV2Asset?.(id) ?? await db.getAsset?.(id);
  if (!item) return json(res, 404, { error: "资源不存在或索引已更新" });

  const file = await client.getFile(item.path);
  if (!file.raw_url) return json(res, 502, { error: "AList 未返回可用下载地址" });
  const upstreamUrl = new URL(file.raw_url, alistConfig.baseUrl);
  if (!/^https?:$/.test(upstreamUrl.protocol)) return json(res, 502, { error: "AList 返回了不支持的下载协议" });

  const requiredHeaders = safeUpstreamHeaders(file.header);
  if (Object.keys(requiredHeaders).length) {
    return json(res, 502, { error: "当前网盘直链依赖额外请求头，无法安全交给浏览器直连" });
  }
  res.writeHead(302, {
    location: upstreamUrl.toString(),
    "cache-control": "private, no-store",
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff"
  });
  res.end();
}

async function serveStatic(req, res, config, pathname) {
  const requested = pathname === "/" ? "index.html"
    : /^\/software\/[^/]+\/?$/.test(pathname) ? "software.html"
      : pathname.replace(/^\/+/, "");
  const absolute = path.resolve(config.publicDir, requested);
  const root = path.resolve(config.publicDir);
  if (absolute !== root && !absolute.startsWith(`${root}${path.sep}`)) return json(res, 403, { error: "禁止访问" });
  try {
    const stat = await fs.stat(absolute);
    const file = stat.isDirectory() ? path.join(absolute, "index.html") : absolute;
    const data = await fs.readFile(file);
    res.writeHead(200, {
      "content-type": mimeTypes[path.extname(file).toLowerCase()] || "application/octet-stream",
      "content-length": data.length,
      "cache-control": path.extname(file).toLowerCase() === ".html" ? "no-cache" : "public, max-age=300",
      "x-content-type-options": "nosniff"
    });
    res.end(data);
  } catch (error) {
    if (error.code === "ENOENT") return json(res, 404, { error: "页面不存在" });
    throw error;
  }
}

export async function createApp(config = loadConfig(), options = {}) {
  validateRuntimeConfig(config);
  const db = options.database ?? await openCatalogDatabase(config.database);
  const makeAListClient = options.createAListClient ?? ((alistOptions) => new AListClient(alistOptions));
  let alistOptions = { ...config.alist };
  let credentialSource = alistOptions.username && alistOptions.userPassword ? "environment" : (alistOptions.token ? "environment" : "none");
  const storedCredentials = await db.getSetting?.("alist_credentials");
  if (storedCredentials) {
    try {
      alistOptions = { ...alistOptions, ...decryptJson(storedCredentials, config.credentialEncryptionKey), token: "" };
      credentialSource = "database";
    } catch (error) {
      console.error(`[${new Date().toISOString()}] 无法读取已保存的 AList 凭据：${error.message}`);
    }
  }
  let alistClient = makeAListClient(alistOptions);
  const initialStats = await db.getStats?.() ?? { software: 0, assets: 0, described: 0, legacy: 0, lastRun: null };
  const initialV2Dashboard = await db.getV2Dashboard?.();
  const latestV2Sync = initialV2Dashboard?.recentSyncs?.[0];
  let syncPromise = null;
  const automaticSyncConfig = config.automaticSync ?? { enabled: false, intervalHours: 6, runOnStartup: false };
  const automaticSyncIntervalMs = automaticSyncConfig.intervalHours * 60 * 60 * 1000;
  const scheduleTimeout = options.scheduleTimeout ?? setTimeout;
  const cancelTimeout = options.cancelTimeout ?? clearTimeout;
  let automaticSyncTimer = null;
  let automaticSyncRunning = false;
  let automaticSyncState = {
    enabled: automaticSyncConfig.enabled,
    intervalHours: automaticSyncConfig.intervalHours,
    runOnStartup: automaticSyncConfig.runOnStartup,
    running: false,
    nextRunAt: null,
    lastStartedAt: null,
    lastFinishedAt: null,
    lastError: null,
    lastSummary: null,
    skippedReason: null
  };
  const loginFailures = new Map();
  let lastSync = latestV2Sync ? {
    state: ({ completed: "success", preview: "preview", failed: "error" })[latestV2Sync.status] || latestV2Sync.status,
    startedAt: latestV2Sync.startedAt, finishedAt: latestV2Sync.finishedAt, error: null, summary: latestV2Sync
  } : initialStats.lastRun ? {
    state: "success", startedAt: initialStats.lastRun.started_at, finishedAt: initialStats.lastRun.finished_at,
    error: null, summary: {
      total: Number(initialStats.lastRun.total), added: Number(initialStats.lastRun.added), removed: Number(initialStats.lastRun.removed),
      categories: Number(initialStats.lastRun.categories), described: Number(initialStats.lastRun.described), legacy: Number(initialStats.lastRun.legacy)
    }
  } : { state: "idle", startedAt: null, finishedAt: null, error: null, summary: null };

  async function scanSync(refresh = true) {
    if (syncPromise) return syncPromise;
    const startedAt = new Date().toISOString();
    lastSync = { state: "running", startedAt, finishedAt: null, error: null, summary: null };
    syncPromise = (async () => {
      const tree = await walkAList(alistClient, alistOptions.sourcePath, { maxDepth: alistOptions.maxDepth, refresh });
      const snapshot = await buildV2Snapshot({
        client: alistClient, files: tree.files, rootPath: alistOptions.sourcePath, storageId: "alist-main"
      });
      const summary = await db.createV2SyncPreview({
        type: "incremental", storageId: "alist-main", sourcePath: alistOptions.sourcePath,
        assets: snapshot.assets, warnings: snapshot.warnings
      });
      lastSync = { ...lastSync, state: "preview", finishedAt: new Date().toISOString(), summary };
      return summary;
    })().catch(async (error) => {
      await db.recordV2SyncFailure?.({ type: "incremental", storageId: "alist-main", sourcePath: alistOptions.sourcePath, error }).catch(() => {});
      lastSync = { ...lastSync, state: "error", finishedAt: new Date().toISOString(), error: error.message };
      throw error;
    }).finally(() => {
      syncPromise = null;
    });
    return syncPromise;
  }

  async function applySync(jobId) {
    const summary = await db.applyV2SyncPreview(jobId, config.admin.username);
    lastSync = { state: "success", startedAt: lastSync.startedAt, finishedAt: new Date().toISOString(), error: null, summary };
    return { summary, catalog: await db.readV2Catalog() };
  }

  async function synchronize(refresh = true) {
    const preview = await scanSync(refresh);
    return applySync(preview.jobId);
  }

  function scheduleAutomaticSync(delayMs = automaticSyncIntervalMs) {
    if (!automaticSyncConfig.enabled) return;
    if (automaticSyncTimer) cancelTimeout(automaticSyncTimer);
    automaticSyncState = { ...automaticSyncState, nextRunAt: new Date(Date.now() + delayMs).toISOString() };
    automaticSyncTimer = scheduleTimeout(() => {
      automaticSyncTimer = null;
      void runAutomaticSync();
    }, delayMs);
    automaticSyncTimer?.unref?.();
  }

  async function runAutomaticSync() {
    if (!automaticSyncConfig.enabled) return null;
    if (automaticSyncRunning || syncPromise) {
      automaticSyncState = { ...automaticSyncState, skippedReason: "已有同步任务正在运行" };
      scheduleAutomaticSync();
      return null;
    }
    if (!alistClient.hasCredentials()) {
      automaticSyncState = { ...automaticSyncState, skippedReason: "尚未配置 AList 凭据" };
      scheduleAutomaticSync();
      return null;
    }
    automaticSyncRunning = true;
    automaticSyncState = {
      ...automaticSyncState,
      running: true,
      nextRunAt: null,
      lastStartedAt: new Date().toISOString(),
      lastFinishedAt: null,
      lastError: null,
      skippedReason: null
    };
    try {
      const result = await synchronize(true);
      automaticSyncState = {
        ...automaticSyncState,
        running: false,
        lastFinishedAt: new Date().toISOString(),
        lastError: null,
        lastSummary: result.summary
      };
      console.log(`[${new Date().toISOString()}] 自动同步完成：任务 ${result.summary.jobId}，文件 ${result.summary.totalFiles} 个`);
      return result;
    } catch (error) {
      automaticSyncState = {
        ...automaticSyncState,
        running: false,
        lastFinishedAt: new Date().toISOString(),
        lastError: error.message
      };
      console.error(`[${new Date().toISOString()}] 自动同步失败：${error.message}`);
      return null;
    } finally {
      automaticSyncRunning = false;
      scheduleAutomaticSync();
    }
  }

  if (automaticSyncConfig.enabled) {
    scheduleAutomaticSync(automaticSyncConfig.runOnStartup ? 0 : automaticSyncIntervalMs);
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://localhost");
      if (req.method === "GET" && url.pathname === "/api/health") {
        try {
          await db.health();
          return json(res, 200, { ok: true, service: "software-harbor", storage: "postgresql" });
        } catch {
          return json(res, 503, { ok: false, service: "software-harbor", storage: "postgresql", error: "数据库不可用" });
        }
      }
      if (req.method === "GET" && url.pathname === "/api/catalog") {
        return json(res, 200, await db.readV2Catalog());
      }
      const releasesMatch = req.method === "GET" && url.pathname.match(/^\/api\/software\/([^/]+)\/releases$/);
      if (releasesMatch) {
        let identifier;
        try { identifier = decodeURIComponent(releasesMatch[1]); } catch { return json(res, 400, { error: "软件标识无效" }); }
        const software = await db.getV2Software(identifier);
        return software ? json(res, 200, { softwareId: software.id, slug: software.slug, releases: software.releases }) : json(res, 404, { error: "软件不存在" });
      }
      const softwareMatch = req.method === "GET" && url.pathname.match(/^\/api\/software\/([^/]+)$/);
      if (softwareMatch) {
        let identifier;
        try { identifier = decodeURIComponent(softwareMatch[1]); } catch { return json(res, 400, { error: "软件标识无效" }); }
        const software = await db.getV2Software(identifier);
        return software ? json(res, 200, software) : json(res, 404, { error: "软件不存在或索引已更新" });
      }
      const assetMatch = req.method === "GET" && url.pathname.match(/^\/api\/assets\/([a-f0-9]{24})$/);
      if (assetMatch) {
        const asset = await db.getV2Asset(assetMatch[1]);
        return asset ? json(res, 200, asset) : json(res, 404, { error: "文件不存在或暂不可用" });
      }
      const assetDownloadMatch = req.method === "GET" && url.pathname.match(/^\/api\/assets\/([a-f0-9]{24})\/download$/);
      if (assetDownloadMatch) return await redirectDownload(res, alistOptions, assetDownloadMatch[1], alistClient, db);
      const downloadMatch = req.method === "GET" && url.pathname.match(/^\/api\/download\/([a-f0-9]{16,24})$/);
      if (downloadMatch) return await redirectDownload(res, alistOptions, downloadMatch[1], alistClient, db);
      if (req.method === "GET" && url.pathname === "/api/admin/session") {
        return json(res, 200, { authenticated: adminAllowed(req, config), lifetimeSeconds: sessionLifetimeSeconds });
      }
      if (req.method === "POST" && url.pathname === "/api/admin/login") {
        const address = clientAddress(req, config);
        const attempt = loginFailures.get(address);
        if (attempt && attempt.until > Date.now()) return json(res, 429, { error: "尝试次数过多，请稍后再试" });
        const body = await readJson(req);
        const validUsername = safeEqual(body.username, config.admin.username);
        const validPassword = validUsername && await verifyPassword(body.password, config.admin.passwordHash);
        if (!validPassword) {
          const failures = (attempt?.failures || 0) + 1;
          loginFailures.set(address, { failures, until: failures >= 5 ? Date.now() + 15 * 60 * 1000 : 0 });
          return json(res, 401, { error: "账号或密码错误" });
        }
        loginFailures.delete(address);
        res.setHeader("set-cookie", sessionCookie(req, config, createSession(config), sessionLifetimeSeconds));
        return json(res, 200, { ok: true, expiresIn: sessionLifetimeSeconds });
      }
      if (req.method === "POST" && url.pathname === "/api/admin/logout") {
        res.setHeader("set-cookie", sessionCookie(req, config, "", 0));
        return json(res, 200, { ok: true });
      }
      if (req.method === "GET" && url.pathname === "/api/admin/status") {
        if (!adminAllowed(req, config)) return json(res, 401, { error: "管理会话已失效" });
        return json(res, 200, {
          alistBaseUrl: alistOptions.baseUrl,
          sourcePath: alistOptions.sourcePath,
          credentialConfigured: alistClient.hasCredentials(),
          credentialMode: alistOptions.username && alistOptions.userPassword ? "account" : (alistOptions.token ? "token" : "none"),
          credentialSource,
          database: await db.getV2Dashboard(),
          lastSync,
          automaticSync: automaticSyncState
        });
      }
      if (req.method === "GET" && url.pathname === "/api/admin/alist") {
        if (!adminAllowed(req, config)) return json(res, 401, { error: "管理会话已失效" });
        return json(res, 200, {
          baseUrl: alistOptions.baseUrl, sourcePath: alistOptions.sourcePath,
          username: alistOptions.username || "", configured: alistClient.hasCredentials(), credentialSource
        });
      }
      if (req.method === "POST" && (url.pathname === "/api/admin/alist/test" || url.pathname === "/api/admin/alist/save")) {
        if (!adminAllowed(req, config)) return json(res, 401, { error: "管理会话已失效" });
        const body = await readJson(req);
        let baseUrl;
        try {
          baseUrl = new URL(String(body.baseUrl || ""));
          if (!/^https?:$/.test(baseUrl.protocol)) throw new Error();
        } catch { return json(res, 422, { error: "AList 地址必须是有效的 HTTP/HTTPS 地址" }); }
        const username = String(body.username || "").trim();
        const suppliedPassword = String(body.password || "");
        const userPassword = suppliedPassword || (username === alistOptions.username ? alistOptions.userPassword : "");
        const sourcePath = `/${String(body.sourcePath || "").replace(/^\/+|\/+$/g, "")}`;
        if (!username) return json(res, 422, { error: "请输入 AList 账号" });
        if (!userPassword) return json(res, 422, { error: "首次添加或更换 AList 账号时必须输入密码" });
        const candidateOptions = {
          ...alistOptions, baseUrl: baseUrl.toString().replace(/\/$/, ""), sourcePath,
          username, userPassword, token: ""
        };
        const candidate = makeAListClient(candidateOptions);
        await candidate.authenticate();
        await candidate.listPage(sourcePath, 1, false);
        if (url.pathname.endsWith("/save")) {
          await db.setSetting("alist_credentials", encryptJson({
            baseUrl: candidateOptions.baseUrl, sourcePath, username, userPassword,
            clientId: candidateOptions.clientId, password: candidateOptions.password
          }, config.credentialEncryptionKey));
          alistOptions = candidateOptions;
          alistClient = candidate;
          credentialSource = "database";
        }
        return json(res, 200, {
          ok: true, saved: url.pathname.endsWith("/save"), username, sourcePath,
          passwordReused: !suppliedPassword
        });
      }
      if (req.method === "GET" && url.pathname === "/api/admin/dashboard") {
        if (!adminAllowed(req, config)) return json(res, 401, { error: "管理会话已失效" });
        return json(res, 200, await db.getV2Dashboard());
      }
      if (req.method === "GET" && url.pathname === "/api/admin/software") {
        if (!adminAllowed(req, config)) return json(res, 401, { error: "管理会话已失效" });
        const limit = Math.min(Math.max(Number.parseInt(url.searchParams.get("limit") || "25", 10) || 25, 1), 100);
        const offset = Math.max(Number.parseInt(url.searchParams.get("offset") || "0", 10) || 0, 0);
        const status = ["active", "pending_review", "disabled", "archived"].includes(url.searchParams.get("status")) ? url.searchParams.get("status") : "";
        return json(res, 200, await db.getV2AdminSoftware({
          query: String(url.searchParams.get("q") || "").slice(0, 100),
          category: String(url.searchParams.get("category") || "").slice(0, 100), status, limit, offset
        }));
      }
      const adminSoftwareMatch = url.pathname.match(/^\/api\/admin\/software\/([a-f0-9]{24})$/);
      if (adminSoftwareMatch && req.method === "GET") {
        if (!adminAllowed(req, config)) return json(res, 401, { error: "管理会话已失效" });
        const software = await db.getV2Software(adminSoftwareMatch[1]);
        return software ? json(res, 200, software) : json(res, 404, { error: "软件不存在" });
      }
      if (adminSoftwareMatch && req.method === "PUT") {
        if (!adminAllowed(req, config)) return json(res, 401, { error: "管理会话已失效" });
        return json(res, 200, await db.updateV2Software(adminSoftwareMatch[1], await readJson(req, 65536), config.admin.username));
      }
      const createReleaseMatch = req.method === "POST" && url.pathname.match(/^\/api\/admin\/software\/([a-f0-9]{24})\/releases$/);
      if (createReleaseMatch) {
        if (!adminAllowed(req, config)) return json(res, 401, { error: "管理会话已失效" });
        return json(res, 201, await db.createV2Release(createReleaseMatch[1], await readJson(req, 16384), config.admin.username));
      }
      const adminReleaseMatch = url.pathname.match(/^\/api\/admin\/releases\/([a-f0-9]{24})$/);
      if (adminReleaseMatch && req.method === "PUT") {
        if (!adminAllowed(req, config)) return json(res, 401, { error: "管理会话已失效" });
        return json(res, 200, await db.updateV2Release(adminReleaseMatch[1], await readJson(req, 32768), config.admin.username));
      }
      const adminAssetMatch = url.pathname.match(/^\/api\/admin\/assets\/([a-f0-9]{24})$/);
      if (adminAssetMatch && req.method === "PUT") {
        if (!adminAllowed(req, config)) return json(res, 401, { error: "管理会话已失效" });
        return json(res, 200, await db.updateV2Asset(adminAssetMatch[1], await readJson(req, 32768), config.admin.username));
      }
      if (req.method === "GET" && url.pathname === "/api/admin/reviews") {
        if (!adminAllowed(req, config)) return json(res, 401, { error: "管理会话已失效" });
        const limit = Math.min(Math.max(Number.parseInt(url.searchParams.get("limit") || "100", 10) || 100, 1), 200);
        const offset = Math.max(Number.parseInt(url.searchParams.get("offset") || "0", 10) || 0, 0);
        return json(res, 200, await db.getV2Reviews({ limit, offset }));
      }
      const syncChangesMatch = req.method === "GET" && url.pathname.match(/^\/api\/admin\/sync\/([0-9]+)\/changes$/);
      if (syncChangesMatch) {
        if (!adminAllowed(req, config)) return json(res, 401, { error: "管理会话已失效" });
        const result = await db.getV2SyncChanges(Number(syncChangesMatch[1]), { limit: 200, offset: 0 });
        return result ? json(res, 200, result) : json(res, 404, { error: "同步任务不存在" });
      }
      if (req.method === "POST" && url.pathname === "/api/admin/sync/scan") {
        if (!adminAllowed(req, config)) return json(res, 401, { error: "管理会话已失效" });
        if (!alistClient.hasCredentials()) return json(res, 422, { error: "尚未配置 AList 凭据" });
        return json(res, 200, { ok: true, ...(await scanSync(url.searchParams.get("refresh") !== "false")) });
      }
      if (req.method === "POST" && url.pathname === "/api/admin/sync/apply") {
        if (!adminAllowed(req, config)) return json(res, 401, { error: "管理会话已失效" });
        const body = await readJson(req);
        const jobId = Number(body.jobId);
        if (!Number.isSafeInteger(jobId) || jobId < 1) return json(res, 422, { error: "同步任务编号无效" });
        const result = await applySync(jobId);
        return json(res, 200, { ok: true, syncedAt: result.catalog.syncedAt, ...result.summary });
      }
      if (req.method === "POST" && url.pathname === "/api/admin/sync") {
        if (!adminAllowed(req, config)) return json(res, 401, { error: "管理会话已失效" });
        if (!alistClient.hasCredentials()) return json(res, 422, { error: "尚未配置 AList 凭据" });
        const result = await synchronize(url.searchParams.get("refresh") !== "false");
        return json(res, 200, { ok: true, syncedAt: result.catalog.syncedAt, ...result.summary });
      }
      if (req.method !== "GET" && req.method !== "HEAD") return json(res, 405, { error: "不支持的请求方法" });
      return await serveStatic(req, res, config, url.pathname);
    } catch (error) {
      console.error(`[${new Date().toISOString()}]`, error);
      const status = error.code === "23505" ? 409
        : /(无效|不能为空|不存在|不能超过|没有可更新|不能重复执行|请输入有效)/.test(error.message || "") ? 422 : 500;
      return json(res, status, { error: error.code === "23505" ? "数据与现有记录冲突，请检查名称、Slug 或版本" : (error.message || "服务器内部错误") });
    }
  });

  server.on("close", () => {
    if (automaticSyncTimer) cancelTimeout(automaticSyncTimer);
    automaticSyncTimer = null;
    void db.close();
  });

  return {
    server,
    synchronize,
    runAutomaticSync,
    getLastSync: () => lastSync,
    getAutomaticSyncStatus: () => automaticSyncState,
    database: db
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  const config = loadConfig();
  const { server } = await createApp(config);
  server.listen(config.port, config.host, () => {
    console.log(`软件下载站已启动：http://${config.host}:${config.port}`);
    console.log(`管理页面：http://${config.host}:${config.port}/admin.html`);
    console.log(`默认 AList 目录：${config.alist.sourcePath}`);
    if (config.automaticSync.enabled) {
      console.log(`自动同步：每 ${config.automaticSync.intervalHours} 小时扫描并应用一次`);
    }
  });
}

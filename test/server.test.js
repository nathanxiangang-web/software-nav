import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";
import { createApp } from "../src/server.js";
import { hashPassword } from "../src/security.js";

test("公开目录可读取，后台使用独立账号和会话", async (t) => {
  const passwordHash = await hashPassword("secret", "server-test-salt");
  const emptyStats = { software: 0, assets: 0, described: 0, legacy: 0, lastRun: null };
  let savedCredential = "";
  let appliedJob = null;
  const alistClientOptions = [];
  const database = {
    health: async () => {},
    readV2Catalog: async () => ({ version: 4, storage: "postgresql", syncedAt: null, categories: [], items: [] }),
    getV2Software: async () => null,
    getV2Asset: async () => null,
    getStats: async () => emptyStats,
    getV2Dashboard: async () => ({ overview: emptyStats, categories: [], recentSyncs: [] }),
    getV2AdminSoftware: async () => ({ total: 0, limit: 25, offset: 0, items: [] }),
    createV2SyncPreview: async ({ assets }) => ({ jobId: 7, status: "preview", totalFiles: assets.length, unchanged: 0, added: assets.length, updated: 0, moved: 0, restored: 0, missingCandidate: 0, missing: 0, review: 0, errors: 0, warnings: [] }),
    getV2SyncChanges: async () => ({ jobId: 7, status: "preview", totalChanges: 0, changes: [] }),
    applyV2SyncPreview: async (jobId) => { appliedJob = jobId; return { jobId, status: "completed", totalFiles: 0, added: 0, updated: 0, moved: 0, restored: 0, missingCandidate: 0, missing: 0, review: 0, errors: 0, warnings: [] }; },
    getSetting: async () => null,
    setSetting: async (key, value) => { if (key === "alist_credentials") savedCredential = value; },
    close: async () => {}
  };
  const { server } = await createApp({
    publicDir: path.resolve("public"), database: { url: "postgresql://test:test@127.0.0.1/test", ssl: "disable", poolMax: 1 }, nodeEnv: "test",
    admin: { username: "admin", passwordHash, sessionSecret: "test-session-secret" }, credentialEncryptionKey: Buffer.alloc(32, 1).toString("base64"),
    alist: { baseUrl: "https://example.com", sourcePath: "/root", token: "", password: "", timeoutMs: 1000, maxDepth: 3 }
  }, { database, createAListClient: (alist) => {
    alistClientOptions.push(alist);
    return {
      hasCredentials: () => Boolean(alist.username && alist.userPassword),
      authenticate: async () => "test-token",
      listPage: async () => ({ content: [] }),
      listAll: async () => []
    };
  } });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => { await new Promise((resolve) => server.close(resolve)); });
  const port = server.address().port;
  const catalog = await fetch(`http://127.0.0.1:${port}/api/catalog`);
  assert.equal(catalog.status, 200);
  const missingSoftware = await fetch(`http://127.0.0.1:${port}/api/software/0000000000000000`);
  assert.equal(missingSoftware.status, 404);
  const denied = await fetch(`http://127.0.0.1:${port}/api/admin/status`);
  assert.equal(denied.status, 401);
  const invalidLogin = await fetch(`http://127.0.0.1:${port}/api/admin/login`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "admin", password: "wrong" })
  });
  assert.equal(invalidLogin.status, 401);
  const login = await fetch(`http://127.0.0.1:${port}/api/admin/login`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "admin", password: "secret" })
  });
  assert.equal(login.status, 200);
  const loginCookie = login.headers.get("set-cookie");
  const cookie = loginCookie.split(";", 1)[0];
  assert.match(cookie, /^software_harbor_admin=/);
  assert.doesNotMatch(loginCookie, /; Secure/);
  const session = await fetch(`http://127.0.0.1:${port}/api/admin/session`, { headers: { cookie } });
  assert.equal((await session.json()).authenticated, true);
  const dashboard = await fetch(`http://127.0.0.1:${port}/api/admin/dashboard`, { headers: { cookie } });
  assert.equal(dashboard.status, 200);
  const saveAList = await fetch(`http://127.0.0.1:${port}/api/admin/alist/save`, {
    method: "POST", headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ baseUrl: "https://pan.example.com", sourcePath: "/软件", username: "reader", password: "alist-secret" })
  });
  assert.equal(saveAList.status, 200);
  assert.equal(savedCredential.includes("alist-secret"), false);
  const editWithoutPassword = await fetch(`http://127.0.0.1:${port}/api/admin/alist/save`, {
    method: "POST", headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ baseUrl: "https://pan.example.com", sourcePath: "/软件-新版", username: "reader", password: "" })
  });
  assert.equal(editWithoutPassword.status, 200);
  assert.equal((await editWithoutPassword.json()).passwordReused, true);
  assert.equal(alistClientOptions.at(-1).userPassword, "alist-secret");
  const preview = await fetch(`http://127.0.0.1:${port}/api/admin/sync/scan`, { method: "POST", headers: { cookie } });
  assert.equal(preview.status, 200);
  assert.equal((await preview.json()).status, "preview");
  assert.equal(appliedJob, null);
  const apply = await fetch(`http://127.0.0.1:${port}/api/admin/sync/apply`, { method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify({ jobId: 7 }) });
  assert.equal(apply.status, 200);
  assert.equal(appliedJob, 7);
  const alistSettings = await fetch(`http://127.0.0.1:${port}/api/admin/alist`, { headers: { cookie } });
  const settingsData = await alistSettings.json();
  assert.equal(settingsData.username, "reader");
  assert.equal(settingsData.sourcePath, "/软件-新版");
  const allowed = await fetch(`http://127.0.0.1:${port}/api/admin/status`, { headers: { cookie } });
  assert.equal(allowed.status, 200);
});

test("受信任反向代理传入 HTTPS 时设置 Secure 会话 Cookie", async (t) => {
  const passwordHash = await hashPassword("secret", "proxy-test-salt");
  const emptyStats = { software: 0, assets: 0, described: 0, legacy: 0, lastRun: null };
  const database = {
    getSetting: async () => null, getStats: async () => emptyStats, close: async () => {},
    health: async () => {}, readV2Catalog: async () => ({ categories: [], items: [] })
  };
  const { server } = await createApp({
    publicDir: path.resolve("public"), database: { url: "postgresql://test:test@127.0.0.1/test", ssl: "disable", poolMax: 1 },
    nodeEnv: "test", trustProxy: true,
    admin: { username: "admin", passwordHash, sessionSecret: "test-session-secret" },
    credentialEncryptionKey: Buffer.alloc(32, 1).toString("base64"),
    alist: { baseUrl: "https://example.com", sourcePath: "/root", token: "", password: "", timeoutMs: 1000, maxDepth: 3 }
  }, { database, createAListClient: () => ({ hasCredentials: () => false }) });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => { await new Promise((resolve) => server.close(resolve)); });
  const port = server.address().port;
  const login = await fetch(`http://127.0.0.1:${port}/api/admin/login`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-proto": "https", "x-forwarded-for": "203.0.113.10" },
    body: JSON.stringify({ username: "admin", password: "secret" })
  });
  assert.equal(login.status, 200);
  assert.match(login.headers.get("set-cookie"), /; Secure/);
});

test("自动同步扫描后立即应用并安排下一次运行", async (t) => {
  const emptyStats = { software: 0, assets: 0, described: 0, legacy: 0, lastRun: null };
  let previewCount = 0;
  let appliedJob = null;
  let scheduledCount = 0;
  const database = {
    getSetting: async () => null,
    getStats: async () => emptyStats,
    getV2Dashboard: async () => ({ overview: emptyStats, categories: [], recentSyncs: [] }),
    createV2SyncPreview: async () => {
      previewCount += 1;
      return { jobId: 41, status: "preview", totalFiles: 0, unchanged: 0, added: 0, updated: 0, moved: 0, restored: 0, missingCandidate: 0, missing: 0, review: 0, errors: 0, warnings: [] };
    },
    applyV2SyncPreview: async (jobId) => {
      appliedJob = jobId;
      return { jobId, status: "completed", totalFiles: 0, unchanged: 0, added: 0, updated: 0, moved: 0, restored: 0, missingCandidate: 0, missing: 0, review: 0, errors: 0, warnings: [] };
    },
    readV2Catalog: async () => ({ version: 4, storage: "postgresql", syncedAt: new Date().toISOString(), categories: [], items: [] }),
    close: async () => {}
  };
  const app = await createApp({
    publicDir: path.resolve("public"),
    database: { url: "postgresql://test:test@127.0.0.1/test", ssl: "disable", poolMax: 1 },
    nodeEnv: "test",
    admin: { username: "admin", passwordHash: "", sessionSecret: "" },
    credentialEncryptionKey: "",
    alist: { baseUrl: "https://example.com", sourcePath: "/软件", token: "token", username: "", userPassword: "", password: "", timeoutMs: 1000, maxDepth: 3 },
    automaticSync: { enabled: true, intervalHours: 6, runOnStartup: false }
  }, {
    database,
    createAListClient: () => ({ hasCredentials: () => true, listAll: async () => [] }),
    scheduleTimeout: () => { scheduledCount += 1; return { unref() {} }; },
    cancelTimeout: () => {}
  });
  await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  t.after(async () => { await new Promise((resolve) => app.server.close(resolve)); });

  assert.equal(app.getAutomaticSyncStatus().enabled, true);
  assert.equal(app.getAutomaticSyncStatus().intervalHours, 6);
  assert.ok(app.getAutomaticSyncStatus().nextRunAt);
  const result = await app.runAutomaticSync();
  assert.equal(previewCount, 1);
  assert.equal(appliedJob, 41);
  assert.equal(result.summary.status, "completed");
  assert.equal(app.getAutomaticSyncStatus().running, false);
  assert.equal(app.getAutomaticSyncStatus().lastError, null);
  assert.ok(app.getAutomaticSyncStatus().nextRunAt);
  assert.equal(scheduledCount, 2);
});

test("下载端点返回 AList 临时直链的 302 重定向", async (t) => {
  const assetId = "1234567890abcdef12345678";
  const database = {
    getSetting: async () => null,
    getStats: async () => ({ software: 1, assets: 1, described: 1, legacy: 0, lastRun: null }),
    getV2Dashboard: async () => ({ overview: {}, categories: [], recentSyncs: [] }),
    getV2Asset: async (id) => id === assetId ? { id, path: "/软件/测试/1.0/test.zip", filename: "test.zip" } : null,
    close: async () => {}
  };
  const directUrl = "https://download.example.com/test.zip?X-Amz-Expires=3600&X-Amz-Signature=test";
  const { server } = await createApp({
    publicDir: path.resolve("public"),
    database: { url: "postgresql://test:test@127.0.0.1/test", ssl: "disable", poolMax: 1 },
    nodeEnv: "test",
    admin: { username: "admin", passwordHash: "", sessionSecret: "" },
    credentialEncryptionKey: "",
    alist: { baseUrl: "https://example.com", sourcePath: "/软件", token: "token", username: "", userPassword: "", password: "", timeoutMs: 1000, maxDepth: 3 },
    automaticSync: { enabled: false, intervalHours: 6, runOnStartup: false }
  }, {
    database,
    createAListClient: () => ({
      hasCredentials: () => true,
      getFile: async () => ({ raw_url: directUrl, header: {} })
    })
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => { await new Promise((resolve) => server.close(resolve)); });
  const response = await fetch(`http://127.0.0.1:${server.address().port}/api/assets/${assetId}/download`, { redirect: "manual" });
  assert.equal(response.status, 302);
  assert.equal(response.headers.get("location"), directUrl);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
});

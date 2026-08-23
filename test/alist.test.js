import assert from "node:assert/strict";
import test from "node:test";
import { AListClient, createDownloadUrl, encodeAListPath, joinAListPath, walkAList } from "../src/alist.js";

test("AList 路径会逐段编码", () => {
  assert.equal(encodeAListPath("/中国移动云盘/我的资源/a b.exe"), "/%E4%B8%AD%E5%9B%BD%E7%A7%BB%E5%8A%A8%E4%BA%91%E7%9B%98/%E6%88%91%E7%9A%84%E8%B5%84%E6%BA%90/a%20b.exe");
  assert.equal(joinAListPath("/软件/", "/工具.exe"), "/软件/工具.exe");
  assert.match(createDownloadUrl("https://example.com/", "/软件/a.exe", "abc/123"), /^https:\/\/example\.com\/d\/.*\?sign=abc%2F123$/);
});

test("递归遍历目录并处理分页", async () => {
  const calls = [];
  const fetchImpl = async (_url, options) => {
    const body = JSON.parse(options.body);
    calls.push(body);
    const responses = {
      "/root:1": { content: [{ name: "软件", is_dir: true }, { name: "readme.txt", is_dir: false, size: 1 }], has_more: true },
      "/root:2": { content: [{ name: "压缩包", is_dir: true }], has_more: false },
      "/root/软件:1": { content: [{ name: "tool.exe", is_dir: false, size: 2 }], has_more: false },
      "/root/压缩包:1": { content: [], has_more: false }
    };
    return { ok: true, json: async () => ({ code: 200, data: responses[`${body.path}:${body.page}`] }) };
  };
  const client = new AListClient({ baseUrl: "https://example.com", token: "token", password: "", timeoutMs: 1000 }, fetchImpl);
  const result = await walkAList(client, "/root", { maxDepth: 3, refresh: true });
  assert.deepEqual(result.files.map((file) => file.path), ["/root/readme.txt", "/root/软件/tool.exe"]);
  assert.equal(result.directories.length, 2);
  assert.equal(calls.length, 4);
  assert.equal(calls[0].refresh, true);
});

test("AList 401 会提示检查服务端凭据", async () => {
  const fetchImpl = async () => ({ ok: true, json: async () => ({ code: 401, message: "Guest user is disabled" }) });
  const client = new AListClient({ baseUrl: "https://example.com", token: "", password: "", timeoutMs: 1000 }, fetchImpl);
  await assert.rejects(() => client.listAll("/root"), /AList 凭据/);
});

test("专用账号自动登录，并在 401 后刷新令牌", async () => {
  const calls = [];
  let logins = 0;
  const fetchImpl = async (url, options) => {
    calls.push({ url, headers: options.headers });
    if (url.endsWith("/api/auth/login")) {
      logins += 1;
      return { ok: true, json: async () => ({ code: 200, data: { token: `token-${logins}` } }) };
    }
    if (calls.filter((call) => call.url.endsWith("/api/fs/list")).length === 1) {
      return { ok: true, json: async () => ({ code: 401, message: "expired" }) };
    }
    return { ok: true, json: async () => ({ code: 200, data: { content: [], has_more: false } }) };
  };
  const client = new AListClient({
    baseUrl: "https://example.com", token: "", username: "reader", userPassword: "secret",
    clientId: "software-harbor", password: "", timeoutMs: 1000
  }, fetchImpl);
  await client.listAll("/");
  assert.equal(logins, 2);
  assert.equal(calls.at(-1).headers.authorization, "token-2");
  assert.equal(calls[0].headers["client-id"], "software-harbor");
});

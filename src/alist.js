function normalizePath(value) {
  return `/${String(value || "").split("/").filter(Boolean).join("/")}`;
}

export function joinAListPath(parent, name) {
  return normalizePath(`${normalizePath(parent)}/${String(name).replace(/^\/+/, "")}`);
}

export function encodeAListPath(value) {
  return normalizePath(value).split("/").map((part, index) => index === 0 ? "" : encodeURIComponent(part)).join("/");
}

export function createDownloadUrl(baseUrl, filePath, sign = "") {
  const url = `${String(baseUrl).replace(/\/$/, "")}/d${encodeAListPath(filePath)}`;
  return sign ? `${url}?sign=${encodeURIComponent(sign)}` : url;
}

export class AListClient {
  constructor(options, fetchImpl = globalThis.fetch) {
    this.baseUrl = options.baseUrl;
    this.token = options.token;
    this.username = options.username;
    this.userPassword = options.userPassword;
    this.clientId = options.clientId || "software-harbor";
    this.password = options.password;
    this.timeoutMs = options.timeoutMs;
    this.fetch = fetchImpl;
    this.loginPromise = null;
  }

  hasCredentials() {
    return Boolean(this.token || (this.username && this.userPassword));
  }

  async listPage(path, page = 1, refresh = false) {
    return this.request("/api/fs/list", { path, password: this.password, page, per_page: 500, refresh });
  }

  async getFile(path) {
    return this.request("/api/fs/get", { path, password: this.password, refresh: false });
  }

  async readText(path, maxBytes = 131072) {
    const file = await this.getFile(path);
    if (Number(file.size) > maxBytes) throw new Error(`说明文件过大：${path}`);
    if (!file.raw_url) throw new Error(`AList 未返回说明文件地址：${path}`);
    const url = new URL(file.raw_url, this.baseUrl);
    if (!/^https?:$/.test(url.protocol)) throw new Error(`说明文件使用了不支持的协议：${url.protocol}`);
    let headers = file.header || {};
    if (typeof headers === "string") {
      try { headers = JSON.parse(headers); } catch { headers = {}; }
    }
    if (!headers || typeof headers !== "object" || Array.isArray(headers)) headers = {};
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await this.fetch(url, { headers, redirect: "follow", signal: controller.signal });
      if (!response.ok) throw new Error(`读取说明文件失败：HTTP ${response.status}`);
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength > maxBytes) throw new Error(`说明文件超过 ${maxBytes} 字节：${path}`);
      return new TextDecoder("utf-8", { fatal: false }).decode(buffer).replace(/^\uFEFF/, "");
    } catch (error) {
      if (error.name === "AbortError") throw new Error(`读取说明文件超时：${path}`);
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async postJson(endpoint, body, authorization = "") {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);
    const headers = { "content-type": "application/json", "client-id": this.clientId };
    if (authorization) headers.authorization = authorization;

    try {
      const response = await this.fetch(`${this.baseUrl}${endpoint}`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal
      });
      if (!response.ok) throw new Error(`AList HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      if (error.name === "AbortError") throw new Error(`AList 请求超时（${this.timeoutMs}ms）`);
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async authenticate(force = false) {
    if (this.token && !force) return this.token;
    if (!this.username || !this.userPassword) {
      throw new Error("AList 凭据未配置，请设置 ALIST_TOKEN 或 ALIST_USERNAME/ALIST_PASSWORD");
    }
    if (!this.loginPromise) {
      this.loginPromise = this.postJson("/api/auth/login", {
        username: this.username,
        password: this.userPassword
      }).then((payload) => {
        if (payload.code !== 200 || !payload.data?.token) {
          throw new Error(`AList 登录失败：${payload.message || `接口状态码 ${payload.code}`}`);
        }
        this.token = payload.data.token;
        return this.token;
      }).finally(() => { this.loginPromise = null; });
    }
    return this.loginPromise;
  }

  async request(endpoint, body, retryOnUnauthorized = true) {
    if (!this.token && this.username && this.userPassword) await this.authenticate();
    const payload = await this.postJson(endpoint, body, this.token);
    if (payload.code === 401 && retryOnUnauthorized && this.username && this.userPassword) {
      this.token = "";
      await this.authenticate(true);
      return this.request(endpoint, body, false);
    }
    if (payload.code !== 200 || !payload.data) {
      const detail = payload.message || `接口状态码 ${payload.code}`;
      if (payload.code === 401) throw new Error(`AList 拒绝访问：${detail}。请检查服务端 AList 凭据`);
      throw new Error(`AList 返回错误：${detail}`);
    }
    return payload.data;
  }

  async listAll(path, refresh = false) {
    const content = [];
    let page = 1;
    while (true) {
      const data = await this.listPage(path, page, refresh && page === 1);
      content.push(...(Array.isArray(data.content) ? data.content : []));
      const hasMore = data.has_more === true || (Number(data.pages_total) > page);
      if (!hasMore) break;
      page += 1;
      if (page > 10000) throw new Error("AList 分页数量异常，已停止同步");
    }
    return content;
  }
}

export async function walkAList(client, rootPath, options = {}) {
  const maxDepth = options.maxDepth ?? 12;
  const refresh = options.refresh ?? false;
  const files = [];
  const directories = [];
  const queue = [{ path: normalizePath(rootPath), depth: 0 }];

  while (queue.length) {
    const current = queue.shift();
    if (current.depth > maxDepth) throw new Error(`目录层级超过 ALIST_MAX_DEPTH=${maxDepth}`);
    const entries = await client.listAll(current.path, refresh);
    for (const entry of entries) {
      if (!entry?.name) continue;
      const entryPath = joinAListPath(current.path, entry.name);
      const normalized = { ...entry, path: entryPath };
      if (entry.is_dir) {
        directories.push(normalized);
        queue.push({ path: entryPath, depth: current.depth + 1 });
      } else {
        files.push(normalized);
      }
    }
  }

  return { files, directories };
}

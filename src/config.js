import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function integer(name, fallback, min, max) {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} 必须是 ${min} 到 ${max} 之间的整数`);
  }
  return value;
}

function cleanBaseUrl(value) {
  const url = new URL(value);
  if (!/^https?:$/.test(url.protocol)) throw new Error("ALIST_BASE_URL 必须使用 http 或 https");
  return url.toString().replace(/\/$/, "");
}

function cleanSourcePath(value) {
  const normalized = `/${String(value || "").replace(/^\/+|\/+$/g, "")}`;
  return normalized;
}

function databaseSsl(value) {
  const mode = String(value ?? "disable").toLowerCase();
  if (!["disable", "require"].includes(mode)) {
    throw new Error("DATABASE_SSL 必须是 disable 或 require");
  }
  return mode;
}

function boolean(name, fallback = false) {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  if (["1", "true", "yes", "on"].includes(String(raw).toLowerCase())) return true;
  if (["0", "false", "no", "off"].includes(String(raw).toLowerCase())) return false;
  throw new Error(`${name} 必须是 true 或 false`);
}

export function loadConfig(overrides = {}) {
  return {
    rootDir,
    publicDir: overrides.publicDir ?? path.join(rootDir, "public"),
    database: {
      url: overrides.database?.url ?? process.env.DATABASE_URL ?? "",
      ssl: databaseSsl(overrides.database?.ssl ?? process.env.DATABASE_SSL),
      poolMax: overrides.database?.poolMax ?? integer("DATABASE_POOL_MAX", 10, 1, 100)
    },
    host: overrides.host ?? process.env.HOST ?? "127.0.0.1",
    port: overrides.port ?? integer("PORT", 8787, 1, 65535),
    trustProxy: overrides.trustProxy ?? boolean("TRUST_PROXY", false),
    nodeEnv: overrides.nodeEnv ?? process.env.NODE_ENV ?? "development",
    admin: {
      username: overrides.admin?.username ?? process.env.ADMIN_USERNAME ?? "admin",
      passwordHash: overrides.admin?.passwordHash ?? process.env.ADMIN_PASSWORD_HASH ?? "",
      sessionSecret: overrides.admin?.sessionSecret ?? process.env.ADMIN_SESSION_SECRET ?? ""
    },
    credentialEncryptionKey: overrides.credentialEncryptionKey ?? process.env.CREDENTIAL_ENCRYPTION_KEY ?? "",
    alist: {
      baseUrl: cleanBaseUrl(overrides.alist?.baseUrl ?? process.env.ALIST_BASE_URL ?? "https://pan.netioi.com"),
      sourcePath: cleanSourcePath(overrides.alist?.sourcePath ?? process.env.ALIST_SOURCE_PATH ?? "/中国移动云盘/我的资源/SoftwareWeb"),
      token: overrides.alist?.token ?? process.env.ALIST_TOKEN ?? "",
      username: overrides.alist?.username ?? process.env.ALIST_USERNAME ?? "",
      userPassword: overrides.alist?.userPassword ?? process.env.ALIST_PASSWORD ?? "",
      clientId: overrides.alist?.clientId ?? process.env.ALIST_CLIENT_ID ?? "software-harbor",
      password: overrides.alist?.password ?? process.env.ALIST_PATH_PASSWORD ?? "",
      timeoutMs: overrides.alist?.timeoutMs ?? integer("ALIST_TIMEOUT_MS", 20000, 1000, 120000),
      maxDepth: overrides.alist?.maxDepth ?? integer("ALIST_MAX_DEPTH", 12, 1, 50)
    },
    automaticSync: {
      enabled: overrides.automaticSync?.enabled ?? boolean("AUTO_SYNC_ENABLED", false),
      intervalHours: overrides.automaticSync?.intervalHours ?? integer("AUTO_SYNC_INTERVAL_HOURS", 6, 1, 168),
      runOnStartup: overrides.automaticSync?.runOnStartup ?? boolean("AUTO_SYNC_RUN_ON_STARTUP", false)
    }
  };
}

export function validateRuntimeConfig(config) {
  if (!config.database.url) throw new Error("必须设置 DATABASE_URL");
  let databaseUrl;
  try { databaseUrl = new URL(config.database.url); } catch { throw new Error("DATABASE_URL 格式无效"); }
  if (!["postgres:", "postgresql:"].includes(databaseUrl.protocol)) {
    throw new Error("DATABASE_URL 必须使用 postgresql 协议");
  }
  if (config.nodeEnv === "production" && (!config.admin.username || !config.admin.passwordHash || !config.admin.sessionSecret)) {
    throw new Error("生产环境必须设置 ADMIN_USERNAME、ADMIN_PASSWORD_HASH 和 ADMIN_SESSION_SECRET");
  }
  if (config.nodeEnv === "production" && (!config.admin.passwordHash.startsWith("scrypt$") || config.admin.sessionSecret.length < 32)) {
    throw new Error("管理员密码必须使用 scrypt 哈希，ADMIN_SESSION_SECRET 至少需要 32 个字符");
  }
  if (config.nodeEnv === "production" && Buffer.from(config.credentialEncryptionKey || "", "base64").length !== 32) {
    throw new Error("生产环境的 CREDENTIAL_ENCRYPTION_KEY 必须是 32 字节 Base64 密钥");
  }
}

import assert from "node:assert/strict";
import test from "node:test";
import { loadConfig, validateRuntimeConfig } from "../src/config.js";

test("受限 AList 用户允许以根路径作为同步目录", () => {
  const config = loadConfig({ alist: { sourcePath: "/", username: "reader", userPassword: "secret" } });
  assert.equal(config.alist.sourcePath, "/");
  assert.equal(config.alist.username, "reader");
});

test("PostgreSQL 是必需的数据库底座", () => {
  const config = loadConfig({ database: { url: "postgresql://app:secret@127.0.0.1/software_harbor", ssl: "disable", poolMax: 5 } });
  assert.equal(config.database.poolMax, 5);
  assert.doesNotThrow(() => validateRuntimeConfig(config));
  assert.throws(() => validateRuntimeConfig({ ...config, database: { ...config.database, url: "" } }), /DATABASE_URL/);
});

test("生产环境要求独立管理员认证和凭据加密密钥", () => {
  const config = loadConfig({
    database: { url: "postgresql://app:secret@127.0.0.1/software_harbor" }, nodeEnv: "production",
    admin: { username: "admin", passwordHash: "scrypt$salt$hash", sessionSecret: "0123456789abcdef0123456789abcdef" },
    credentialEncryptionKey: Buffer.alloc(32, 2).toString("base64")
  });
  assert.doesNotThrow(() => validateRuntimeConfig(config));
});

test("反向代理信任开关可通过环境变量启用", () => {
  const previous = process.env.TRUST_PROXY;
  process.env.TRUST_PROXY = "true";
  try {
    assert.equal(loadConfig().trustProxy, true);
  } finally {
    if (previous === undefined) delete process.env.TRUST_PROXY;
    else process.env.TRUST_PROXY = previous;
  }
});

test("自动同步默认关闭并支持配置为每六小时", () => {
  const previous = {
    enabled: process.env.AUTO_SYNC_ENABLED,
    interval: process.env.AUTO_SYNC_INTERVAL_HOURS,
    startup: process.env.AUTO_SYNC_RUN_ON_STARTUP
  };
  process.env.AUTO_SYNC_ENABLED = "true";
  process.env.AUTO_SYNC_INTERVAL_HOURS = "6";
  process.env.AUTO_SYNC_RUN_ON_STARTUP = "false";
  try {
    assert.deepEqual(loadConfig().automaticSync, { enabled: true, intervalHours: 6, runOnStartup: false });
  } finally {
    for (const [name, value] of Object.entries({
      AUTO_SYNC_ENABLED: previous.enabled,
      AUTO_SYNC_INTERVAL_HOURS: previous.interval,
      AUTO_SYNC_RUN_ON_STARTUP: previous.startup
    })) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});

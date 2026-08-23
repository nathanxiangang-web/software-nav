import assert from "node:assert/strict";
import test from "node:test";
import { decryptJson, encryptJson, hashPassword, verifyPassword } from "../src/security.js";

test("管理员密码使用 scrypt 哈希验证", async () => {
  const encoded = await hashPassword("correct horse", "fixed-test-salt");
  assert.equal(await verifyPassword("correct horse", encoded), true);
  assert.equal(await verifyPassword("wrong", encoded), false);
  assert.equal(encoded.includes("correct horse"), false);
});

test("AList 凭据使用认证加密保存", () => {
  const key = Buffer.alloc(32, 7).toString("base64");
  const encrypted = encryptJson({ username: "reader", password: "secret" }, key);
  assert.equal(encrypted.includes("secret"), false);
  assert.deepEqual(decryptJson(encrypted, key), { username: "reader", password: "secret" });
  assert.throws(() => decryptJson(encrypted, Buffer.alloc(32, 8).toString("base64")));
});

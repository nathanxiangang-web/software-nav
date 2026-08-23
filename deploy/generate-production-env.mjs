import crypto from "node:crypto";
import { hashPassword } from "../src/security.js";

const chunks = [];
for await (const chunk of process.stdin) chunks.push(chunk);
const password = Buffer.concat(chunks).toString("utf8").replace(/[\r\n]+$/, "");
if (password.length < 16) {
  console.error("后台密码至少需要 16 个字符");
  process.exit(1);
}

const domain = String(process.argv[2] || "software.netioi.com").trim();
if (!/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9][a-z0-9-]{0,61}$/i.test(domain)) {
  console.error("域名格式无效");
  process.exit(1);
}

const adminHash = await hashPassword(password);
const randomHex = (bytes) => crypto.randomBytes(bytes).toString("hex");

process.stdout.write([
  "COMPOSE_PROJECT_NAME=software-harbor",
  `SOFTWARE_HARBOR_HOST=${domain}`,
  `SOFTWARE_HARBOR_DB_PASSWORD=${randomHex(32)}`,
  "SOFTWARE_HARBOR_ADMIN_USERNAME=admin",
  `SOFTWARE_HARBOR_ADMIN_PASSWORD_HASH='${adminHash}'`,
  `SOFTWARE_HARBOR_SESSION_SECRET=${crypto.randomBytes(48).toString("base64url")}`,
  `SOFTWARE_HARBOR_CREDENTIAL_KEY=${crypto.randomBytes(32).toString("base64")}`,
  "SOFTWARE_HARBOR_ALIST_URL=http://alist:5244",
  "SOFTWARE_HARBOR_ALIST_PATH=/软件",
  ""
].join("\n"));

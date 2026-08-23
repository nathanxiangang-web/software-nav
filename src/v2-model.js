import crypto from "node:crypto";

const descriptorPattern = /^(软件说明|说明|readme|info|description)\.(md|txt)$/i;
const supportPattern = /^(icon|logo|cover|封面)\.(png|jpe?g|webp|svg|ico)$/i;

export function stableId(namespace, value) {
  return crypto.createHash("sha256").update(`${namespace}:${value}`).digest("hex").slice(0, 24);
}

export function slugify(value, fallback = "software") {
  const slug = String(value || "").normalize("NFKC").toLocaleLowerCase("en-US")
    .replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 96);
  return slug || fallback;
}

export function extensionOf(name) {
  const lower = String(name || "").toLowerCase();
  if (lower.endsWith(".tar.gz")) return "tar.gz";
  const index = lower.lastIndexOf(".");
  return index > 0 ? lower.slice(index + 1) : "";
}

export function packageTypeOf(name) {
  const extension = extensionOf(name);
  return ({ exe: "exe", msi: "msi", zip: "zip", "7z": "7z", rar: "rar", msix: "msix", appx: "appx", iso: "iso", dmg: "dmg", pkg: "pkg", apk: "apk", "tar.gz": "tar.gz" })[extension] || extension || "unknown";
}

export function architectureOf(name) {
  const value = String(name || "").toLowerCase();
  if (/(^|[^a-z0-9])(arm64|aarch64)([^a-z0-9]|$)/.test(value)) return "arm64";
  if (/(^|[^a-z0-9])(x64|amd64|win64|64[ -]?bit)([^a-z0-9]|$)/.test(value)) return "x64";
  if (/(^|[^a-z0-9])(x86|win32|32[ -]?bit|i386)([^a-z0-9]|$)/.test(value)) return "x86";
  if (/(^|[^a-z0-9])(arm|arm32)([^a-z0-9]|$)/.test(value)) return "arm";
  return "unknown";
}

export function variantOf(name) {
  const value = String(name || "").toLowerCase();
  if (/portable|便携|绿色/.test(value)) return "portable";
  if (/offline|完整包|离线/.test(value)) return "offline";
  if (/online|websetup|在线/.test(value)) return "online";
  if (/installer|setup|安装/.test(value)) return "installer";
  return "standard";
}

export function extractVersion(value) {
  const text = String(value || "").replace(/\.(exe|msi|zip|7z|rar|msix|appx|iso|dmg|pkg|apk|tar\.gz)$/i, "");
  const dotted = text.match(/(?:^|[^\d])v?(\d+(?:\.\d+){1,4}(?:[-_](?:alpha|beta|rc)\d*)?)(?=$|[^\d])/i);
  if (dotted) return dotted[1].replace(/_/g, "-");
  const windows = text.match(/(?:^|[^a-z0-9])(\d{2}H[12])(?:$|[^a-z0-9])/i);
  if (windows) return windows[1].toUpperCase();
  const release = text.match(/(?:^|[^a-z0-9])(R\d{4}[a-z])(?:$|[^a-z0-9])/i);
  if (release) return `${release[1][0].toUpperCase()}${release[1].slice(1)}`;
  return "unknown";
}

export function normalizeVersion(value) {
  const version = String(value || "unknown").replace(/^v/i, "");
  if (version === "unknown") return [];
  const numeric = version.match(/^\d+(?:\.\d+)*$/);
  if (numeric) return version.split(".").map((part) => Number(part));
  const windows = version.match(/^(\d{2})H([12])$/i);
  if (windows) return [2000 + Number(windows[1]), Number(windows[2])];
  const dated = version.match(/^R?(\d{4})[.\-]?([a-z]|\d{1,2})?$/i);
  if (dated) return [Number(dated[1]), dated[2] ? (/^\d+$/.test(dated[2]) ? Number(dated[2]) : dated[2].toLowerCase().charCodeAt(0) - 96) : 0];
  return version.toLowerCase().split(/[._\-+]/).map((part) => /^\d+$/.test(part) ? Number(part) : part);
}

export function compareVersions(left, right) {
  const a = normalizeVersion(left);
  const b = normalizeVersion(right);
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const av = a[index] ?? 0;
    const bv = b[index] ?? 0;
    if (av === bv) continue;
    if (typeof av === "number" && typeof bv === "number") return av - bv;
    return String(av).localeCompare(String(bv), "en", { numeric: true, sensitivity: "base" });
  }
  return 0;
}

function relativeParts(rootPath, value) {
  const root = rootPath === "/" ? "" : String(rootPath).replace(/\/$/, "");
  const relative = String(value).startsWith(`${root}/`) ? String(value).slice(root.length + 1) : String(value).replace(/^\//, "");
  return relative.split("/").filter(Boolean);
}

function stripExtension(name) {
  const value = String(name || "");
  if (/\.tar\.gz$/i.test(value)) return value.slice(0, -7);
  const index = value.lastIndexOf(".");
  return index > 0 ? value.slice(0, index) : value;
}

function inferredSoftwareName(filename) {
  return stripExtension(filename)
    .replace(/(?:^|[-_. ])v?\d+(?:\.\d+){1,4}(?:[-_](?:alpha|beta|rc)\d*)?/ig, " ")
    .replace(/(?:^|[-_. ])(?:x64|amd64|win64|64[ -]?bit|x86|win32|32[ -]?bit|i386|arm64|aarch64)(?=$|[-_. ])/ig, " ")
    .replace(/(?:^|[-_. ])(?:portable|installer|setup|offline|online)(?=$|[-_. ])/ig, " ")
    .replace(/[-_.]+/g, " ").replace(/\s+/g, " ").trim() || stripExtension(filename);
}

export function isDescriptor(name) { return descriptorPattern.test(String(name || "")); }
export function isSupportFile(name) { return supportPattern.test(String(name || "")); }

export function metadataFingerprint({ storageId, path, size, modifiedAt }) {
  return crypto.createHash("sha256").update([storageId, path, Number(size) || 0, modifiedAt || ""].join("\n")).digest("hex");
}

export function identifyAsset(file, { rootPath, storageId = "alist-main", descriptions = new Map() } = {}) {
  const parts = relativeParts(rootPath, file.path);
  const filename = file.name || parts.at(-1) || "unknown";
  const directoryParts = parts.slice(0, -1);
  let category = directoryParts[0] || "待确认";
  let softwareName = "";
  let version = "unknown";
  let confidence = "low";
  let identificationSource = "filename";

  if (directoryParts.length >= 3) {
    [category, softwareName, version] = directoryParts;
    confidence = "high";
    identificationSource = "version_directory";
  } else if (directoryParts.length === 2) {
    [category, softwareName] = directoryParts;
    const description = descriptions.get(`/${directoryParts.join("/")}`);
    const describedVersion = description?.metadata?.version || description?.version;
    version = String(describedVersion || extractVersion(filename));
    confidence = description ? "high" : (version === "unknown" ? "low" : "medium");
    identificationSource = description ? "description" : "software_directory";
  } else {
    softwareName = inferredSoftwareName(filename);
    version = extractVersion(filename);
    confidence = "low";
    identificationSource = "legacy_filename";
  }

  const normalizedVersion = version && version !== "unknown" ? version.replace(/^v/i, "") : "unknown";
  const softwareSlug = slugify(softwareName, `pending-${stableId("pending", file.path).slice(0, 12)}`);
  const modifiedAt = file.modified || file.created || null;
  const architecture = architectureOf(filename);
  const packageType = packageTypeOf(filename);
  const publishable = confidence !== "low";
  const reviewRequired = confidence === "low" || normalizedVersion === "unknown";
  return {
    storageId, sourcePath: file.path, filename, extension: extensionOf(filename),
    size: Number(file.size) || 0, modifiedAt,
    category, softwareName, softwareSlug, version: normalizedVersion,
    versionNormalized: normalizeVersion(normalizedVersion), channel: "stable",
    architectureAuto: architecture, packageTypeAuto: packageType, variant: variantOf(filename), language: "unknown",
    confidence, identificationSource, publishable, reviewRequired,
    sourceFingerprint: metadataFingerprint({ storageId, path: file.path, size: file.size, modifiedAt })
  };
}

export function moveMatchKey(asset) {
  return [String(asset.filename || "").toLowerCase(), Number(asset.size) || 0, String(asset.softwareSlug || ""), String(asset.version || "unknown")].join("|");
}

export function physicalMoveMatchKey(asset) {
  return [String(asset.filename || "").trim().toLowerCase(), Number(asset.size) || 0].join("|");
}

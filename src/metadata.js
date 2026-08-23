import crypto from "node:crypto";

const descriptionPattern = /^(软件说明|说明|readme|info|description)\.(md|txt)$/i;
const supportPattern = /^(icon|logo|cover|封面)\.(png|jpe?g|webp|svg|ico)$/i;

function hash(value) {
  return crypto.createHash("sha256").update(value).digest("hex").slice(0, 16);
}

function directoryOf(filePath) {
  const index = filePath.lastIndexOf("/");
  return index > 0 ? filePath.slice(0, index) : "/";
}

function relativeParts(rootPath, value) {
  const root = rootPath === "/" ? "" : rootPath.replace(/\/$/, "");
  const relative = value.startsWith(`${root}/`) ? value.slice(root.length + 1) : value.replace(/^\//, "");
  return relative.split("/").filter(Boolean);
}

function extensionOf(name) {
  const lower = name.toLowerCase();
  if (lower.endsWith(".tar.gz")) return "tar.gz";
  const index = name.lastIndexOf(".");
  return index > 0 ? name.slice(index + 1).toLowerCase() : "";
}

function stripExtension(name) {
  if (/\.tar\.gz$/i.test(name)) return name.slice(0, -7);
  const index = name.lastIndexOf(".");
  return index > 0 ? name.slice(0, index) : name;
}

function parseScalar(value) {
  const trimmed = value.trim();
  if (/^\[.*\]$/.test(trimmed)) return trimmed.slice(1, -1).split(",").map((item) => item.trim()).filter(Boolean);
  if (/^(true|false)$/i.test(trimmed)) return trimmed.toLowerCase() === "true";
  return trimmed.replace(/^(["'])(.*)\1$/, "$2");
}

export function parseSoftwareDescription(text) {
  const normalized = String(text || "").replace(/\r\n/g, "\n");
  const match = normalized.match(/^---\n([\s\S]*?)\n---(?:\n|$)([\s\S]*)$/);
  const metadata = {};
  let body = normalized.trim();
  if (match) {
    body = match[2].trim();
    for (const line of match[1].split("\n")) {
      if (!line.trim() || line.trim().startsWith("#")) continue;
      const separator = line.indexOf(":");
      if (separator < 1) continue;
      metadata[line.slice(0, separator).trim().toLowerCase()] = parseScalar(line.slice(separator + 1));
    }
  }
  const firstParagraph = body.split(/\n\s*\n/).map((part) => part.replace(/^#+\s*/gm, "").trim()).find(Boolean) || "";
  return {
    metadata,
    body,
    summary: String(metadata.summary || firstParagraph).replace(/\s+/g, " ").slice(0, 240)
  };
}

function assetFrom(file, softwareId, isPrimary = false) {
  return {
    id: hash(file.path), softwareId, name: file.name, path: file.path,
    size: Number(file.size) || 0, modified: file.modified || file.created || null,
    extension: extensionOf(file.name), isPrimary
  };
}

function baseRecord({ id, sourceKey, name, category, folder, parsed = {}, primary, assets, metadataStatus, modified }) {
  const meta = parsed.metadata || {};
  const tags = Array.isArray(meta.tags) ? meta.tags : String(meta.tags || "").split(",").map((tag) => tag.trim()).filter(Boolean);
  return {
    id, sourceKey, name, category, folder,
    summary: parsed.summary || "暂无软件说明",
    description: parsed.body || "",
    version: String(meta.version || ""),
    platform: String(meta.platform || "Windows"),
    architecture: String(meta.architecture || meta.arch || ""),
    license: String(meta.license || ""),
    homepage: String(meta.homepage || ""),
    tags,
    featured: meta.featured === true,
    metadataStatus,
    modified: modified || primary?.modified || null,
    primaryAssetId: primary?.id || "",
    assets
  };
}

export async function buildSoftwareIndex({ client, files, rootPath }) {
  const warnings = [];
  const records = [];
  const consumed = new Set();
  const filesByDirectory = new Map();
  for (const file of files) {
    const directory = directoryOf(file.path);
    if (!filesByDirectory.has(directory)) filesByDirectory.set(directory, []);
    filesByDirectory.get(directory).push(file);
  }

  for (const [directory, directFiles] of filesByDirectory) {
    const descriptor = directFiles.find((file) => descriptionPattern.test(file.name));
    if (!descriptor) continue;
    const directoryParts = relativeParts(rootPath, directory);
    if (directoryParts.length < 2) {
      warnings.push(`${descriptor.path} 位于分类层，已忽略；说明文件应放在软件子文件夹内`);
      consumed.add(descriptor.path);
      continue;
    }
    let parsed;
    try {
      parsed = parseSoftwareDescription(await client.readText(descriptor.path));
    } catch (error) {
      warnings.push(`${descriptor.path}：${error.message}`);
      parsed = parseSoftwareDescription("");
    }
    const candidates = directFiles.filter((file) => file.path !== descriptor.path && !supportPattern.test(file.name));
    const requestedMain = String(parsed.metadata.main_file || parsed.metadata.file || "");
    let primaryFile = requestedMain ? candidates.find((file) => file.name === requestedMain) : null;
    if (requestedMain && !primaryFile) warnings.push(`${descriptor.path} 指定的 main_file 不存在：${requestedMain}`);
    if (!primaryFile) primaryFile = [...candidates].sort((a, b) => (Number(b.size) || 0) - (Number(a.size) || 0))[0];
    if (!primaryFile) {
      warnings.push(`${directory} 没有可下载的主文件，未发布`);
      directFiles.forEach((file) => consumed.add(file.path));
      continue;
    }
    const id = hash(directory);
    const assets = candidates.map((file) => assetFrom(file, id, file.path === primaryFile.path));
    const primary = assets.find((asset) => asset.isPrimary);
    records.push(baseRecord({
      id, sourceKey: directory,
      name: String(parsed.metadata.name || directoryParts.at(-1)),
      category: directoryParts[0] || "其他",
      folder: directoryParts.slice(1).join(" / "), parsed, primary, assets,
      metadataStatus: "described", modified: primaryFile.modified || primaryFile.created
    }));
    directFiles.forEach((file) => consumed.add(file.path));
  }

  for (const file of files) {
    if (consumed.has(file.path) || descriptionPattern.test(file.name) || supportPattern.test(file.name)) continue;
    const parts = relativeParts(rootPath, file.path);
    const id = hash(file.path);
    const primary = assetFrom(file, id, true);
    records.push(baseRecord({
      id, sourceKey: file.path, name: stripExtension(file.name),
      category: parts.length > 1 ? parts[0] : "其他",
      folder: parts.slice(1, -1).join(" / "), primary, assets: [primary],
      metadataStatus: "legacy", modified: file.modified || file.created
    }));
  }

  records.sort((a, b) => Number(b.featured) - Number(a.featured) || a.category.localeCompare(b.category, "zh-CN") || a.name.localeCompare(b.name, "zh-CN"));
  return { records, warnings };
}

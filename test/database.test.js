import assert from "node:assert/strict";
import test from "node:test";
import { openCatalogDatabase } from "../src/database.js";

function record(id, category = "系统工具") {
  return {
    id, sourceKey: `/软件/${id}`, name: id, category, folder: "", summary: "说明", description: "正文",
    version: "1.0", platform: "Windows", architecture: "x64", license: "免费", homepage: "", tags: ["工具"],
    featured: false, metadataStatus: "described", modified: "2026-01-01", primaryAssetId: `${id}asset`,
    assets: [{ id: `${id}asset`, softwareId: id, name: `${id}.zip`, path: `/软件/${id}.zip`, size: 100, modified: "2026-01-01", extension: "zip", isPrimary: true }]
  };
}

test("PostgreSQL 事务写入、读取和差异统计", { skip: !process.env.TEST_DATABASE_URL }, async (t) => {
  const db = await openCatalogDatabase({ url: process.env.TEST_DATABASE_URL, ssl: "disable", poolMax: 2 });
  t.after(async () => { await db.close(); });
  await db.pool.query("TRUNCATE TABLE audit_log, sync_change, sync_job, recognition_rule, v1_software_map, software_asset, software_release, software_v2, assets, software, settings, sync_runs RESTART IDENTITY CASCADE");
  const first = await db.replaceSoftwareIndex({ records: [record("one")], warnings: [], source: { path: "/软件" }, startedAt: "2026-01-01T00:00:00Z", finishedAt: "2026-01-01T00:01:00Z" });
  assert.equal(first.added, 1);
  assert.equal(first.described, 1);
  const catalog = await db.readCatalog();
  assert.equal(catalog.storage, "postgresql");
  assert.equal(catalog.items[0].downloadUrl, "/api/download/oneasset");
  assert.equal((await db.getAsset("oneasset")).name, "one.zip");
  const detail = await db.getSoftware("one");
  assert.equal(detail.description, "正文");
  assert.equal(detail.assets.length, 1);
  assert.equal(detail.assets[0].downloadUrl, "/api/download/oneasset");
  const dashboard = await db.getDashboard();
  assert.equal(dashboard.overview.software, 1);
  assert.equal(dashboard.categories[0].name, "系统工具");
  const adminList = await db.getAdminSoftware({ query: "one", status: "described" });
  assert.equal(adminList.total, 1);
  assert.equal(adminList.items[0].assetCount, 1);
  const second = await db.replaceSoftwareIndex({ records: [record("one")], warnings: [], source: { path: "/软件" }, startedAt: "2026-01-01T00:02:00Z", finishedAt: "2026-01-01T00:03:00Z" });
  assert.equal(second.added, 0);
  assert.equal(second.removed, 0);

  const snapshot = {
    storageId: "alist-main", sourcePath: "/软件/系统工具/SevenZip/24.09/7z2409-x64.exe", filename: "7z2409-x64.exe",
    extension: "exe", size: 1000, modifiedAt: "2026-01-01T00:00:00Z", category: "系统工具", softwareName: "SevenZip",
    softwareSlug: "sevenzip", version: "24.09", versionNormalized: [24, 9], channel: "stable", architectureAuto: "x64",
    packageTypeAuto: "exe", language: "unknown", variant: "installer", confidence: "high", identificationSource: "version_directory",
    publishable: true, reviewRequired: false, sourceFingerprint: "fingerprint-one"
  };
  const preview = await db.createV2SyncPreview({ sourcePath: "/软件", assets: [snapshot] });
  assert.equal(preview.status, "preview");
  assert.equal(preview.added, 1);
  await db.applyV2SyncPreview(preview.jobId, "test");
  const v2Catalog = await db.readV2Catalog();
  assert.equal(v2Catalog.items[0].slug, "sevenzip");
  assert.equal(v2Catalog.items[0].version, "24.09");

  const movedSnapshot = {
    ...snapshot,
    sourcePath: "/软件/压缩工具/7-Zip/24.09/7z2409-x64.exe",
    category: "压缩工具", softwareName: "7-Zip", softwareSlug: "7-zip",
    sourceFingerprint: "fingerprint-moved",
    softwareMetadata: { name: "7-Zip", displayName: "7-Zip", summary: "压缩工具", description: "说明", tags: ["压缩"] }
  };
  const moved = await db.createV2SyncPreview({ sourcePath: "/软件", assets: [movedSnapshot] });
  assert.equal(moved.moved, 1);
  assert.equal(moved.added, 0);
  await db.applyV2SyncPreview(moved.jobId, "test");
  const movedCatalog = await db.readV2Catalog();
  assert.equal(movedCatalog.items.length, 1);
  assert.equal(movedCatalog.items[0].slug, "7-zip");
  assert.equal(Number((await db.pool.query("SELECT COUNT(*) FROM software_asset")).rows[0].count), 1);

  const unchanged = await db.createV2SyncPreview({ sourcePath: "/软件", assets: [movedSnapshot] });
  assert.equal(unchanged.unchanged, 1);
  await db.applyV2SyncPreview(unchanged.jobId, "test");
  const duplicateSnapshot = { ...movedSnapshot, sourcePath: "/软件/压缩工具/7-Zip/24.09/副本/7z2409-x64.exe", sourceFingerprint: "fingerprint-duplicate" };
  const duplicatePreview = await db.createV2SyncPreview({ sourcePath: "/软件", assets: [duplicateSnapshot, movedSnapshot] });
  assert.equal(duplicatePreview.added, 1);
  assert.equal(duplicatePreview.unchanged, 1);
  assert.equal(duplicatePreview.moved, 0);
  const firstMissing = await db.createV2SyncPreview({ sourcePath: "/软件", assets: [] });
  assert.equal(firstMissing.missingCandidate, 1);
  await db.applyV2SyncPreview(firstMissing.jobId, "test");
  assert.equal((await db.readV2Catalog()).items.length, 0);
  const secondMissing = await db.createV2SyncPreview({ sourcePath: "/软件", assets: [] });
  assert.equal(secondMissing.missing, 1);
  await db.applyV2SyncPreview(secondMissing.jobId, "test");
  assert.equal((await db.getV2Dashboard()).overview.missing, 1);

  const onlineInstaller = {
    ...snapshot,
    sourcePath: "/软件/浏览器/Google Chrome/unknown/ChromeSetup.exe", filename: "ChromeSetup.exe", extension: "exe", size: 2000,
    category: "浏览器", softwareName: "Google Chrome", softwareSlug: "google-chrome", version: "unknown", versionNormalized: [],
    confidence: "high", identificationSource: "version_directory", publishable: true, reviewRequired: true,
    sourceFingerprint: "fingerprint-online-installer",
    softwareMetadata: { name: "Google Chrome", displayName: "Google Chrome", summary: "在线安装器", description: "自动获取当前版本", tags: ["浏览器"] }
  };
  const onlinePreview = await db.createV2SyncPreview({ sourcePath: "/软件", assets: [onlineInstaller] });
  assert.equal(onlinePreview.added, 1);
  assert.equal(onlinePreview.review, 1);
  await db.applyV2SyncPreview(onlinePreview.jobId, "test");
  const onlineCatalog = await db.readV2Catalog();
  assert.equal(onlineCatalog.items.length, 1);
  assert.equal(onlineCatalog.items[0].slug, "google-chrome");
  assert.equal(onlineCatalog.items[0].version, "unknown");
  assert.equal((await db.getV2Reviews()).items.some((item) => item.filename === "ChromeSetup.exe"), true);
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  architectureOf, compareVersions, extractVersion, identifyAsset, metadataFingerprint,
  normalizeVersion, packageTypeOf, physicalMoveMatchKey, slugify
} from "../src/v2-model.js";

test("V2 从标准目录识别 Software、Release 与 Asset", () => {
  const result = identifyAsset({
    name: "ChromeEnterprise_x64.msi", path: "/软件/浏览器/Google Chrome/141.0.7390.65/ChromeEnterprise_x64.msi",
    size: 123, modified: "2026-08-13T00:00:00Z"
  }, { rootPath: "/软件" });
  assert.equal(result.category, "浏览器");
  assert.equal(result.softwareName, "Google Chrome");
  assert.equal(result.softwareSlug, "google-chrome");
  assert.equal(result.version, "141.0.7390.65");
  assert.equal(result.architectureAuto, "x64");
  assert.equal(result.packageTypeAuto, "msi");
  assert.equal(result.confidence, "high");
  assert.equal(result.publishable, true);
  assert.equal(result.reviewRequired, false);
});

test("V2 无版本文件不猜测并进入待确认", () => {
  const result = identifyAsset({ name: "WeChatWin.exe", path: "/软件/通讯工具/微信/WeChatWin.exe", size: 99 }, { rootPath: "/软件" });
  assert.equal(result.softwareName, "微信");
  assert.equal(result.version, "unknown");
  assert.equal(result.confidence, "low");
  assert.equal(result.publishable, false);
  assert.equal(result.reviewRequired, true);
});

test("标准 unknown 版本目录可发布但仍需确认版本", () => {
  const descriptions = new Map([["/浏览器/Google Chrome", { metadata: { name: "Google Chrome" }, summary: "在线安装器" }]]);
  const result = identifyAsset({
    name: "ChromeSetup.exe", path: "/软件/浏览器/Google Chrome/unknown/ChromeSetup.exe", size: 99
  }, { rootPath: "/软件", descriptions });
  assert.equal(result.version, "unknown");
  assert.equal(result.confidence, "high");
  assert.equal(result.publishable, true);
  assert.equal(result.reviewRequired, true);
});

test("软件说明可让无版本在线安装器正常发布", () => {
  const descriptions = new Map([["/游戏平台/Steam", { metadata: { name: "Steam" }, summary: "在线安装器" }]]);
  const result = identifyAsset({ name: "SteamSetup.exe", path: "/软件/游戏平台/Steam/SteamSetup.exe", size: 99 }, { rootPath: "/软件", descriptions });
  assert.equal(result.version, "unknown");
  assert.equal(result.identificationSource, "description");
  assert.equal(result.publishable, true);
  assert.equal(result.reviewRequired, true);
});

test("V2 软件说明中的版本优先于文件名推断", () => {
  const descriptions = new Map([["/网络工具/MobaXTerm", { metadata: { version: "26.4" } }]]);
  const result = identifyAsset({ name: "MobaXTerm_Portable.zip", path: "/软件/网络工具/MobaXTerm/MobaXTerm_Portable.zip", size: 99 }, { rootPath: "/软件", descriptions });
  assert.equal(result.version, "26.4");
  assert.equal(result.confidence, "high");
  assert.equal(result.identificationSource, "description");
});

test("V2 识别架构、包类型和常见版本", () => {
  assert.equal(architectureOf("VSCodeUserSetup-arm64-1.103.exe"), "arm64");
  assert.equal(architectureOf("tool_win32.zip"), "x86");
  assert.equal(packageTypeOf("image.iso"), "iso");
  assert.equal(extractVersion("MobaXterm_Portable_v26.4.zip"), "26.4");
  assert.equal(extractVersion("Windows_11_24H2.iso"), "24H2");
});

test("V2 版本按数字段排序而不是字符串排序", () => {
  assert.ok(compareVersions("1.10", "1.9") > 0);
  assert.deepEqual(normalizeVersion("141.0.7390.65"), [141, 0, 7390, 65]);
});

test("V2 slug 和元数据指纹稳定", () => {
  assert.equal(slugify("Google Chrome"), "google-chrome");
  assert.equal(slugify("微信"), "微信");
  const input = { storageId: "main", path: "/a.exe", size: 1, modifiedAt: "x" };
  assert.equal(metadataFingerprint(input), metadataFingerprint(input));
  assert.notEqual(metadataFingerprint(input), metadataFingerprint({ ...input, size: 2 }));
});

test("跨目录移动可按同名和同大小识别同一物理文件", () => {
  assert.equal(
    physicalMoveMatchKey({ filename: "EpicInstaller-15.17.1 .msi", size: 185100000 }),
    physicalMoveMatchKey({ filename: " epicinstaller-15.17.1 .MSI ", size: 185100000 })
  );
  assert.notEqual(
    physicalMoveMatchKey({ filename: "EpicInstaller-15.17.1 .msi", size: 185100000 }),
    physicalMoveMatchKey({ filename: "EpicInstaller-15.17.1 .msi", size: 1 })
  );
});

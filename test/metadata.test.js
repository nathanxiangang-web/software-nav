import assert from "node:assert/strict";
import test from "node:test";
import { buildSoftwareIndex, parseSoftwareDescription } from "../src/metadata.js";

test("解析软件说明的结构化字段和正文", () => {
  const parsed = parseSoftwareDescription(`---\nname: Everything\nversion: 1.5\nmain_file: Everything.zip\ntags: [搜索, 工具]\nfeatured: true\n---\n\n快速的文件搜索工具。\n\n## 使用\n解压运行。`);
  assert.equal(parsed.metadata.name, "Everything");
  assert.equal(parsed.metadata.featured, true);
  assert.deepEqual(parsed.metadata.tags, ["搜索", "工具"]);
  assert.equal(parsed.summary, "快速的文件搜索工具。");
});

test("软件文件夹生成一个条目并关联主文件", async () => {
  const files = [
    { name: "软件说明.md", path: "/软件/网络工具/Everything/软件说明.md", size: 100 },
    { name: "Everything.zip", path: "/软件/网络工具/Everything/Everything.zip", size: 2000, modified: "2026-01-01" },
    { name: "icon.png", path: "/软件/网络工具/Everything/icon.png", size: 20 }
  ];
  const client = { readText: async () => "---\nname: Everything\nmain_file: Everything.zip\nversion: 1.5\n---\n快速搜索工具。" };
  const result = await buildSoftwareIndex({ client, files, rootPath: "/软件" });
  assert.equal(result.records.length, 1);
  assert.equal(result.records[0].name, "Everything");
  assert.equal(result.records[0].metadataStatus, "described");
  assert.equal(result.records[0].assets.length, 1);
  assert.equal(result.records[0].assets[0].name, "Everything.zip");
});

test("当前分类散文件保持一文件一条目的兼容模式", async () => {
  const files = [
    { name: "A.exe", path: "/软件/系统工具/A.exe", size: 100 },
    { name: "B.zip", path: "/软件/系统工具/B.zip", size: 200 }
  ];
  const result = await buildSoftwareIndex({ client: {}, files, rootPath: "/软件" });
  assert.equal(result.records.length, 2);
  assert.ok(result.records.every((record) => record.metadataStatus === "legacy"));
});

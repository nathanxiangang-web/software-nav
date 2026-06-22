import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

type CsvRow = Record<string, string>;
type ImportResult = {
  row: number;
  slug?: string;
  action: "created" | "updated" | "skipped" | "error";
  message?: string;
};

const headerAliases: Record<string, string> = {
  name: "name",
  "软件名称": "name",
  "名称": "name",
  slug: "slug",
  "软件标识": "slug",
  "标识": "slug",
  category: "categorySlug",
  categoryslug: "categorySlug",
  category_slug: "categorySlug",
  "分类": "categorySlug",
  "分类slug": "categorySlug",
  shortdesc: "shortDesc",
  short_desc: "shortDesc",
  description: "shortDesc",
  "简介": "shortDesc",
  "一句话简介": "shortDesc",
  icon: "icon",
  "图标": "icon",
  iconcolor: "iconColor",
  icon_color: "iconColor",
  "图标色": "iconColor",
  system: "system",
  "系统": "system",
  license: "license",
  "授权": "license",
  rating: "rating",
  "评分": "rating",
  notice: "notice",
  "提示": "notice",
  status: "status",
  "状态": "status",
  isrecommended: "isRecommended",
  is_recommended: "isRecommended",
  "推荐": "isRecommended",
  ishot: "isHot",
  is_hot: "isHot",
  "热门": "isHot",
  sortorder: "sortOrder",
  sort_order: "sortOrder",
  "排序": "sortOrder",
  tags: "tags",
  "标签": "tags",
  downloadtarget: "downloadTarget",
  targeturl: "downloadTarget",
  target_url: "downloadTarget",
  "下载链接": "downloadTarget",
  "实际跳转链接": "downloadTarget",
  "链接": "downloadTarget",
  downloadtargetkind: "downloadTargetKind",
  targetkind: "downloadTargetKind",
  target_kind: "downloadTargetKind",
  "目标类型": "downloadTargetKind",
  downloadtype: "downloadType",
  "链接类型": "downloadType",
  type: "downloadType",
  downloadlabel: "downloadLabel",
  label: "downloadLabel",
  "按钮文案": "downloadLabel",
  alistpath: "alistPath",
  alist_path: "alistPath",
  "alist路径": "alistPath",
  "文件路径": "alistPath",
  storagetype: "storageType",
  storage_type: "storageType",
  "存储类型": "storageType",
  issigned: "isSigned",
  is_signed: "isSigned",
  "是否带sign": "isSigned",
  signexpire: "signExpire",
  sign_expire: "signExpire",
  "sign失效秒数": "signExpire",
  laststatus: "lastStatus",
  last_status: "lastStatus",
  failcount: "failCount",
  fail_count: "failCount",
  remark: "remark",
  "备注": "remark"
};

const allowedStatuses = new Set(["draft", "published", "hidden"]);
const allowedTargetKinds = new Set(["url", "command"]);
const allowedLinkTypes = new Set(["alist", "official", "github", "backup", "store", "winget", "other"]);

function normalizeHeader(value: string) {
  return value.trim().replace(/^\uFEFF/, "").replace(/[\s\-]/g, "").toLowerCase();
}

function normalizeSlug(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function text(value: unknown) {
  return String(value ?? "").trim();
}

function hasValue(row: CsvRow, key: string) {
  return Object.prototype.hasOwnProperty.call(row, key) && text(row[key]) !== "";
}

function boolValue(value: string) {
  return ["1", "true", "yes", "on", "是", "推荐", "热门", "带sign"].includes(value.trim().toLowerCase());
}

function numberValue(value: string, fallback: number) {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
}

function tagSlug(value: string) {
  return normalizeSlug(value) || `tag-${Buffer.from(value).toString("hex").slice(0, 12)}`;
}

function parseTags(value: string) {
  return [...new Set(value.split(/[,，\s]+/).map((tag) => tag.trim()).filter(Boolean))];
}

function parseCsvLine(line: string) {
  const cells: string[] = [];
  let current = "";
  let quoted = false;

  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    const next = line[index + 1];

    if (char === '"') {
      if (quoted && next === '"') {
        current += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
      continue;
    }

    if (char === "," && !quoted) {
      cells.push(current);
      current = "";
      continue;
    }

    current += char;
  }

  cells.push(current);
  return cells.map((cell) => cell.trim());
}

function splitCsvRows(csv: string) {
  const normalized = csv.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines: string[] = [];
  let current = "";
  let quoted = false;

  for (let index = 0; index < normalized.length; index += 1) {
    const char = normalized[index];
    const next = normalized[index + 1];

    if (char === '"') {
      if (quoted && next === '"') {
        current += char + next;
        index += 1;
      } else {
        quoted = !quoted;
        current += char;
      }
      continue;
    }

    if (char === "\n" && !quoted) {
      lines.push(current);
      current = "";
      continue;
    }

    current += char;
  }

  if (current.trim()) lines.push(current);
  return lines.filter((line) => line.trim());
}

function parseCsv(csv: string) {
  const lines = splitCsvRows(csv);
  if (lines.length < 2) return [];

  const headers = parseCsvLine(lines[0]).map((header) => headerAliases[normalizeHeader(header)] || header.trim());
  return lines.slice(1).map((line) => {
    const cells = parseCsvLine(line);
    const row: CsvRow = {};
    headers.forEach((header, index) => {
      if (header) row[header] = cells[index] ?? "";
    });
    return row;
  });
}

async function syncTags(softwareId: number, tags: string[]) {
  await prisma.softwareTag.deleteMany({ where: { softwareId } });

  for (const tag of tags) {
    const record = await prisma.tag.upsert({
      where: { slug: tagSlug(tag) },
      update: { name: tag },
      create: { name: tag, slug: tagSlug(tag) }
    });
    await prisma.softwareTag.create({ data: { softwareId, tagId: record.id } });
  }
}

function buildSoftwareUpdate(row: CsvRow, isNew: boolean) {
  const data: Record<string, unknown> = {};

  if (hasValue(row, "name")) data.name = text(row.name);
  if (hasValue(row, "slug")) data.slug = normalizeSlug(row.slug);
  if (hasValue(row, "icon")) data.icon = text(row.icon);
  if (hasValue(row, "iconColor")) data.iconColor = text(row.iconColor);
  if (hasValue(row, "shortDesc")) data.shortDesc = text(row.shortDesc);
  if (hasValue(row, "system")) data.system = text(row.system);
  if (hasValue(row, "license")) data.license = text(row.license);
  if (hasValue(row, "rating")) data.rating = Math.max(1, Math.min(5, numberValue(row.rating, 4)));
  if (Object.prototype.hasOwnProperty.call(row, "notice")) data.notice = text(row.notice) || null;
  if (hasValue(row, "isRecommended")) data.isRecommended = boolValue(row.isRecommended);
  if (hasValue(row, "isHot")) data.isHot = boolValue(row.isHot);
  if (hasValue(row, "sortOrder")) data.sortOrder = numberValue(row.sortOrder, 0);
  if (hasValue(row, "status")) {
    const status = text(row.status);
    if (!allowedStatuses.has(status)) throw new Error("发布状态无效");
    data.status = status;
  }

  if (isNew) {
    data.name ||= text(row.name);
    data.slug ||= normalizeSlug(row.slug);
    data.icon ||= text(row.icon) || text(row.name).slice(0, 2).toUpperCase();
    data.iconColor ||= text(row.iconColor) || "#12a85d";
    data.shortDesc ||= text(row.shortDesc);
    data.system ||= text(row.system) || "Windows 10 / 11";
    data.license ||= text(row.license) || "免费";
    data.rating ||= 4;
    data.isRecommended ??= false;
    data.isHot ??= false;
    data.sortOrder ||= 0;
    data.status ||= "published";
  }

  return data;
}

function buildDownloadLink(row: CsvRow) {
  if (!hasValue(row, "downloadTarget")) return null;

  const targetKind = text(row.downloadTargetKind || "url");
  const type = text(row.downloadType || "alist");
  const targetUrl = text(row.downloadTarget);

  if (!allowedTargetKinds.has(targetKind)) throw new Error("下载目标类型无效");
  if (!allowedLinkTypes.has(type)) throw new Error("下载链接类型无效");
  if (targetKind === "url") {
    const url = new URL(targetUrl);
    if (!["http:", "https:"].includes(url.protocol)) throw new Error("下载地址只支持 http/https");
  }

  return {
    label: text(row.downloadLabel) || (targetKind === "command" ? "复制命令" : "立即下载"),
    type,
    targetKind,
    targetUrl,
    alistPath: text(row.alistPath) || null,
    storageType: text(row.storageType) || null,
    isSigned: hasValue(row, "isSigned") ? boolValue(row.isSigned) : false,
    signExpire: hasValue(row, "signExpire") ? numberValue(row.signExpire, 0) : 0,
    isPrimary: true,
    isActive: true,
    sortOrder: 0,
    lastStatus: text(row.lastStatus) || null,
    failCount: hasValue(row, "failCount") ? numberValue(row.failCount, 0) : 0,
    remark: text(row.remark) || null
  };
}

async function importRow(row: CsvRow, rowNumber: number): Promise<ImportResult> {
  const slug = normalizeSlug(row.slug || "");
  if (!slug) return { row: rowNumber, action: "error", message: "slug 不能为空" };

  const existing = await prisma.software.findUnique({ where: { slug } });
  const isNew = !existing;

  if (isNew && !hasValue(row, "name")) return { row: rowNumber, slug, action: "error", message: "新增软件必须填写 name" };
  if (isNew && !hasValue(row, "categorySlug")) return { row: rowNumber, slug, action: "error", message: "新增软件必须填写 categorySlug" };
  if (isNew && !hasValue(row, "shortDesc")) return { row: rowNumber, slug, action: "error", message: "新增软件必须填写 shortDesc" };

  const softwareData = buildSoftwareUpdate({ ...row, slug }, isNew);
  const categorySlug = text(row.categorySlug);
  const linkData = buildDownloadLink(row);

  await prisma.$transaction(async (tx) => {
    let softwareId = existing?.id;

    if (categorySlug) {
      const category = await tx.category.findUnique({ where: { slug: categorySlug } });
      if (!category) throw new Error(`分类不存在：${categorySlug}`);
      softwareData.categoryId = category.id;
    }

    if (isNew) {
      const created = await tx.software.create({ data: softwareData as any });
      softwareId = created.id;
    } else {
      await tx.software.update({ where: { id: existing.id }, data: softwareData as any });
    }

    if (!softwareId) throw new Error("软件写入失败");

    if (Object.prototype.hasOwnProperty.call(row, "tags")) {
      await tx.softwareTag.deleteMany({ where: { softwareId } });
      for (const tag of parseTags(row.tags || "")) {
        const record = await tx.tag.upsert({
          where: { slug: tagSlug(tag) },
          update: { name: tag },
          create: { name: tag, slug: tagSlug(tag) }
        });
        await tx.softwareTag.create({ data: { softwareId, tagId: record.id } });
      }
    }

    if (linkData) {
      const existingLink = await tx.downloadLink.findFirst({
        where: { softwareId },
        orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }, { id: "asc" }]
      });

      if (existingLink) {
        await tx.downloadLink.update({ where: { id: existingLink.id }, data: linkData as any });
      } else {
        await tx.downloadLink.create({ data: { ...linkData, softwareId } as any });
      }
    }
  });

  return { row: rowNumber, slug, action: isNew ? "created" : "updated" };
}

export async function POST(request: NextRequest) {
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "database_not_configured" }, { status: 503 });
  }

  let csv = "";
  const contentType = request.headers.get("content-type") || "";

  if (contentType.includes("multipart/form-data")) {
    const form = await request.formData();
    const file = form.get("file") || form.get("csv");
    if (file instanceof File) csv = await file.text();
    if (!csv) csv = text(form.get("csvText"));
  } else {
    csv = await request.text();
  }

  if (!csv.trim()) {
    return NextResponse.json({ error: "CSV 内容不能为空" }, { status: 400 });
  }

  const rows = parseCsv(csv).filter((row) => Object.values(row).some((value) => text(value)));
  if (!rows.length) {
    return NextResponse.json({ error: "CSV 没有可导入的数据行" }, { status: 400 });
  }

  if (rows.length > 500) {
    return NextResponse.json({ error: "单次最多导入 500 行" }, { status: 400 });
  }

  const results: ImportResult[] = [];
  for (let index = 0; index < rows.length; index += 1) {
    try {
      results.push(await importRow(rows[index], index + 2));
    } catch (error) {
      results.push({
        row: index + 2,
        slug: normalizeSlug(rows[index].slug || "") || undefined,
        action: "error",
        message: error instanceof Error ? error.message : "导入失败"
      });
    }
  }

  const created = results.filter((item) => item.action === "created").length;
  const updated = results.filter((item) => item.action === "updated").length;
  const errors = results.filter((item) => item.action === "error");

  return NextResponse.json({
    ok: errors.length === 0,
    total: rows.length,
    created,
    updated,
    failed: errors.length,
    results
  }, { status: errors.length ? 207 : 200 });
}

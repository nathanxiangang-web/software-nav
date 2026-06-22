import "server-only";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const allowedStatuses = ["draft", "published", "hidden"] as const;
const allowedTargetKinds = ["url", "command"] as const;
const allowedLinkTypes = ["alist", "official", "github", "backup", "store", "winget", "other"] as const;

type Payload = Record<string, unknown>;
type SoftwareStatusInput = (typeof allowedStatuses)[number];
type TargetKindInput = (typeof allowedTargetKinds)[number];
type LinkTypeInput = (typeof allowedLinkTypes)[number];

export class AdminSoftwareError extends Error {
  status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "AdminSoftwareError";
    this.status = status;
  }
}

export function databaseEnabled() {
  return Boolean(process.env.DATABASE_URL);
}

function fail(message: string, status = 400): never {
  throw new AdminSoftwareError(message, status);
}

function pick(payload: Payload, ...keys: string[]) {
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(payload, key)) {
      return payload[key];
    }
  }
  return undefined;
}

function text(value: unknown) {
  return String(value ?? "").trim();
}

function bool(value: unknown) {
  if (typeof value === "boolean") return value;
  const next = text(value).toLowerCase();
  return ["1", "true", "yes", "on", "是"].includes(next);
}

function numberValue(value: unknown, fallback: number) {
  const next = Number(value);
  return Number.isFinite(next) ? next : fallback;
}

function normalizeSlug(value: unknown) {
  return text(value)
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

function parseTags(value: unknown) {
  if (Array.isArray(value)) {
    return value.map(text).filter(Boolean);
  }

  return text(value)
    .split(/[,，\s]+/)
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function tagSlug(value: string) {
  return normalizeSlug(value) || `tag-${Buffer.from(value).toString("hex").slice(0, 12)}`;
}

export async function readAdminPayload(request: Request): Promise<Payload> {
  const contentType = request.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    return (await request.json()) as Payload;
  }

  const form = await request.formData();
  return Object.fromEntries(form.entries());
}

function parsePayload(payload: Payload) {
  const name = text(payload.name);
  const slug = normalizeSlug(payload.slug);
  const categorySlug = text(pick(payload, "categorySlug", "category"));
  const shortDesc = text(pick(payload, "shortDesc", "description"));
  const status = text(pick(payload, "status")) || "published";
  const targetKind = text(pick(payload, "downloadTargetKind", "targetKind")) || "url";
  const linkType = text(pick(payload, "downloadType", "type")) || "alist";
  const downloadTarget = text(pick(payload, "downloadTarget", "targetUrl", "target_url"));

  if (!name) fail("软件名称不能为空");
  if (!slug) fail("软件 slug 只能包含英文、数字和中横线");
  if (!categorySlug) fail("分类不能为空");
  if (!shortDesc) fail("一句话简介不能为空");
  if (!allowedStatuses.includes(status as SoftwareStatusInput)) fail("发布状态无效");
  if (!allowedTargetKinds.includes(targetKind as TargetKindInput)) fail("下载目标类型无效");
  if (!allowedLinkTypes.includes(linkType as LinkTypeInput)) fail("下载链接类型无效");

  if (downloadTarget && targetKind === "url") {
    try {
      const url = new URL(downloadTarget);
      if (!["http:", "https:"].includes(url.protocol)) {
        fail("下载地址只支持 http/https");
      }
    } catch (error) {
      if (error instanceof AdminSoftwareError) throw error;
      fail("下载地址格式无效");
    }
  }

  return {
    name,
    slug,
    categorySlug,
    shortDesc,
    status: status as SoftwareStatusInput,
    targetKind: targetKind as TargetKindInput,
    linkType: linkType as LinkTypeInput,
    downloadTarget,
    tags: [...new Set(parseTags(payload.tags))],
    software: {
      name,
      slug,
      icon: text(payload.icon) || name.slice(0, 2).toUpperCase(),
      iconColor: text(payload.iconColor) || "#12a85d",
      shortDesc,
      system: text(payload.system) || "Windows 10 / 11",
      license: text(payload.license) || "免费",
      rating: Math.max(1, Math.min(5, numberValue(payload.rating, 4))),
      notice: text(payload.notice) || null,
      isRecommended: bool(payload.isRecommended),
      isHot: bool(payload.isHot),
      sortOrder: numberValue(payload.sortOrder, 0),
      status: status as SoftwareStatusInput
    },
    downloadLink: downloadTarget
      ? {
          label: text(pick(payload, "downloadLabel", "label")) || (targetKind === "command" ? "复制命令" : "立即下载"),
          type: linkType as LinkTypeInput,
          targetKind: targetKind as TargetKindInput,
          targetUrl: downloadTarget,
          alistPath: text(pick(payload, "alistPath", "alist_path")) || null,
          storageType: text(pick(payload, "storageType", "storage_type")) || null,
          isSigned: bool(pick(payload, "isSigned", "is_signed")),
          signExpire: numberValue(pick(payload, "signExpire", "sign_expire"), 0),
          isPrimary: true,
          isActive: true,
          sortOrder: 0,
          lastStatus: text(pick(payload, "lastStatus", "last_status")) || null,
          failCount: numberValue(pick(payload, "failCount", "fail_count"), 0),
          remark: text(payload.remark) || null
        }
      : null
  };
}

async function validateCategoryAndSlug(tx: Prisma.TransactionClient, categorySlug: string, slug: string, currentId?: number) {
  const category = await tx.category.findUnique({ where: { slug: categorySlug } });
  if (!category) fail("分类不存在");

  const exists = await tx.software.findFirst({
    where: currentId ? { slug, NOT: { id: currentId } } : { slug }
  });
  if (exists) fail("软件 slug 已存在", 409);

  return category;
}

async function syncTags(tx: Prisma.TransactionClient, softwareId: number, tags: string[]) {
  await tx.softwareTag.deleteMany({ where: { softwareId } });

  for (const tag of tags) {
    const record = await tx.tag.upsert({
      where: { slug: tagSlug(tag) },
      update: { name: tag },
      create: { name: tag, slug: tagSlug(tag) }
    });
    await tx.softwareTag.create({ data: { softwareId, tagId: record.id } });
  }
}

const adminInclude = {
  category: true,
  tags: { include: { tag: true } },
  downloadLinks: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }, { id: "asc" }] }
} satisfies Prisma.SoftwareInclude;

export async function createSoftwareFromPayload(payload: Payload) {
  const input = parsePayload(payload);

  return prisma.$transaction(async (tx) => {
    const category = await validateCategoryAndSlug(tx, input.categorySlug, input.slug);
    const software = await tx.software.create({
      data: {
        ...input.software,
        categoryId: category.id
      }
    });

    await syncTags(tx, software.id, input.tags);

    if (input.downloadLink) {
      await tx.downloadLink.create({
        data: {
          ...input.downloadLink,
          softwareId: software.id
        }
      });
    }

    return tx.software.findUniqueOrThrow({ where: { id: software.id }, include: adminInclude });
  });
}

export async function updateSoftwareFromPayload(id: number, payload: Payload) {
  if (!Number.isInteger(id) || id <= 0) fail("软件 ID 无效");
  const input = parsePayload(payload);

  return prisma.$transaction(async (tx) => {
    const current = await tx.software.findUnique({ where: { id } });
    if (!current) fail("软件不存在", 404);

    const category = await validateCategoryAndSlug(tx, input.categorySlug, input.slug, id);
    await tx.software.update({
      where: { id },
      data: {
        ...input.software,
        categoryId: category.id
      }
    });

    await syncTags(tx, id, input.tags);

    if (input.downloadLink) {
      const existingLink = await tx.downloadLink.findFirst({
        where: { softwareId: id },
        orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }, { id: "asc" }]
      });

      if (existingLink) {
        await tx.downloadLink.update({ where: { id: existingLink.id }, data: input.downloadLink });
      } else {
        await tx.downloadLink.create({ data: { ...input.downloadLink, softwareId: id } });
      }
    }

    return tx.software.findUniqueOrThrow({ where: { id }, include: adminInclude });
  });
}
export async function deleteSoftwareById(id: number) {
  if (!Number.isInteger(id) || id <= 0) fail("软件 ID 无效");

  return prisma.$transaction(async (tx) => {
    const current = await tx.software.findUnique({
      where: { id },
      select: { id: true, name: true }
    });

    if (!current) fail("软件不存在", 404);

    await tx.software.delete({ where: { id } });
    return current;
  });
}

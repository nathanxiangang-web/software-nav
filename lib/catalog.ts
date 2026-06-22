import "server-only";
import { unstable_noStore as noStore } from "next/cache";
import { categories as baseCategories, getMockDownloadTargets, software as baseSoftware } from "@/lib/mock-data";
import { prisma } from "@/lib/prisma";
import type { AdminDownloadLink, Category, DownloadTarget, PublicSoftware } from "@/lib/types";

function databaseEnabled() {
  return Boolean(process.env.DATABASE_URL);
}

function isPublished(item: PublicSoftware) {
  return item.status === "published";
}

function dateText(value: unknown) {
  return value instanceof Date ? value.toISOString() : value ? String(value) : undefined;
}

function toCategory(item: any): Category {
  return {
    id: item.id,
    name: item.name,
    slug: item.slug,
    icon: item.icon || "Sparkles",
    description: item.description || "",
    sortOrder: item.sortOrder ?? 0
  };
}

function toAdminDownloadLink(link: any): AdminDownloadLink {
  return {
    id: link.id,
    label: link.label,
    type: String(link.type).toLowerCase(),
    targetKind: String(link.targetKind).toLowerCase() as AdminDownloadLink["targetKind"],
    targetUrl: link.targetUrl,
    alistPath: link.alistPath || undefined,
    storageType: link.storageType || undefined,
    isSigned: link.isSigned,
    signExpire: link.signExpire,
    isPrimary: link.isPrimary,
    isActive: link.isActive,
    lastCheckedAt: dateText(link.lastCheckedAt),
    lastStatus: link.lastStatus || undefined,
    failCount: link.failCount || 0,
    remark: link.remark || undefined
  };
}

function toPublicSoftware(item: any, includeAdminFields = false): PublicSoftware {
  const downloadLinks = item.downloadLinks || [];
  const primaryDownloadLink = downloadLinks.find((link: any) => link.isPrimary) || downloadLinks[0];

  return {
    id: item.id,
    name: item.name,
    slug: item.slug,
    icon: item.icon || item.name.slice(0, 2).toUpperCase(),
    iconColor: item.iconColor || "#12a85d",
    category: toCategory(item.category),
    system: item.system,
    license: item.license,
    rating: item.rating,
    shortDesc: item.shortDesc,
    notice: item.notice || undefined,
    isRecommended: item.isRecommended,
    isHot: item.isHot,
    sortOrder: item.sortOrder,
    status: item.status,
    tags: (item.tags || []).map((relation: any) => relation.tag?.name).filter(Boolean),
    updatedAt: item.updatedAt instanceof Date ? item.updatedAt.toISOString().slice(0, 10) : String(item.updatedAt || ""),
    downloadCount: downloadLinks.reduce((sum: number, link: any) => sum + (link.downloadCount || 0), 0),
    isDatabaseBacked: includeAdminFields ? true : undefined,
    primaryDownloadLink: includeAdminFields && primaryDownloadLink ? toAdminDownloadLink(primaryDownloadLink) : undefined
  };
}

function mergeCategories(dbCategories: Category[]) {
  const map = new Map<string, Category>();
  for (const category of baseCategories) map.set(category.slug, category);
  for (const category of dbCategories) map.set(category.slug, category);
  return [...map.values()].sort((a, b) => a.sortOrder - b.sortOrder);
}

function mergeSoftware(dbSoftware: PublicSoftware[]) {
  const map = new Map<string, PublicSoftware>();
  for (const item of baseSoftware) map.set(item.slug, item);
  for (const item of dbSoftware) map.set(item.slug, item);
  return [...map.values()].sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);
}
function uniqueSoftwareBySlug(items: PublicSoftware[]) {
  const map = new Map<string, PublicSoftware>();
  for (const item of items) map.set(item.slug, item);
  return [...map.values()];
}

async function getDbCategories() {
  if (!databaseEnabled()) return [];

  try {
    const items = await prisma.category.findMany({
      where: { isVisible: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }]
    });
    return items.map(toCategory);
  } catch (error) {
    console.warn("Falling back to built-in categories:", error);
    return [];
  }
}

async function getDbSoftware(publishedOnly: boolean, includeAdminFields = false) {
  if (!databaseEnabled()) return [];

  try {
    const items = await prisma.software.findMany({
      where: publishedOnly ? { status: "published" } : undefined,
      include: {
        category: true,
        tags: { include: { tag: true } },
        downloadLinks: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }, { id: "asc" }] }
      },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }]
    });
    return items.map((item) => toPublicSoftware(item, includeAdminFields));
  } catch (error) {
    console.warn("Falling back to built-in software:", error);
    return [];
  }
}

async function getDownloadTargets(): Promise<DownloadTarget[]> {
  if (!databaseEnabled()) {
    return getMockDownloadTargets();
  }

  try {
    const links = await prisma.downloadLink.findMany({
      where: { isActive: true, software: { status: "published" } },
      include: { software: true },
      orderBy: [{ sortOrder: "asc" }, { id: "asc" }]
    });

    const dbTargets = links.map((link) => ({
      id: link.id,
      softwareId: link.softwareId,
      softwareSlug: link.software.slug,
      label: link.label,
      target: link.targetUrl,
      targetKind: link.targetKind.toLowerCase() as DownloadTarget["targetKind"],
      isActive: link.isActive
    }));

    return dbTargets;
  } catch (error) {
    console.warn("Falling back to built-in download targets:", error);
    return getMockDownloadTargets();
  }
}

function withPublicLinks(item: PublicSoftware, allSoftware: PublicSoftware[], targets: DownloadTarget[]): PublicSoftware {
  const links = targets
    .filter((link) => link.softwareId === item.id && link.softwareSlug === item.slug && link.isActive)
    .map((link) => ({
      id: link.id,
      label: link.label,
      type: link.targetKind === "command" ? "winget" : "official",
      targetKind: link.targetKind,
      href: link.targetKind === "url" ? `/download/link/${link.id}` : undefined,
      command: link.targetKind === "command" ? link.target : undefined,
      isPrimary: link.label === "立即下载"
    }));

  return {
    ...item,
    downloadLinks: links,
    alternatives: allSoftware
      .filter((candidate) => candidate.id !== item.id && candidate.category.slug === item.category.slug)
      .slice(0, 3)
      .map(({ name, slug, icon, iconColor }) => ({ name, slug, icon, iconColor }))
  };
}

export async function getCategories(): Promise<Category[]> {
  noStore();
  const dbCategories = await getDbCategories();
  return databaseEnabled() && dbCategories.length ? dbCategories : mergeCategories(dbCategories);
}

export async function getAdminSoftware(): Promise<PublicSoftware[]> {
  noStore();
  const dbSoftware = await getDbSoftware(false, true);
  return databaseEnabled() && dbSoftware.length ? dbSoftware : mergeSoftware(dbSoftware);
}

export async function getPublishedSoftware(): Promise<PublicSoftware[]> {
  noStore();
  const dbSoftware = await getDbSoftware(true);
  return databaseEnabled() && dbSoftware.length ? dbSoftware.filter(isPublished) : mergeSoftware(dbSoftware).filter(isPublished);
}

export async function getHomeData() {
  noStore();
  const [categories, all] = await Promise.all([getCategories(), getPublishedSoftware()]);
  const recommended = uniqueSoftwareBySlug(all.filter((item) => item.isRecommended || item.category.slug === "must-have"))
    .sort((a, b) => Number(b.isRecommended) - Number(a.isRecommended) || a.sortOrder - b.sortOrder || a.id - b.id)
    .slice(0, 12);

  return {
    categories,
    recommended,
    hot: [...all].sort((a, b) => Number(b.isHot) - Number(a.isHot) || b.downloadCount - a.downloadCount).slice(0, 10),
    byCategory: categories.map((category) => ({
      category,
      items: all.filter((item) => item.category.slug === category.slug).slice(0, 8)
    }))
  };
}

export async function getSoftwareBySlug(slug: string) {
  const [all, targets] = await Promise.all([getPublishedSoftware(), getDownloadTargets()]);
  const item = all.find((candidate) => candidate.slug === slug && isPublished(candidate));
  return item ? withPublicLinks(item, all, targets) : null;
}

export async function getSoftwareByCategory(slug: string) {
  const [categories, all] = await Promise.all([getCategories(), getPublishedSoftware()]);
  const category = categories.find((candidate) => candidate.slug === slug);
  if (!category) {
    return null;
  }

  return {
    category,
    items: all.filter((item) => item.category.slug === slug)
  };
}

export async function searchSoftware(query: string) {
  const keyword = query.trim().toLowerCase();
  if (!keyword) {
    return [];
  }

  const all = await getPublishedSoftware();
  return all.filter((item) => {
    const haystack = [
      item.name,
      item.slug,
      item.shortDesc,
      item.category.name,
      item.category.slug,
      item.license,
      item.system,
      ...item.tags
    ]
      .join(" ")
      .toLowerCase();

    return isPublished(item) && haystack.includes(keyword);
  });
}



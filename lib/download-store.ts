import "server-only";
import { getMockDownloadTargets, software } from "@/lib/mock-data";
import { prisma } from "@/lib/prisma";
import type { DownloadTarget } from "@/lib/types";

function databaseEnabled() {
  return Boolean(process.env.DATABASE_URL);
}

function mockBySlug(slug: string) {
  const item = software.find((candidate) => candidate.slug === slug && candidate.status === "published");
  if (!item) {
    return null;
  }

  return getMockDownloadTargets().find((link) => link.softwareId === item.id && link.label === "立即下载") ?? null;
}

function mockById(id: number) {
  return getMockDownloadTargets().find((link) => link.id === id) ?? null;
}

export async function findDefaultDownloadTarget(slug: string): Promise<DownloadTarget | null> {
  if (databaseEnabled()) {
    try {
      const item = await prisma.software.findFirst({
        where: { slug, status: "published" },
        include: {
          downloadLinks: {
            where: { isPrimary: true },
            orderBy: { sortOrder: "asc" },
            take: 1
          }
        }
      });

      const link = item?.downloadLinks[0];
      if (item && link) {
        return {
          id: link.id,
          softwareId: item.id,
          softwareSlug: item.slug,
          label: link.label,
          target: link.targetUrl,
          targetKind: link.targetKind.toLowerCase() as DownloadTarget["targetKind"],
          isActive: link.isActive
        };
      }
    } catch (error) {
      console.warn("Falling back to mock download target:", error);
    }
  }

  return mockBySlug(slug);
}

export async function findDownloadTargetById(id: number): Promise<DownloadTarget | null> {
  if (databaseEnabled()) {
    try {
      const link = await prisma.downloadLink.findUnique({
        where: { id },
        include: { software: true }
      });

      if (link) {
        return {
          id: link.id,
          softwareId: link.softwareId,
          softwareSlug: link.software.slug,
          label: link.label,
          target: link.targetUrl,
          targetKind: link.targetKind.toLowerCase() as DownloadTarget["targetKind"],
          isActive: link.isActive && link.software.status === "published"
        };
      }
    } catch (error) {
      console.warn("Falling back to mock download target:", error);
    }
  }

  return mockById(id);
}

export async function recordDownloadAttempt(input: {
  softwareId?: number;
  downloadLinkId?: number;
  ip: string;
  userAgent: string;
  referer: string;
  status: "allowed" | "blocked";
  reason: string;
  countDownload?: boolean;
}) {
  if (!databaseEnabled()) {
    console.info("download_log", input);
    return;
  }

  try {
    await prisma.downloadLog.create({
      data: {
        softwareId: input.softwareId,
        downloadLinkId: input.downloadLinkId,
        ip: input.ip,
        userAgent: input.userAgent,
        referer: input.referer,
        status: input.status,
        reason: input.reason
      }
    });

    if (input.status === "allowed" && input.downloadLinkId && input.countDownload !== false) {
      await prisma.downloadLink.update({
        where: { id: input.downloadLinkId },
        data: { downloadCount: { increment: 1 } }
      });
    }
  } catch (error) {
    console.warn("Failed to write download log:", error);
  }
}

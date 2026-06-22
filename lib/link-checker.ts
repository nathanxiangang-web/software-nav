import "server-only";
import { prisma } from "@/lib/prisma";

type CheckInput = {
  targetUrl: string;
  downloadLinkId?: number;
  softwareId?: number;
  maxBytes?: number;
  timeoutMs?: number;
};

type CheckResult = {
  status: "ok" | "failed";
  targetUrl: string;
  httpStatus?: number;
  latencyMs?: number;
  bytesRead: number;
  speedBytesPerSec?: number;
  errorMessage?: string;
};

function validateUrl(value: string) {
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("only_http_https_supported");
  }
  return url.toString();
}

async function readLimitedBody(response: Response, maxBytes: number) {
  if (!response.body) return 0;

  const reader = response.body.getReader();
  let bytesRead = 0;

  try {
    while (bytesRead < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      bytesRead += value.byteLength;
      if (bytesRead >= maxBytes) break;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }

  return bytesRead;
}

export async function runLinkCheck(input: CheckInput): Promise<CheckResult> {
  const targetUrl = validateUrl(input.targetUrl);
  const timeoutMs = input.timeoutMs ?? 15000;
  const maxBytes = input.maxBytes ?? 1024 * 1024;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const startedAt = Date.now();

  try {
    const response = await fetch(targetUrl, {
      method: "GET",
      headers: {
        Range: `bytes=0-${Math.max(0, maxBytes - 1)}`,
        "User-Agent": "software-nav-link-check/1.0"
      },
      redirect: "follow",
      signal: controller.signal,
      cache: "no-store"
    });

    const firstByteMs = Date.now() - startedAt;
    const bytesRead = await readLimitedBody(response, maxBytes);
    const latencyMs = Date.now() - startedAt;
    const measuredMs = Math.max(1, latencyMs - firstByteMs || latencyMs);
    const speedBytesPerSec = bytesRead > 0 ? Math.round((bytesRead * 1000) / measuredMs) : undefined;
    const ok = response.ok || response.status === 206;

    return {
      status: ok ? "ok" : "failed",
      targetUrl,
      httpStatus: response.status,
      latencyMs,
      bytesRead,
      speedBytesPerSec,
      errorMessage: ok ? undefined : `http_${response.status}`
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown_error";
    return {
      status: "failed",
      targetUrl,
      latencyMs: Date.now() - startedAt,
      bytesRead: 0,
      errorMessage: message.slice(0, 500)
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function checkAndStoreLink(input: CheckInput) {
  const result = await runLinkCheck(input);
  const checkedAt = new Date();

  const record = await prisma.$transaction(async (tx) => {
    const created = await tx.downloadLinkCheck.create({
      data: {
        downloadLinkId: input.downloadLinkId,
        softwareId: input.softwareId,
        targetUrl: result.targetUrl,
        status: result.status,
        httpStatus: result.httpStatus,
        latencyMs: result.latencyMs,
        bytesRead: BigInt(result.bytesRead),
        speedBytesPerSec: result.speedBytesPerSec == null ? null : BigInt(result.speedBytesPerSec),
        checkedAt,
        errorMessage: result.errorMessage
      }
    });

    if (input.downloadLinkId) {
      await tx.downloadLink.update({
        where: { id: input.downloadLinkId },
        data: {
          lastCheckedAt: checkedAt,
          lastStatus: result.status,
          failCount: result.status === "ok" ? 0 : { increment: 1 }
        }
      });
    }

    return created;
  });

  return {
    ...result,
    id: record.id,
    checkedAt: checkedAt.toISOString()
  };
}

export function formatSpeed(bytesPerSecond?: number) {
  if (!bytesPerSecond || bytesPerSecond <= 0) return "-";
  const units = ["B/s", "KB/s", "MB/s", "GB/s"];
  let value = bytesPerSecond;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}

import "server-only";
import { prisma } from "@/lib/prisma";

type AllowedReason = "ok" | "duplicate_grace";

type LimitResult =
  | { allowed: true; reason: AllowedReason; countDownload: boolean }
  | { allowed: false; reason: "same_software_cooldown" | "ip_minute_limit" | "ip_hour_limit" | "bad_user_agent" };

type MemoryScope = {
  lastAllowedAt?: number;
  minuteStartedAt: number;
  minuteCount: number;
  hourStartedAt: number;
  hourCount: number;
};

const memoryScopes = new Map<string, MemoryScope>();

const BAD_USER_AGENT_PATTERNS = [/curl/i, /wget/i, /python-requests/i, /scrapy/i];
const duplicateGraceMs = 2_000;
const sameSoftwareCooldownMs = 30_000;
const minuteWindowMs = 60_000;
const hourWindowMs = 3_600_000;
const minuteLimit = 10;
const hourLimit = 100;

function databaseEnabled() {
  return Boolean(process.env.DATABASE_URL);
}

function ipScopeKey(ip: string) {
  return `ip:${ip}`.slice(0, 180);
}

function softwareScopeKey(ip: string, softwareId: number) {
  return `ip:${ip}:software:${softwareId}`.slice(0, 180);
}

function nextWindowCount(startedAt: Date | number | undefined, count: number | undefined, nowMs: number, windowMs: number) {
  const startedMs = startedAt instanceof Date ? startedAt.getTime() : Number(startedAt || 0);
  if (!startedMs || nowMs - startedMs >= windowMs) {
    return { startedAt: new Date(nowMs), count: 0 };
  }

  return { startedAt: new Date(startedMs), count: count || 0 };
}

function checkMemoryLimit(ip: string, softwareId: number): LimitResult {
  const nowMs = Date.now();
  const ipKey = ipScopeKey(ip);
  const softwareKey = softwareScopeKey(ip, softwareId);
  const softwareScope = memoryScopes.get(softwareKey);

  if (softwareScope?.lastAllowedAt) {
    const elapsed = nowMs - softwareScope.lastAllowedAt;
    if (elapsed < duplicateGraceMs) return { allowed: true, reason: "duplicate_grace", countDownload: false };
    if (elapsed < sameSoftwareCooldownMs) return { allowed: false, reason: "same_software_cooldown" };
  }

  const currentIpScope = memoryScopes.get(ipKey);
  const minute = nextWindowCount(currentIpScope?.minuteStartedAt, currentIpScope?.minuteCount, nowMs, minuteWindowMs);
  const hour = nextWindowCount(currentIpScope?.hourStartedAt, currentIpScope?.hourCount, nowMs, hourWindowMs);

  if (minute.count >= minuteLimit) return { allowed: false, reason: "ip_minute_limit" };
  if (hour.count >= hourLimit) return { allowed: false, reason: "ip_hour_limit" };

  memoryScopes.set(ipKey, {
    minuteStartedAt: minute.startedAt.getTime(),
    minuteCount: minute.count + 1,
    hourStartedAt: hour.startedAt.getTime(),
    hourCount: hour.count + 1
  });
  memoryScopes.set(softwareKey, {
    minuteStartedAt: nowMs,
    minuteCount: 0,
    hourStartedAt: nowMs,
    hourCount: 0,
    lastAllowedAt: nowMs
  });

  return { allowed: true, reason: "ok", countDownload: true };
}

async function markScope(scopeKey: string, scopeType: string, ip: string, softwareId: number | null, reason: string, now: Date) {
  await prisma.downloadRateLimit.upsert({
    where: { scopeKey },
    create: {
      scopeKey,
      scopeType,
      ip,
      softwareId,
      minuteStartedAt: now,
      minuteCount: 0,
      hourStartedAt: now,
      hourCount: 0,
      lastSeenAt: now,
      lastReason: reason
    },
    update: {
      lastSeenAt: now,
      lastReason: reason
    }
  });
}

async function checkDatabaseLimit(ip: string, softwareId: number): Promise<LimitResult> {
  const now = new Date();
  const nowMs = now.getTime();
  const ipKey = ipScopeKey(ip);
  const softwareKey = softwareScopeKey(ip, softwareId);

  const [ipScope, softwareScope] = await Promise.all([
    prisma.downloadRateLimit.findUnique({ where: { scopeKey: ipKey } }),
    prisma.downloadRateLimit.findUnique({ where: { scopeKey: softwareKey } })
  ]);

  if (softwareScope?.lastAllowedAt) {
    const elapsed = nowMs - softwareScope.lastAllowedAt.getTime();
    if (elapsed < duplicateGraceMs) {
      await markScope(softwareKey, "software", ip, softwareId, "duplicate_grace", now);
      return { allowed: true, reason: "duplicate_grace", countDownload: false };
    }

    if (elapsed < sameSoftwareCooldownMs) {
      await markScope(softwareKey, "software", ip, softwareId, "same_software_cooldown", now);
      return { allowed: false, reason: "same_software_cooldown" };
    }
  }

  const minute = nextWindowCount(ipScope?.minuteStartedAt, ipScope?.minuteCount, nowMs, minuteWindowMs);
  const hour = nextWindowCount(ipScope?.hourStartedAt, ipScope?.hourCount, nowMs, hourWindowMs);

  if (minute.count >= minuteLimit) {
    await markScope(ipKey, "ip", ip, null, "ip_minute_limit", now);
    return { allowed: false, reason: "ip_minute_limit" };
  }

  if (hour.count >= hourLimit) {
    await markScope(ipKey, "ip", ip, null, "ip_hour_limit", now);
    return { allowed: false, reason: "ip_hour_limit" };
  }

  await prisma.$transaction([
    prisma.downloadRateLimit.upsert({
      where: { scopeKey: ipKey },
      create: {
        scopeKey: ipKey,
        scopeType: "ip",
        ip,
        minuteStartedAt: minute.startedAt,
        minuteCount: minute.count + 1,
        hourStartedAt: hour.startedAt,
        hourCount: hour.count + 1,
        lastSeenAt: now,
        lastReason: "ok"
      },
      update: {
        minuteStartedAt: minute.startedAt,
        minuteCount: minute.count + 1,
        hourStartedAt: hour.startedAt,
        hourCount: hour.count + 1,
        lastSeenAt: now,
        lastReason: "ok"
      }
    }),
    prisma.downloadRateLimit.upsert({
      where: { scopeKey: softwareKey },
      create: {
        scopeKey: softwareKey,
        scopeType: "software",
        ip,
        softwareId,
        lastAllowedAt: now,
        lastSeenAt: now,
        lastReason: "ok"
      },
      update: {
        ip,
        softwareId,
        lastAllowedAt: now,
        lastSeenAt: now,
        lastReason: "ok"
      }
    })
  ]);

  return { allowed: true, reason: "ok", countDownload: true };
}

export async function checkDownloadLimit(ip: string, softwareId: number, userAgent: string): Promise<LimitResult> {
  if (BAD_USER_AGENT_PATTERNS.some((pattern) => pattern.test(userAgent))) {
    return { allowed: false, reason: "bad_user_agent" };
  }

  if (databaseEnabled()) {
    try {
      return await checkDatabaseLimit(ip, softwareId);
    } catch (error) {
      console.warn("Falling back to in-memory download limit:", error);
    }
  }

  return checkMemoryLimit(ip, softwareId);
}

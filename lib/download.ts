import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { findDefaultDownloadTarget, findDownloadTargetById, recordDownloadAttempt } from "@/lib/download-store";
import { checkDownloadLimit } from "@/lib/rate-limit";

function getClientIp(request: NextRequest) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (
    request.headers.get("cf-connecting-ip") ??
    request.headers.get("x-real-ip") ??
    forwarded ??
    "unknown"
  );
}

function getRequestMeta(request: NextRequest) {
  return {
    ip: getClientIp(request),
    userAgent: request.headers.get("user-agent") ?? "",
    referer: request.headers.get("referer") ?? ""
  };
}

function errorResponse(status: number, message: string) {
  return NextResponse.json({ error: message }, { status });
}

async function redirectTarget(request: NextRequest, target: Awaited<ReturnType<typeof findDefaultDownloadTarget>>) {
  const meta = getRequestMeta(request);

  if (!target) {
    await recordDownloadAttempt({ ...meta, status: "blocked", reason: "link_not_found" });
    return errorResponse(404, "下载链接不存在");
  }

  if (!target.isActive) {
    await recordDownloadAttempt({
      ...meta,
      softwareId: target.softwareId,
      downloadLinkId: target.id,
      status: "blocked",
      reason: "link_disabled"
    });
    return errorResponse(404, "下载链接未启用");
  }

  if (target.targetKind !== "url") {
    await recordDownloadAttempt({
      ...meta,
      softwareId: target.softwareId,
      downloadLinkId: target.id,
      status: "blocked",
      reason: "target_not_url"
    });
    return errorResponse(400, "该链接是命令类型，不能直接下载");
  }

  const limit = await checkDownloadLimit(meta.ip, target.softwareId, meta.userAgent);
  if (!limit.allowed) {
    await recordDownloadAttempt({
      ...meta,
      softwareId: target.softwareId,
      downloadLinkId: target.id,
      status: "blocked",
      reason: limit.reason
    });
    return errorResponse(limit.reason === "bad_user_agent" ? 403 : 429, "请求过于频繁或被拦截");
  }

  let url: URL;
  try {
    url = new URL(target.target);
  } catch {
    await recordDownloadAttempt({
      ...meta,
      softwareId: target.softwareId,
      downloadLinkId: target.id,
      status: "blocked",
      reason: "invalid_target_url"
    });
    return errorResponse(500, "下载地址格式无效");
  }

  await recordDownloadAttempt({
    ...meta,
    softwareId: target.softwareId,
    downloadLinkId: target.id,
    status: "allowed",
    reason: limit.reason,
    countDownload: limit.countDownload
  });

  return NextResponse.redirect(url, 302);
}

export async function handleDefaultDownload(request: NextRequest, slug: string) {
  const target = await findDefaultDownloadTarget(slug);
  return redirectTarget(request, target);
}

export async function handleLinkDownload(request: NextRequest, id: number) {
  if (!Number.isInteger(id) || id < 1) {
    return errorResponse(404, "下载链接不存在");
  }

  const target = await findDownloadTargetById(id);
  return redirectTarget(request, target);
}


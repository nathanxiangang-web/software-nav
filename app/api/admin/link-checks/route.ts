import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { checkAndStoreLink, formatSpeed } from "@/lib/link-checker";

function text(value: unknown) {
  return String(value ?? "").trim();
}

function numberValue(value: unknown) {
  const next = Number(value);
  return Number.isFinite(next) ? next : undefined;
}

export async function POST(request: NextRequest) {
  let payload: Record<string, unknown>;
  try {
    payload = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "请求体格式无效" }, { status: 400 });
  }

  const downloadLinkId = numberValue(payload.downloadLinkId);
  let targetUrl = text(payload.targetUrl || payload.target_url);
  let softwareId = numberValue(payload.softwareId);

  if (downloadLinkId) {
    const link = await prisma.downloadLink.findUnique({ where: { id: downloadLinkId }, include: { software: true } });
    if (!link) return NextResponse.json({ error: "下载链接不存在" }, { status: 404 });
    targetUrl = link.targetUrl;
    softwareId = link.softwareId;
  }

  if (!targetUrl) {
    return NextResponse.json({ error: "测速链接不能为空" }, { status: 400 });
  }

  try {
    const result = await checkAndStoreLink({ targetUrl, downloadLinkId, softwareId });
    return NextResponse.json({ ok: result.status === "ok", result: { ...result, speedText: formatSpeed(result.speedBytesPerSec) } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "server_error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

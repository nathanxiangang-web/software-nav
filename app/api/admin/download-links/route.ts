import { NextResponse } from "next/server";
import { getMockDownloadTargets } from "@/lib/mock-data";
import { maskTarget } from "@/lib/utils";

export async function GET() {
  return NextResponse.json(
    getMockDownloadTargets().map((link) => ({
      ...link,
      target: maskTarget(link.target)
    }))
  );
}

export async function POST() {
  return NextResponse.json({ error: "not_implemented", next: "接入 Prisma 后启用新增下载链接。" }, { status: 501 });
}


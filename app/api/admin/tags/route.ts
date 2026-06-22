import { NextResponse } from "next/server";
import { getPublishedSoftware } from "@/lib/catalog";

export async function GET() {
  const software = await getPublishedSoftware();
  return NextResponse.json([...new Set(software.flatMap((item) => item.tags))].sort());
}

export async function POST() {
  return NextResponse.json({ error: "not_implemented", next: "接入 Prisma 后启用新增标签。" }, { status: 501 });
}


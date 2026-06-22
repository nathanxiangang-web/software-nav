import { NextResponse } from "next/server";
import { getCategories } from "@/lib/catalog";

export async function GET() {
  return NextResponse.json(await getCategories());
}

export async function POST() {
  return NextResponse.json({ error: "not_implemented", next: "接入 Prisma 后启用新增分类。" }, { status: 501 });
}

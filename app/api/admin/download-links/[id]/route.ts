import { NextResponse } from "next/server";

export async function PUT() {
  return NextResponse.json({ error: "not_implemented", next: "接入 Prisma 后启用编辑下载链接。" }, { status: 501 });
}

export async function DELETE() {
  return NextResponse.json({ error: "not_implemented", next: "删除操作需要二次确认，接入 Prisma 后启用。" }, { status: 501 });
}


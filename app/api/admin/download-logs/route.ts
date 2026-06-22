import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    items: [],
    next: "配置 MySQL 后从 download_logs 表读取日志。"
  });
}


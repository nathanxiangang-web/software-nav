import { NextResponse } from "next/server";

const settings = {
  download_same_software_cooldown_seconds: "30",
  download_ip_limit_per_minute: "10",
  download_ip_limit_per_hour: "100",
  block_bad_user_agents: "true",
  require_referer: "false"
};

export async function GET() {
  return NextResponse.json(settings);
}

export async function PUT() {
  return NextResponse.json({ error: "not_implemented", next: "接入 Prisma 后启用系统配置更新。" }, { status: 501 });
}


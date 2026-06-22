import type { NextRequest } from "next/server";
import { handleLinkDownload } from "@/lib/download";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { id } = await context.params;
  return handleLinkDownload(request, Number(id));
}


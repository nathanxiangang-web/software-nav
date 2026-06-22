import type { NextRequest } from "next/server";
import { handleDefaultDownload } from "@/lib/download";

type RouteContext = {
  params: Promise<{ slug: string }>;
};

export async function GET(request: NextRequest, context: RouteContext) {
  const { slug } = await context.params;
  return handleDefaultDownload(request, slug);
}


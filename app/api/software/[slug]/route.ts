import { NextResponse } from "next/server";
import { getSoftwareBySlug } from "@/lib/catalog";

type RouteContext = {
  params: Promise<{ slug: string }>;
};

export async function GET(_request: Request, context: RouteContext) {
  const { slug } = await context.params;
  const item = await getSoftwareBySlug(slug);

  if (!item) {
    return NextResponse.json({ error: "not_found" }, { status: 404 });
  }

  return NextResponse.json(item);
}


import { NextRequest, NextResponse } from "next/server";
import { searchSoftware } from "@/lib/catalog";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q") ?? "";
  return NextResponse.json(await searchSoftware(query));
}


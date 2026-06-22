import { NextResponse } from "next/server";
import { getPublishedSoftware } from "@/lib/catalog";

export async function GET() {
  return NextResponse.json(await getPublishedSoftware());
}


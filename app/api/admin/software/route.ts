import { NextRequest, NextResponse } from "next/server";
import { getAdminSoftware } from "@/lib/catalog";
import { AdminSoftwareError, createSoftwareFromPayload, databaseEnabled, readAdminPayload } from "@/lib/admin-software";

function errorResponse(error: unknown) {
  if (error instanceof AdminSoftwareError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("admin software error", error);
  return NextResponse.json({ error: "server_error" }, { status: 500 });
}

export async function GET() {
  return NextResponse.json(await getAdminSoftware());
}

export async function POST(request: NextRequest) {
  if (!databaseEnabled()) {
    return NextResponse.json({ error: "database_not_configured" }, { status: 503 });
  }

  try {
    const payload = await readAdminPayload(request);
    const software = await createSoftwareFromPayload(payload);
    return NextResponse.json({ ok: true, software }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

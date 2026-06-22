import { NextRequest, NextResponse } from "next/server";
import { AdminSoftwareError, databaseEnabled, deleteSoftwareById, readAdminPayload, updateSoftwareFromPayload } from "@/lib/admin-software";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function errorResponse(error: unknown) {
  if (error instanceof AdminSoftwareError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }

  console.error("admin software item error", error);
  return NextResponse.json({ error: "server_error" }, { status: 500 });
}

export async function PUT(request: NextRequest, { params }: RouteContext) {
  if (!databaseEnabled()) {
    return NextResponse.json({ error: "database_not_configured" }, { status: 503 });
  }

  try {
    const { id } = await params;
    const payload = await readAdminPayload(request);
    const software = await updateSoftwareFromPayload(Number(id), payload);
    return NextResponse.json({ ok: true, software });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: NextRequest, { params }: RouteContext) {
  if (!databaseEnabled()) {
    return NextResponse.json({ error: "database_not_configured" }, { status: 503 });
  }

  try {
    const { id } = await params;
    const software = await deleteSoftwareById(Number(id));
    return NextResponse.json({ ok: true, software });
  } catch (error) {
    return errorResponse(error);
  }
}


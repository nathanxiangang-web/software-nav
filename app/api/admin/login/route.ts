import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { adminCookieName, signAdminSession } from "@/lib/auth";
import { buildRequestUrl } from "@/lib/request-url";

export async function POST(request: NextRequest) {
  const formData = await request.formData();
  const username = String(formData.get("username") ?? "");
  const password = String(formData.get("password") ?? "");
  const expectedUsername = process.env.ADMIN_USERNAME || "admin";
  const hash = process.env.ADMIN_PASSWORD_HASH;

  let ok = username === expectedUsername && process.env.NODE_ENV !== "production" && password === "admin123456";

  if (hash && username === expectedUsername) {
    ok = await bcrypt.compare(password, hash);
  }

  if (!ok) {
    const url = buildRequestUrl(request, "/admin/login");
    url.searchParams.set("error", "1");
    return NextResponse.redirect(url, 303);
  }

  const token = await signAdminSession(username);
  const response = NextResponse.redirect(buildRequestUrl(request, "/admin"), 303);
  response.cookies.set(adminCookieName(), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 8
  });

  return response;
}
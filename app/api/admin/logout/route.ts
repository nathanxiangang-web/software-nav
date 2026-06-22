import { NextResponse } from "next/server";
import { adminCookieName } from "@/lib/auth";
import { buildRequestUrl } from "@/lib/request-url";

export async function POST(request: Request) {
  const response = NextResponse.redirect(buildRequestUrl(request, "/admin/login"), 303);
  response.cookies.set(adminCookieName(), "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0
  });
  return response;
}
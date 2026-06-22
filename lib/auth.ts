import { jwtVerify, SignJWT } from "jose";

const cookieName = "admin_session";

function getSecret() {
  const secret = process.env.ADMIN_SESSION_SECRET || "dev-only-change-this-secret";
  return new TextEncoder().encode(secret);
}

export function adminCookieName() {
  return cookieName;
}

export async function signAdminSession(username: string) {
  return new SignJWT({ username, role: "admin" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("8h")
    .sign(getSecret());
}

export async function verifyAdminSession(token?: string) {
  if (!token) {
    return null;
  }

  try {
    const { payload } = await jwtVerify(token, getSecret());
    return payload;
  } catch {
    return null;
  }
}


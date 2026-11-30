import { cookies } from "next/headers";
import crypto from "crypto";

const ADMIN_COOKIE = "zudio_admin_session";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";
const ADMIN_SECRET = process.env.ADMIN_SECRET || "zudio-super-admin-secret-2026";

export function signAdminToken(): string {
  const expiresAt = Date.now() + 1000 * 60 * 60 * 24 * 7; // 7 days
  const payload = `admin:${expiresAt}`;
  const signature = crypto.createHmac("sha256", ADMIN_SECRET).update(payload).digest("hex");
  return Buffer.from(JSON.stringify({ payload, signature })).toString("base64url");
}

export function verifyAdminToken(tokenString?: string): boolean {
  if (!tokenString) return false;
  try {
    const raw = Buffer.from(tokenString, "base64url").toString("utf-8");
    const { payload, signature } = JSON.parse(raw);
    const expected = crypto.createHmac("sha256", ADMIN_SECRET).update(payload).digest("hex");
    if (signature !== expected) return false;

    const [, expiresAtStr] = payload.split(":");
    if (Date.now() > parseInt(expiresAtStr, 10)) return false;

    return true;
  } catch {
    return false;
  }
}

export async function checkIsAdminAuthenticated(): Promise<boolean> {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_COOKIE)?.value;
  return verifyAdminToken(token);
}

export function validateAdminPassword(password: string): boolean {
  return password === ADMIN_PASSWORD;
}

export async function setAdminSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  const token = signAdminToken();
  cookieStore.set(ADMIN_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearAdminSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_COOKIE);
}

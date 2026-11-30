import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  let visitorId = request.cookies.get("zudio_vid")?.value;
  let sessionId = request.cookies.get("zudio_sid")?.value;

  const now = Date.now();
  const visitorExpires = new Date(now + 180 * 24 * 60 * 60 * 1000);
  const sessionExpires = new Date(now + 30 * 60 * 1000);

  const requestHeaders = new Headers(request.headers);

  if (!visitorId) {
    visitorId = `v_${crypto.randomUUID().replace(/-/g, "")}`;
  }
  if (!sessionId) {
    sessionId = `s_${crypto.randomUUID().replace(/-/g, "")}`;
  }

  // Extract client IP (Vercel, Cloudflare, standard proxy)
  const forwardedFor = request.headers.get("x-forwarded-for");
  const rawIp = forwardedFor ? forwardedFor.split(",")[0].trim() : (request.headers.get("x-real-ip") || request.headers.get("cf-connecting-ip") || "");

  // Extract geo location from Vercel or Cloudflare edge headers
  const city = request.headers.get("x-vercel-ip-city") || request.headers.get("cf-ipcity") || "";
  const country = request.headers.get("x-vercel-ip-country") || request.headers.get("cf-ipcountry") || "";
  const region = [city, country].filter(Boolean).join(", ");

  requestHeaders.set("x-visitor-id", visitorId);
  requestHeaders.set("x-session-id", sessionId);
  if (rawIp) requestHeaders.set("x-client-ip", rawIp);
  if (region) requestHeaders.set("x-client-region", region);

  const response = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  // Set first-party persistent visitor cookie (180 days)
  response.cookies.set("zudio_vid", visitorId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    expires: visitorExpires,
    path: "/",
  });

  // Set rolling session cookie (30 minutes)
  response.cookies.set("zudio_sid", sessionId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    expires: sessionExpires,
    path: "/",
  });

  return response;
}

export const config = {
  matcher: ["/listen", "/listen/:path*", "/"],
};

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

  requestHeaders.set("x-visitor-id", visitorId);
  requestHeaders.set("x-session-id", sessionId);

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

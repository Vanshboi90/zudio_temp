import crypto from "crypto";
import { cookies } from "next/headers";
import { prisma } from "./prisma";

const COOKIE_VISITOR = "zudio_vid";
const COOKIE_SESSION = "zudio_sid";
const VISITOR_EXPIRY_DAYS = 180;
const SESSION_INACTIVITY_MINUTES = 30;
const SECRET = process.env.SESSION_SECRET || "zudio-private-analytics-secret-2026";

export function generateToken(length = 32): string {
  return crypto.randomBytes(length).toString("hex");
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function signStreamToken(audioId: string, visitorId: string, sessionId: string): string {
  const expiresAt = Date.now() + 1000 * 60 * 60 * 4; // 4 hours valid
  const payload = `${audioId}:${visitorId}:${sessionId}:${expiresAt}`;
  const signature = crypto.createHmac("sha256", SECRET).update(payload).digest("hex");
  return Buffer.from(JSON.stringify({ payload, signature })).toString("base64url");
}

export function verifyStreamToken(tokenString: string, audioId: string): { valid: boolean; visitorId?: string; sessionId?: string } {
  try {
    const raw = Buffer.from(tokenString, "base64url").toString("utf-8");
    const { payload, signature } = JSON.parse(raw);
    const expectedSignature = crypto.createHmac("sha256", SECRET).update(payload).digest("hex");
    if (signature !== expectedSignature) return { valid: false };

    const [tokenAudioId, visitorId, sessionId, expiresAtStr] = payload.split(":");
    if (tokenAudioId !== audioId) return { valid: false };
    if (Date.now() > parseInt(expiresAtStr, 10)) return { valid: false };

    return { valid: true, visitorId, sessionId };
  } catch {
    return { valid: false };
  }
}

export interface SessionContext {
  visitorId: string;
  sessionId: string;
  invitationId?: string;
  isNewVisitor: boolean;
  isNewSession: boolean;
}

export async function getOrCreateVisitorSession(inviteToken?: string, userAgent?: string): Promise<SessionContext> {
  const cookieStore = await cookies();
  let visitorId = cookieStore.get(COOKIE_VISITOR)?.value;
  let sessionId = cookieStore.get(COOKIE_SESSION)?.value;

  const now = new Date();
  const visitorExpiresAt = new Date(now.getTime() + VISITOR_EXPIRY_DAYS * 24 * 60 * 60 * 1000);
  let isNewVisitor = false;
  let isNewSession = false;
  let invitationId: string | undefined;

  // Check invitation token if provided
  if (inviteToken) {
    const hashed = hashToken(inviteToken);
    const invitation = await prisma.invitation.findFirst({
      where: {
        tokenHash: hashed,
        revokedAt: null,
      },
    });
    if (invitation) {
      invitationId = invitation.id;
    }
  }

  // Find or create Visitor
  if (visitorId) {
    const existing = await prisma.visitor.findUnique({ where: { id: visitorId } });
    if (!existing) {
      visitorId = undefined;
    } else {
      await prisma.visitor.update({
        where: { id: visitorId },
        data: {
          lastSeenAt: now,
          cookieExpiresAt: visitorExpiresAt,
          ...(invitationId ? { invitationId } : {}),
        },
      });
    }
  }

  if (!visitorId) {
    isNewVisitor = true;
    visitorId = `v_${generateToken(16)}`;
    await prisma.visitor.create({
      data: {
        id: visitorId,
        createdAt: now,
        lastSeenAt: now,
        cookieExpiresAt: visitorExpiresAt,
        invitationId,
      },
    });
  }

  // Find or create Session
  if (sessionId) {
    const existingSession = await prisma.session.findUnique({ where: { id: sessionId } });
    const cutoff = new Date(now.getTime() - SESSION_INACTIVITY_MINUTES * 60 * 1000);
    if (!existingSession || existingSession.visitorId !== visitorId || existingSession.lastActivityAt < cutoff) {
      sessionId = undefined;
    } else {
      await prisma.session.update({
        where: { id: sessionId },
        data: {
          lastActivityAt: now,
          ...(invitationId ? { invitationId } : {}),
        },
      });
    }
  }

  if (!sessionId) {
    isNewSession = true;
    sessionId = `s_${generateToken(16)}`;
    
    // Parse user-agent info
    const ua = userAgent || "";
    let browser = "Unknown Browser";
    if (ua.includes("Firefox/")) browser = "Firefox";
    else if (ua.includes("Edg/")) browser = "Edge";
    else if (ua.includes("Chrome/")) browser = "Chrome";
    else if (ua.includes("Safari/")) browser = "Safari";

    let os = "Unknown OS";
    if (ua.includes("Windows")) os = "Windows";
    else if (ua.includes("Macintosh")) os = "macOS";
    else if (ua.includes("Linux")) os = "Linux";
    else if (ua.includes("Android")) os = "Android";
    else if (ua.includes("iPhone") || ua.includes("iPad")) os = "iOS";

    let deviceType = "Desktop";
    if (/Mobi|Android|iPhone|iPad/i.test(ua)) deviceType = "Mobile";

    await prisma.session.create({
      data: {
        id: sessionId,
        visitorId,
        invitationId,
        startedAt: now,
        lastActivityAt: now,
        browser,
        os,
        deviceType,
      },
    });
  }

  // Set cookies
  cookieStore.set(COOKIE_VISITOR, visitorId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    expires: visitorExpiresAt,
    path: "/",
  });

  const sessionExpiresAt = new Date(now.getTime() + SESSION_INACTIVITY_MINUTES * 60 * 1000);
  cookieStore.set(COOKIE_SESSION, sessionId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    expires: sessionExpiresAt,
    path: "/",
  });

  return {
    visitorId,
    sessionId,
    invitationId,
    isNewVisitor,
    isNewSession,
  };
}

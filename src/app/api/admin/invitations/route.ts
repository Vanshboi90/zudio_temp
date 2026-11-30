import { NextRequest, NextResponse } from "next/server";
import { checkIsAdminAuthenticated } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { generateToken, hashToken } from "@/lib/session";

export async function POST(req: NextRequest) {
  const isAuthed = await checkIsAdminAuthenticated();
  if (!isAuthed) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { recipientLabel } = await req.json();
    if (!recipientLabel || typeof recipientLabel !== "string") {
      return NextResponse.json({ error: "Recipient label is required" }, { status: 400 });
    }

    const token = generateToken(16);
    const hashed = hashToken(token);

    const invitation = await prisma.invitation.create({
      data: {
        recipientLabel: recipientLabel.trim(),
        tokenHash: hashed,
      },
    });

    const origin = req.nextUrl.origin;
    const inviteUrl = `${origin}/listen?invite=${token}`;

    return NextResponse.json({
      success: true,
      invitation: {
        id: invitation.id,
        recipientLabel: invitation.recipientLabel,
        createdAt: invitation.createdAt,
        inviteUrl,
      },
    });
  } catch (err) {
    console.error("Error creating invitation:", err);
    return NextResponse.json({ error: "Failed to create invitation" }, { status: 500 });
  }
}

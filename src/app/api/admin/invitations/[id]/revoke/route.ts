import { NextRequest, NextResponse } from "next/server";
import { checkIsAdminAuthenticated } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const isAuthed = await checkIsAdminAuthenticated();
  if (!isAuthed) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  try {
    const updated = await prisma.invitation.update({
      where: { id },
      data: { revokedAt: new Date() },
    });

    return NextResponse.json({ success: true, revokedAt: updated.revokedAt });
  } catch {
    return NextResponse.json({ error: "Invitation not found or update failed" }, { status: 500 });
  }
}

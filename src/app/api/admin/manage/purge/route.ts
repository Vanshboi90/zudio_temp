import { NextRequest, NextResponse } from "next/server";
import { checkIsAdminAuthenticated } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";

export async function POST(req: NextRequest) {
  const isAuthed = await checkIsAdminAuthenticated();
  if (!isAuthed) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { target, visitorId } = await req.json();

    if (target === "visitor" && visitorId) {
      await prisma.visitor.delete({
        where: { id: visitorId },
      });
      return NextResponse.json({ success: true, message: `Visitor ${visitorId} deleted.` });
    }

    if (target === "all_telemetry") {
      await prisma.playbackInterval.deleteMany();
      await prisma.playbackEvent.deleteMany();
      await prisma.session.deleteMany();
      await prisma.visitor.deleteMany();
      return NextResponse.json({ success: true, message: "All telemetry data purged." });
    }

    return NextResponse.json({ error: "Invalid purge target" }, { status: 400 });
  } catch (err) {
    console.error("Purge error:", err);
    return NextResponse.json({ error: "Purge operation failed" }, { status: 500 });
  }
}

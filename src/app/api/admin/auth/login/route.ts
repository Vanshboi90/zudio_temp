import { NextRequest, NextResponse } from "next/server";
import { validateAdminPassword, setAdminSessionCookie } from "@/lib/admin-auth";

export async function POST(req: NextRequest) {
  try {
    const { password } = await req.json();
    if (!password || !validateAdminPassword(password)) {
      return NextResponse.json({ error: "Invalid admin password" }, { status: 401 });
    }

    await setAdminSessionCookie();
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "Server error during authentication" }, { status: 500 });
  }
}

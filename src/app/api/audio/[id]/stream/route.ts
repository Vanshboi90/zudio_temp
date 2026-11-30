import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { prisma } from "@/lib/prisma";
import { verifyStreamToken } from "@/lib/session";
import { cookies } from "next/headers";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const token = req.nextUrl.searchParams.get("token");

  // Authentication check: either valid signed token or valid visitor cookie
  let isAuthorized = false;
  if (token) {
    const tokenResult = verifyStreamToken(token, id);
    if (tokenResult.valid) {
      isAuthorized = true;
    }
  }

  if (!isAuthorized) {
    const cookieStore = await cookies();
    const visitorCookie = cookieStore.get("zudio_vid")?.value;
    if (visitorCookie) {
      isAuthorized = true;
    }
  }

  if (!isAuthorized) {
    return new NextResponse("Unauthorized audio stream access", { status: 401 });
  }

  // Find audio file record
  const audio = await prisma.audioFile.findUnique({
    where: { id },
  });

  if (!audio) {
    return new NextResponse("Audio recording not found", { status: 404 });
  }

  const filePath = path.join(process.cwd(), "storage", "audio", audio.storageKey);
  if (!fs.existsSync(filePath)) {
    return new NextResponse("Audio asset missing on storage", { status: 404 });
  }

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const rangeHeader = req.headers.get("range");

  // Determine mime type
  const ext = path.extname(audio.storageKey).toLowerCase();
  const mimeType = ext === ".mp3" ? "audio/mpeg" : ext === ".ogg" ? "audio/ogg" : "audio/wav";

  if (rangeHeader) {
    // Parse Range header (e.g. "bytes=0-1024")
    const parts = rangeHeader.replace(/bytes=/, "").split("-");
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

    if (start >= fileSize || end >= fileSize) {
      return new NextResponse(null, {
        status: 416,
        headers: {
          "Content-Range": `bytes */${fileSize}`,
        },
      });
    }

    const chunksize = end - start + 1;
    const stream = fs.createReadStream(filePath, { start, end });

    // Node readable to web stream conversion
    const webStream = new ReadableStream({
      start(controller) {
        stream.on("data", (chunk) => controller.enqueue(chunk));
        stream.on("end", () => controller.close());
        stream.on("error", (err) => controller.error(err));
      },
      cancel() {
        stream.destroy();
      },
    });

    return new NextResponse(webStream, {
      status: 206,
      headers: {
        "Content-Range": `bytes ${start}-${end}/${fileSize}`,
        "Accept-Ranges": "bytes",
        "Content-Length": chunksize.toString(),
        "Content-Type": mimeType,
        "Cache-Control": "private, max-age=3600",
      },
    });
  }

  // Full file stream
  const stream = fs.createReadStream(filePath);
  const webStream = new ReadableStream({
    start(controller) {
      stream.on("data", (chunk) => controller.enqueue(chunk));
      stream.on("end", () => controller.close());
      stream.on("error", (err) => controller.error(err));
    },
    cancel() {
      stream.destroy();
    },
  });

  return new NextResponse(webStream, {
    status: 200,
    headers: {
      "Accept-Ranges": "bytes",
      "Content-Length": fileSize.toString(),
      "Content-Type": mimeType,
      "Cache-Control": "private, max-age=3600",
    },
  });
}

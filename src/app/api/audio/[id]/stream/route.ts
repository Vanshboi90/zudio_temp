import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { prisma } from "@/lib/prisma";
import { verifyStreamToken } from "@/lib/session";
import { cookies } from "next/headers";
import { isR2Configured, fetchAudioFromR2 } from "@/lib/r2";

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

  const rangeHeader = req.headers.get("range");

  // 1. Try Cloudflare R2 if configured
  if (isR2Configured()) {
    try {
      const r2Result = await fetchAudioFromR2(audio.storageKey, rangeHeader);
      if (r2Result) {
        const headers: Record<string, string> = {
          "Accept-Ranges": "bytes",
          "Content-Type": r2Result.contentType,
          "Cache-Control": "private, max-age=3600",
        };
        if (r2Result.contentLength !== undefined) {
          headers["Content-Length"] = r2Result.contentLength.toString();
        }
        if (r2Result.contentRange) {
          headers["Content-Range"] = r2Result.contentRange;
        }

        return new NextResponse(r2Result.body, {
          status: r2Result.statusCode,
          headers,
        });
      }
    } catch (err) {
      console.error("Failed fetching from Cloudflare R2, attempting local fallback:", err);
    }
  }

  // 2. Fallback to local storage (for development / local files)
  const filePath = path.join(process.cwd(), "storage", "audio", audio.storageKey);
  if (!fs.existsSync(filePath)) {
    return new NextResponse("Audio asset missing on storage", { status: 404 });
  }

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;

  const ext = path.extname(audio.storageKey).toLowerCase();
  const mimeType = ext === ".mp3" ? "audio/mpeg" : ext === ".ogg" ? "audio/ogg" : "audio/wav";

  if (rangeHeader) {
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

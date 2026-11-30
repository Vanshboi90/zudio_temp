import { S3Client, GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { Readable } from "stream";

const accountId = process.env.R2_ACCOUNT_ID;
const accessKeyId = process.env.R2_ACCESS_KEY_ID;
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
const bucketName = process.env.R2_BUCKET_NAME;

export function isR2Configured(): boolean {
  return Boolean(accountId && accessKeyId && secretAccessKey && bucketName);
}

function getR2Client(): S3Client {
  return new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: accessKeyId!,
      secretAccessKey: secretAccessKey!,
    },
  });
}

export async function fetchAudioFromR2(
  storageKey: string,
  rangeHeader?: string | null
): Promise<{
  body: ReadableStream;
  contentLength?: number;
  contentRange?: string;
  contentType: string;
  statusCode: number;
} | null> {
  if (!isR2Configured()) return null;

  try {
    const s3 = getR2Client();

    // Determine content type by extension
    const ext = storageKey.toLowerCase().split(".").pop();
    const defaultContentType =
      ext === "mp3" ? "audio/mpeg" : ext === "ogg" ? "audio/ogg" : "audio/wav";

    const command = new GetObjectCommand({
      Bucket: bucketName,
      Key: storageKey,
      Range: rangeHeader || undefined,
    });

    const response = await s3.send(command);

    if (!response.Body) return null;

    // Convert node readable stream to web standard ReadableStream
    let webStream: ReadableStream;
    if (response.Body instanceof Readable) {
      const nodeStream = response.Body as Readable;
      webStream = new ReadableStream({
        start(controller) {
          nodeStream.on("data", (chunk) => controller.enqueue(chunk));
          nodeStream.on("end", () => controller.close());
          nodeStream.on("error", (err) => controller.error(err));
        },
        cancel() {
          nodeStream.destroy();
        },
      });
    } else {
      webStream = response.Body.transformToWebStream();
    }

    const statusCode = response.ContentRange ? 206 : 200;

    return {
      body: webStream,
      contentLength: response.ContentLength,
      contentRange: response.ContentRange,
      contentType: response.ContentType || defaultContentType,
      statusCode,
    };
  } catch (err: unknown) {
    const error = err as { name?: string };
    if (error?.name === "NoSuchKey" || error?.name === "NotFound") {
      return null;
    }
    console.error("Cloudflare R2 fetch error:", err);
    throw err;
  }
}

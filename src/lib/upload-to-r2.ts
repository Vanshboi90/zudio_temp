import "dotenv/config";
import fs from "fs";
import path from "path";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

const accountId = process.env.R2_ACCOUNT_ID;
const accessKeyId = process.env.R2_ACCESS_KEY_ID;
const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
const bucketName = process.env.R2_BUCKET_NAME;

async function uploadAudioFilesToR2() {
  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
    console.error("Missing Cloudflare R2 credentials in environment variables.");
    console.error("Required: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET_NAME");
    process.exit(1);
  }

  const s3 = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });

  const storageDir = path.join(process.cwd(), "storage", "audio");
  if (!fs.existsSync(storageDir)) {
    console.error(`Storage directory not found at: ${storageDir}`);
    process.exit(1);
  }

  const files = fs.readdirSync(storageDir);
  console.log(`Found ${files.length} audio file(s) in ${storageDir}. Starting upload to R2 bucket "${bucketName}"...`);

  for (const fileName of files) {
    const filePath = path.join(storageDir, fileName);
    const fileBuffer = fs.readFileSync(filePath);
    const ext = path.extname(fileName).toLowerCase();
    const contentType = ext === ".mp3" ? "audio/mpeg" : ext === ".ogg" ? "audio/ogg" : "audio/wav";

    console.log(`Uploading ${fileName} (${(fileBuffer.length / 1024 / 1024).toFixed(2)} MB)...`);

    await s3.send(
      new PutObjectCommand({
        Bucket: bucketName,
        Key: fileName,
        Body: fileBuffer,
        ContentType: contentType,
      })
    );

    console.log(`✓ Successfully uploaded ${fileName} to R2.`);
  }

  console.log("All audio recordings have been uploaded to Cloudflare R2!");
}

if (require.main === module) {
  uploadAudioFilesToR2().catch((err) => {
    console.error("Error during R2 upload:", err);
    process.exit(1);
  });
}

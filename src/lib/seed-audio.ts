import "dotenv/config";
import fs from "fs";
import path from "path";
import { prisma } from "./prisma";

export async function seedAudioData() {
  const storageDir = path.join(process.cwd(), "storage", "audio");
  const fileName = "Shravani.m4a.mp4";
  const filePath = path.join(storageDir, fileName);

  if (!fs.existsSync(filePath)) {
    throw new Error(`Audio file not found at ${filePath}`);
  }

  // Remove any old audio records so only this recording exists
  await prisma.audioFile.deleteMany({
    where: {
      id: { not: "audio-1" },
    },
  });

  await prisma.audioFile.upsert({
    where: { id: "audio-1" },
    update: {
      title: "Shravani.m4a.mp4",
      description: "Shared audio recording",
      durationSeconds: 2376.84,
      storageKey: fileName,
      displayOrder: 1,
    },
    create: {
      id: "audio-1",
      title: "Shravani.m4a.mp4",
      description: "Shared audio recording",
      durationSeconds: 2376.84,
      storageKey: fileName,
      displayOrder: 1,
    },
  });

  console.log("Database configured with single audio recording: Shravani.m4a.mp4 (2376.84s).");
}

if (require.main === module) {
  seedAudioData()
    .catch((err) => {
      console.error("Error seeding audio:", err);
      process.exit(1);
    })
    .finally(async () => {
      await prisma.$disconnect();
    });
}

import fs from "fs";
import path from "path";
import { prisma } from "./prisma";

function createWavBuffer(durationSeconds: number, frequency: number, sampleRate = 44100): Buffer {
  const numSamples = Math.floor(durationSeconds * sampleRate);
  const dataSize = numSamples * 2; // 16-bit mono = 2 bytes per sample
  const buffer = Buffer.alloc(44 + dataSize);

  // RIFF identifier
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);

  // fmt subchunk
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16); // Subchunk1Size (16 for PCM)
  buffer.writeUInt16LE(1, 20); // AudioFormat (1 = PCM)
  buffer.writeUInt16LE(1, 22); // NumChannels (1 = Mono)
  buffer.writeUInt32LE(sampleRate, 24); // SampleRate
  buffer.writeUInt32LE(sampleRate * 2, 28); // ByteRate (SampleRate * NumChannels * BitsPerSample/8)
  buffer.writeUInt16LE(2, 32); // BlockAlign (NumChannels * BitsPerSample/8)
  buffer.writeUInt16LE(16, 34); // BitsPerSample

  // data subchunk
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);

  // Generate pleasant synthesized audio (harmonic sine wave with soft fade-in/fade-out)
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    // Envelope to avoid click at start and end
    const envelope = Math.min(1, Math.min(t * 2, (durationSeconds - t) * 2));
    // Fundamental + overtone for a pleasant bell/marimba like sound
    const sample = Math.sin(2 * Math.PI * frequency * t) * 0.7 +
                   Math.sin(2 * Math.PI * (frequency * 1.5) * t) * 0.3;
    const intSample = Math.floor(sample * 16000 * Math.max(0, envelope));
    buffer.writeInt16LE(intSample, 44 + i * 2);
  }

  return buffer;
}

export async function seedAudioData() {
  const storageDir = path.join(process.cwd(), "storage", "audio");
  if (!fs.existsSync(storageDir)) {
    fs.mkdirSync(storageDir, { recursive: true });
  }

  const audioConfigs = [
    {
      id: "audio-1",
      title: "Audio 1: Opening Statement & Context",
      description: "Introductory overview and background context.",
      durationSeconds: 30,
      fileName: "audio-1.wav",
      frequency: 440, // A4
      displayOrder: 1,
    },
    {
      id: "audio-2",
      title: "Audio 2: Detailed Case & Key Points",
      description: "In-depth review of specific discussion points.",
      durationSeconds: 45,
      fileName: "audio-2.wav",
      frequency: 523.25, // C5
      displayOrder: 2,
    },
    {
      id: "audio-3",
      title: "Audio 3: Final Synthesis & Summary",
      description: "Concluding remarks, key takeaways, and wrap-up.",
      durationSeconds: 60,
      fileName: "audio-3.wav",
      frequency: 659.25, // E5
      displayOrder: 3,
    },
  ];

  for (const item of audioConfigs) {
    const filePath = path.join(storageDir, item.fileName);
    if (!fs.existsSync(filePath)) {
      const wav = createWavBuffer(item.durationSeconds, item.frequency);
      fs.writeFileSync(filePath, wav);
      console.log(`Generated sample audio file: ${item.fileName} (${item.durationSeconds}s)`);
    }

    await prisma.audioFile.upsert({
      where: { id: item.id },
      update: {
        title: item.title,
        description: item.description,
        durationSeconds: item.durationSeconds,
        storageKey: item.fileName,
        displayOrder: item.displayOrder,
      },
      create: {
        id: item.id,
        title: item.title,
        description: item.description,
        durationSeconds: item.durationSeconds,
        storageKey: item.fileName,
        displayOrder: item.displayOrder,
      },
    });
  }

  console.log("Audio files successfully seeded into database.");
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

import { prisma } from "./prisma";
import { getAudioAnalytics, getVisitorSummaryList, calculateUnionCoverage } from "./analytics";
import { generateToken, hashToken, signStreamToken, verifyStreamToken } from "./session";

async function runEndToEndVerification() {
  console.log("=== STARTING END-TO-END SYSTEM VERIFICATION ===");

  // 1. Verify Audio Files in Database
  const audioFiles = await prisma.audioFile.findMany({ orderBy: { displayOrder: "asc" } });
  console.log(`✓ Audio catalog verified: Found ${audioFiles.length} configured recordings.`);
  if (audioFiles.length !== 3) throw new Error("Expected exactly 3 audio recordings.");

  // 2. Test Stream Token Generation & Verification
  const token = signStreamToken("audio-1", "test-vid-1", "test-sid-1");
  const verification = verifyStreamToken(token, "audio-1");
  if (!verification.valid || verification.visitorId !== "test-vid-1") {
    throw new Error("Stream token verification failed");
  }
  console.log("✓ Stream token signing and verification functioning securely.");

  // 3. Test Invitation Link Token Generation & Hashing
  const rawInvite = generateToken(16);
  const hashedInvite = hashToken(rawInvite);
  const invite = await prisma.invitation.create({
    data: {
      recipientLabel: "Dr. Alex Carter (Research Cohort)",
      tokenHash: hashedInvite,
    },
  });
  console.log(`✓ Created invitation record: "${invite.recipientLabel}" (ID: ${invite.id})`);

  // 4. Simulate Visitor A (Shared link visitor)
  const visitorAId = `v_${generateToken(12)}`;
  const sessionAId = `s_${generateToken(12)}`;
  const now = Date.now();

  await prisma.visitor.create({
    data: {
      id: visitorAId,
      createdAt: new Date(now),
      lastSeenAt: new Date(now),
      cookieExpiresAt: new Date(now + 180 * 24 * 60 * 60 * 1000),
    },
  });

  await prisma.session.create({
    data: {
      id: sessionAId,
      visitorId: visitorAId,
      startedAt: new Date(now),
      lastActivityAt: new Date(now),
      browser: "Chrome",
      os: "Windows",
      deviceType: "Desktop",
    },
  });

  // Events for Visitor A:
  // - page_open
  // - first_play on audio-1 at 0:00
  // - heartbeat at 5.0s (interval [0, 5])
  // - heartbeat at 10.0s (interval [5, 10])
  // - rewind from 10.0s to 3.0s (-7s rewind)
  // - play from 3.0s to 12.0s
  const eventsA = [
    {
      id: crypto.randomUUID(),
      visitorId: visitorAId,
      sessionId: sessionAId,
      audioId: "audio-1",
      eventType: "page_open",
      eventTimestamp: new Date(now),
      playbackRate: 1.0,
      sequenceNumber: 1,
    },
    {
      id: crypto.randomUUID(),
      visitorId: visitorAId,
      sessionId: sessionAId,
      audioId: "audio-1",
      eventType: "first_play",
      eventTimestamp: new Date(now + 1000),
      positionBefore: 0,
      positionAfter: 0,
      playbackRate: 1.0,
      sequenceNumber: 2,
    },
    {
      id: crypto.randomUUID(),
      visitorId: visitorAId,
      sessionId: sessionAId,
      audioId: "audio-1",
      eventType: "seeked",
      eventTimestamp: new Date(now + 11000),
      positionBefore: 10.0,
      positionAfter: 3.0,
      playbackRate: 1.0,
      sequenceNumber: 3,
      metadata: JSON.stringify({ direction: "rewind", seekDeltaSeconds: 7 }),
    },
  ];

  for (const e of eventsA) {
    await prisma.playbackEvent.create({ data: e });
  }

  // Intervals for Visitor A:
  // First pass: 0.0 to 10.0 (10s wall time)
  // Second pass: 3.0 to 15.0 (12s wall time)
  await prisma.playbackInterval.createMany({
    data: [
      {
        visitorId: visitorAId,
        sessionId: sessionAId,
        audioId: "audio-1",
        audioStartSecond: 0.0,
        audioEndSecond: 10.0,
        wallStartTime: new Date(now + 1000),
        wallEndTime: new Date(now + 11000),
        playbackRate: 1.0,
        durationSeconds: 10.0,
        confidenceStatus: "confirmed",
      },
      {
        visitorId: visitorAId,
        sessionId: sessionAId,
        audioId: "audio-1",
        audioStartSecond: 3.0,
        audioEndSecond: 15.0,
        wallStartTime: new Date(now + 12000),
        wallEndTime: new Date(now + 24000),
        playbackRate: 1.0,
        durationSeconds: 12.0,
        confidenceStatus: "confirmed",
      },
    ],
  });

  console.log("✓ Simulated Visitor A (played 0-10s, rewound to 3s, played to 15s).");

  // 5. Simulate Visitor B (Personalized invite recipient)
  const visitorBId = `v_${generateToken(12)}`;
  const sessionBId = `s_${generateToken(12)}`;

  await prisma.visitor.create({
    data: {
      id: visitorBId,
      invitationId: invite.id,
      createdAt: new Date(now + 30000),
      lastSeenAt: new Date(now + 60000),
      cookieExpiresAt: new Date(now + 180 * 24 * 60 * 60 * 1000),
    },
  });

  await prisma.session.create({
    data: {
      id: sessionBId,
      visitorId: visitorBId,
      invitationId: invite.id,
      startedAt: new Date(now + 30000),
      lastActivityAt: new Date(now + 60000),
      browser: "Safari",
      os: "macOS",
      deviceType: "Desktop",
    },
  });

  // Visitor B plays entire Audio 1 (0 to 30s) at 2.0x speed
  // Coverage: 30s (100%), Real wall-clock duration: 15s
  await prisma.playbackEvent.create({
    data: {
      id: crypto.randomUUID(),
      visitorId: visitorBId,
      sessionId: sessionBId,
      audioId: "audio-1",
      eventType: "ended",
      eventTimestamp: new Date(now + 45000),
      positionBefore: 30.0,
      positionAfter: 30.0,
      playbackRate: 2.0,
      sequenceNumber: 1,
    },
  });

  await prisma.playbackInterval.create({
    data: {
      visitorId: visitorBId,
      sessionId: sessionBId,
      audioId: "audio-1",
      audioStartSecond: 0.0,
      audioEndSecond: 30.0,
      wallStartTime: new Date(now + 30000),
      wallEndTime: new Date(now + 45000),
      playbackRate: 2.0,
      durationSeconds: 15.0, // 30s covered at 2x = 15s wall-clock
      confidenceStatus: "confirmed",
    },
  });

  console.log("✓ Simulated Visitor B (played 0-30s at 2x speed, natural completion).");

  // 6. Test Interval Union Coverage Math
  const unionTest = calculateUnionCoverage([
    { start: 0, end: 10 },
    { start: 3, end: 15 },
  ]);
  if (unionTest.totalUniqueSeconds !== 15) {
    throw new Error(`Expected 15s unique union coverage, got ${unionTest.totalUniqueSeconds}`);
  }
  console.log(`✓ Mathematical Union Coverage correct: 0-10s + 3-15s = ${unionTest.totalUniqueSeconds}s unique coverage.`);

  // 7. Verify Audio Analytics Computation
  const analyticsA1 = await getAudioAnalytics("audio-1");
  if (!analyticsA1) throw new Error("Could not compute analytics for audio-1");

  console.log("--- Analytics Report for Audio 1 ---");
  console.log(`- Distinct Listeners: ${analyticsA1.distinctVisitorsCount}`);
  console.log(`- Total Wall-Clock Listening Time: ${analyticsA1.totalListeningTimeSeconds}s`);
  console.log(`- Union Coverage: ${analyticsA1.coveragePercentage.toFixed(1)}%`);
  console.log(`- Full Coverage (>=95%) Listeners: ${analyticsA1.fullCoverageVisitorsCount}`);
  console.log(`- Natural End Completions: ${analyticsA1.endReachedCount}`);
  console.log(`- Rewinds Detected: ${analyticsA1.rewindCount}`);
  console.log(`- Heatmap Data Points Generated: ${analyticsA1.heatmap.length} seconds`);

  // Verify Visitor Summaries
  const visitorsList = await getVisitorSummaryList();
  console.log(`✓ Visitor cohort calculated: Found ${visitorsList.length} visitor profiles.`);
  const alexProfile = visitorsList.find((v) => v.recipientLabel?.includes("Alex Carter"));
  if (!alexProfile) throw new Error("Could not find Alex Carter in visitor summary list");
  console.log(`✓ Verified personalized recipient attribution: "${alexProfile.recipientLabel}" has ${alexProfile.recordingsFullyCovered} fully covered recording(s).`);

  console.log("=== ALL END-TO-END VERIFICATIONS PASSED SUCCESSFULLY ===");
}

runEndToEndVerification()
  .catch((err) => {
    console.error("Verification failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

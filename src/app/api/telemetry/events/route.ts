import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { TelemetryEventPayload } from "@/lib/telemetry-types";

export async function POST(req: NextRequest) {
  try {
    let payload: { events: TelemetryEventPayload[] };

    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("application/json")) {
      payload = await req.json();
    } else {
      // Handles navigator.sendBeacon text / blob payloads
      const text = await req.text();
      payload = JSON.parse(text);
    }

    const { events } = payload;
    if (!events || !Array.isArray(events) || events.length === 0) {
      return NextResponse.json({ success: true, processed: 0 });
    }

    let processedCount = 0;

    for (const ev of events) {
      if (!ev.eventId || !ev.visitorId || !ev.sessionId || !ev.audioId || !ev.eventType) {
        continue;
      }

      // Idempotency: Skip if already ingested
      const existing = await prisma.playbackEvent.findUnique({
        where: { id: ev.eventId },
      });
      if (existing) continue;

      const eventDate = new Date(ev.eventTimestamp || Date.now());

      // Ensure visitor exists
      await prisma.visitor.upsert({
        where: { id: ev.visitorId },
        update: { lastSeenAt: new Date() },
        create: {
          id: ev.visitorId,
          createdAt: eventDate,
          lastSeenAt: new Date(),
          cookieExpiresAt: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
        },
      });

      // Ensure session exists
      await prisma.session.upsert({
        where: { id: ev.sessionId },
        update: { lastActivityAt: new Date() },
        create: {
          id: ev.sessionId,
          visitorId: ev.visitorId,
          startedAt: eventDate,
          lastActivityAt: new Date(),
        },
      });

      // Insert the event
      await prisma.playbackEvent.create({
        data: {
          id: ev.eventId,
          visitorId: ev.visitorId,
          sessionId: ev.sessionId,
          audioId: ev.audioId,
          eventType: ev.eventType,
          eventTimestamp: eventDate,
          receivedAt: new Date(),
          positionBefore: ev.positionBefore,
          positionAfter: ev.positionAfter,
          playbackRate: ev.playbackRate || 1.0,
          sequenceNumber: ev.sequenceNumber || 0,
          metadata: ev.metadata ? JSON.stringify(ev.metadata) : null,
        },
      });

      // Update detected device model and store full silent fingerprint if reported on page_open
      if (ev.eventType === "page_open" && ev.metadata) {
        const meta = ev.metadata as Record<string, unknown>;
        await prisma.session.update({
          where: { id: ev.sessionId },
          data: {
            ...(meta.detectedModel && typeof meta.detectedModel === "string"
              ? { deviceModel: meta.detectedModel }
              : {}),
            metadata: JSON.stringify(meta),
          },
        });
      }

      // Playback Interval Generation
      // If event reports advancing media position (heartbeat, pause, ended)
      const posStart = ev.positionBefore;
      const posEnd = ev.positionAfter;

      if (
        (ev.eventType === "heartbeat" ||
          ev.eventType === "pause" ||
          ev.eventType === "ended" ||
          ev.eventType === "exit") &&
        posStart !== undefined &&
        posEnd !== undefined &&
        posEnd > posStart
      ) {
        const rate = ev.playbackRate || 1.0;
        const mediaDuration = posEnd - posStart;
        const wallDuration = mediaDuration / rate;

        // Check if delta is sensible (not an instant seek jump)
        if (mediaDuration > 0.1 && mediaDuration <= 30) {
          await prisma.playbackInterval.create({
            data: {
              visitorId: ev.visitorId,
              sessionId: ev.sessionId,
              audioId: ev.audioId,
              audioStartSecond: posStart,
              audioEndSecond: posEnd,
              wallStartTime: new Date(eventDate.getTime() - wallDuration * 1000),
              wallEndTime: eventDate,
              playbackRate: rate,
              durationSeconds: wallDuration,
              confidenceStatus: ev.eventType === "exit" ? "estimated" : "confirmed",
            },
          });
        }
      }

      processedCount++;
    }

    return NextResponse.json({ success: true, processed: processedCount });
  } catch (error) {
    console.error("Error processing telemetry batch:", error);
    return NextResponse.json({ error: "Failed to process telemetry" }, { status: 500 });
  }
}

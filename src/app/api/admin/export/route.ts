import { NextRequest, NextResponse } from "next/server";
import { checkIsAdminAuthenticated } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { getAudioAnalytics, getVisitorSummaryList } from "@/lib/analytics";

function escapeCsvField(val: unknown): string {
  if (val === null || val === undefined) return "";
  const str = String(val);
  if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(req: NextRequest) {
  const isAuthed = await checkIsAdminAuthenticated();
  if (!isAuthed) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const type = req.nextUrl.searchParams.get("type") || "visitors";

  if (type === "visitors") {
    const list = await getVisitorSummaryList();
    const headers = [
      "visitor_id",
      "recipient_label",
      "session_count",
      "device_type",
      "operating_system",
      "browser",
      "total_listening_seconds",
      "recordings_engaged",
      "recordings_fully_covered",
      "total_rewinds",
      "total_skips",
      "first_seen_utc",
      "last_seen_utc",
    ];

    const rows = list.map((v) =>
      [
        v.visitorId,
        v.recipientLabel ?? "",
        v.sessionCount,
        v.deviceType ?? "",
        v.os ?? "",
        v.browser ?? "",
        v.totalListeningTimeSeconds.toFixed(1),
        v.recordingsEngaged,
        v.recordingsFullyCovered,
        v.totalRewinds,
        v.totalSkips,
        v.firstSeenAt.toISOString(),
        v.lastSeenAt.toISOString(),
      ]
        .map(escapeCsvField)
        .join(",")
    );

    const csvContent = [headers.join(","), ...rows].join("\n");
    return new NextResponse(csvContent, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="audio_analytics_visitors_${Date.now()}.csv"`,
      },
    });
  }

  if (type === "events") {
    const events = await prisma.playbackEvent.findMany({
      include: {
        audio: true,
        visitor: {
          include: { invitation: true },
        },
      },
      orderBy: { eventTimestamp: "asc" },
    });

    const headers = [
      "event_id",
      "visitor_id",
      "recipient_label",
      "session_id",
      "audio_id",
      "audio_title",
      "event_type",
      "event_timestamp_utc",
      "received_at_utc",
      "position_before",
      "position_after",
      "playback_rate",
      "sequence_number",
      "metadata",
    ];

    const rows = events.map((ev) =>
      [
        ev.id,
        ev.visitorId,
        ev.visitor?.invitation?.recipientLabel ?? "",
        ev.sessionId,
        ev.audioId,
        ev.audio?.title ?? "",
        ev.eventType,
        ev.eventTimestamp.toISOString(),
        ev.receivedAt.toISOString(),
        ev.positionBefore !== null ? ev.positionBefore.toFixed(2) : "",
        ev.positionAfter !== null ? ev.positionAfter.toFixed(2) : "",
        ev.playbackRate,
        ev.sequenceNumber,
        ev.metadata ?? "",
      ]
        .map(escapeCsvField)
        .join(",")
    );

    const csvContent = [headers.join(","), ...rows].join("\n");
    return new NextResponse(csvContent, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="audio_analytics_raw_events_${Date.now()}.csv"`,
      },
    });
  }

  if (type === "heatmap") {
    const audioFiles = await prisma.audioFile.findMany({
      orderBy: { displayOrder: "asc" },
    });

    const headers = [
      "audio_id",
      "audio_title",
      "second",
      "time_label",
      "playback_passes",
      "distinct_visitors",
      "rewind_origins",
      "rewind_targets",
      "skipped_bypasses",
    ];

    const rows: string[] = [];
    for (const a of audioFiles) {
      const analytics = await getAudioAnalytics(a.id);
      if (analytics) {
        for (const pt of analytics.heatmap) {
          rows.push(
            [
              a.id,
              a.title,
              pt.second,
              pt.timeLabel,
              pt.playbackPasses,
              pt.distinctVisitors,
              pt.rewindOrigins,
              pt.rewindTargets,
              pt.skippedBypasses,
            ]
              .map(escapeCsvField)
              .join(",")
          );
        }
      }
    }

    const csvContent = [headers.join(","), ...rows].join("\n");
    return new NextResponse(csvContent, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="audio_analytics_per_second_heatmap_${Date.now()}.csv"`,
      },
    });
  }

  return new NextResponse("Unknown export type", { status: 400 });
}

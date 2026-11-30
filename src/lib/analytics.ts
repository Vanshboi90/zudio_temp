import { prisma } from "./prisma";

export interface IntervalRange {
  start: number;
  end: number;
}

/**
 * Computes the union of intervals to calculate unique covered media seconds.
 * Example: [[0, 30], [10, 40]] -> merged to [[0, 40]] -> total 40s
 */
export function calculateUnionCoverage(intervals: IntervalRange[]): {
  merged: IntervalRange[];
  totalUniqueSeconds: number;
} {
  if (intervals.length === 0) return { merged: [], totalUniqueSeconds: 0 };

  // Filter valid ranges and sort by start
  const valid = intervals
    .filter((inv) => inv.end > inv.start)
    .sort((a, b) => a.start - b.start);

  if (valid.length === 0) return { merged: [], totalUniqueSeconds: 0 };

  const merged: IntervalRange[] = [];
  let current = { ...valid[0] };

  for (let i = 1; i < valid.length; i++) {
    const next = valid[i];
    if (next.start <= current.end) {
      // Overlapping or contiguous
      current.end = Math.max(current.end, next.end);
    } else {
      merged.push(current);
      current = { ...next };
    }
  }
  merged.push(current);

  const totalUniqueSeconds = merged.reduce((sum, r) => sum + (r.end - r.start), 0);
  return { merged, totalUniqueSeconds };
}

export interface SecondHeatmapPoint {
  second: number;
  timeLabel: string;
  playbackPasses: number;
  distinctVisitors: number;
  rewindOrigins: number;
  rewindTargets: number;
  skippedBypasses: number;
}

export interface AudioAnalyticsReport {
  audioId: string;
  title: string;
  durationSeconds: number;
  totalPlays: number;
  totalFirstPlays: number;
  distinctVisitorsCount: number;
  totalListeningTimeSeconds: number;
  averageListeningTimeSeconds: number;
  uniqueCoverageSeconds: number;
  coveragePercentage: number;
  fullCoverageVisitorsCount: number; // >= 95%
  endReachedCount: number;
  rewindCount: number;
  forwardSkipCount: number;
  heatmap: SecondHeatmapPoint[];
  topPlayedIntervals: { start: number; end: number; passes: number }[];
  topRewoundIntervals: { start: number; end: number; count: number }[];
  topSkippedIntervals: { start: number; end: number; count: number }[];
}

export async function getAudioAnalytics(audioId: string): Promise<AudioAnalyticsReport | null> {
  const audio = await prisma.audioFile.findUnique({
    where: { id: audioId },
  });
  if (!audio) return null;

  const events = await prisma.playbackEvent.findMany({
    where: { audioId },
    orderBy: { eventTimestamp: "asc" },
  });

  const intervals = await prisma.playbackInterval.findMany({
    where: { audioId },
    orderBy: { audioStartSecond: "asc" },
  });

  const duration = Math.ceil(audio.durationSeconds);
  const totalPlays = events.filter((e) => e.eventType === "play").length;
  const totalFirstPlays = events.filter((e) => e.eventType === "first_play").length;
  const endReachedCount = events.filter((e) => e.eventType === "ended").length;

  const distinctVisitorIds = new Set(events.map((e) => e.visitorId));

  // Actual wall clock listening time from intervals
  const totalListeningTimeSeconds = intervals.reduce((acc, inv) => acc + inv.durationSeconds, 0);
  const averageListeningTimeSeconds =
    distinctVisitorIds.size > 0 ? totalListeningTimeSeconds / distinctVisitorIds.size : 0;

  // Union coverage across all visitors
  const allRanges: IntervalRange[] = intervals.map((inv) => ({
    start: Math.max(0, inv.audioStartSecond),
    end: Math.min(audio.durationSeconds, inv.audioEndSecond),
  }));
  const { totalUniqueSeconds } = calculateUnionCoverage(allRanges);
  const coveragePercentage = Math.min(100, (totalUniqueSeconds / audio.durationSeconds) * 100);

  // Per-visitor coverage to find >= 95% full coverage
  const intervalsByVisitor = new Map<string, IntervalRange[]>();
  for (const inv of intervals) {
    if (!intervalsByVisitor.has(inv.visitorId)) {
      intervalsByVisitor.set(inv.visitorId, []);
    }
    intervalsByVisitor.get(inv.visitorId)!.push({
      start: Math.max(0, inv.audioStartSecond),
      end: Math.min(audio.durationSeconds, inv.audioEndSecond),
    });
  }

  let fullCoverageVisitorsCount = 0;
  for (const [, vRanges] of intervalsByVisitor.entries()) {
    const vUnion = calculateUnionCoverage(vRanges);
    if ((vUnion.totalUniqueSeconds / audio.durationSeconds) >= 0.95) {
      fullCoverageVisitorsCount++;
    }
  }

  // Seeks
  let rewindCount = 0;
  let forwardSkipCount = 0;
  const rewindOriginsList: number[] = [];
  const rewindTargetsList: number[] = [];
  const skipRanges: { from: number; to: number }[] = [];

  for (const ev of events) {
    if (ev.eventType === "seeked" && ev.positionBefore !== null && ev.positionAfter !== null) {
      const from = ev.positionBefore;
      const to = ev.positionAfter;
      if (to < from) {
        rewindCount++;
        rewindOriginsList.push(from);
        rewindTargetsList.push(to);
      } else if (to > from) {
        forwardSkipCount++;
        skipRanges.push({ from, to });
      }
    }
  }

  // Construct per-second heatmap buckets
  const heatmap: SecondHeatmapPoint[] = [];
  for (let s = 0; s < duration; s++) {
    const secondStart = s;
    const secondEnd = s + 1;

    // Playback passes in this second
    let passes = 0;
    const secondVisitors = new Set<string>();

    for (const inv of intervals) {
      if (inv.audioStartSecond < secondEnd && inv.audioEndSecond > secondStart) {
        passes++;
        secondVisitors.add(inv.visitorId);
      }
    }

    // Rewinds originating in this second
    const rewOrigins = rewindOriginsList.filter((p) => p >= secondStart && p < secondEnd).length;
    // Rewinds targeting this second
    const rewTargets = rewindTargetsList.filter((p) => p >= secondStart && p < secondEnd).length;
    // Skips bypassing this second
    const skips = skipRanges.filter((r) => r.from <= secondStart && r.to >= secondEnd).length;

    const mins = Math.floor(s / 60);
    const secs = s % 60;
    const timeLabel = `${mins}:${secs.toString().padStart(2, "0")}`;

    heatmap.push({
      second: s,
      timeLabel,
      playbackPasses: passes,
      distinctVisitors: secondVisitors.size,
      rewindOrigins: rewOrigins,
      rewindTargets: rewTargets,
      skippedBypasses: skips,
    });
  }

  // Calculate top 5-second intervals
  const topPlayedIntervals = calculateTopIntervals(heatmap.map((h) => ({ sec: h.second, val: h.playbackPasses })));
  const topRewoundIntervals = calculateTopIntervals(heatmap.map((h) => ({ sec: h.second, val: h.rewindTargets })));
  const topSkippedIntervals = calculateTopIntervals(heatmap.map((h) => ({ sec: h.second, val: h.skippedBypasses })));

  return {
    audioId,
    title: audio.title,
    durationSeconds: audio.durationSeconds,
    totalPlays: totalPlays + totalFirstPlays,
    totalFirstPlays,
    distinctVisitorsCount: distinctVisitorIds.size,
    totalListeningTimeSeconds,
    averageListeningTimeSeconds,
    uniqueCoverageSeconds: totalUniqueSeconds,
    coveragePercentage,
    fullCoverageVisitorsCount,
    endReachedCount,
    rewindCount,
    forwardSkipCount,
    heatmap,
    topPlayedIntervals,
    topRewoundIntervals,
    topSkippedIntervals,
  };
}

function calculateTopIntervals(
  data: { sec: number; val: number }[],
  bucketSize = 5
): { start: number; end: number; count: number; passes: number }[] {
  const buckets: { start: number; end: number; count: number; passes: number }[] = [];
  for (let i = 0; i < data.length; i += bucketSize) {
    const slice = data.slice(i, i + bucketSize);
    const sum = slice.reduce((a, b) => a + b.val, 0);
    const start = slice[0]?.sec ?? i;
    const end = (slice[slice.length - 1]?.sec ?? i) + 1;
    buckets.push({ start, end, count: sum, passes: sum });
  }

  return buckets.filter((b) => b.count > 0).sort((a, b) => b.count - a.count).slice(0, 3);
}

export interface VisitorAnalyticsSummary {
  visitorId: string;
  recipientLabel?: string;
  firstSeenAt: Date;
  lastSeenAt: Date;
  sessionCount: number;
  browser?: string;
  os?: string;
  deviceType?: string;
  deviceModel?: string;
  ipAddress?: string;
  approximateRegion?: string;
  totalListeningTimeSeconds: number;
  recordingsEngaged: number;
  recordingsFullyCovered: number;
  totalRewinds: number;
  totalSkips: number;
}

export async function getVisitorSummaryList(): Promise<VisitorAnalyticsSummary[]> {
  const visitors = await prisma.visitor.findMany({
    include: {
      invitation: true,
      sessions: {
        orderBy: { startedAt: "desc" },
      },
      intervals: true,
      events: true,
    },
    orderBy: { lastSeenAt: "desc" },
  });

  const audioFiles = await prisma.audioFile.findMany();
  const audioDurationMap = new Map(audioFiles.map((a) => [a.id, a.durationSeconds]));

  return visitors.map((v) => {
    const totalListeningTimeSeconds = v.intervals.reduce((acc, inv) => acc + inv.durationSeconds, 0);
    const engagedAudioIds = new Set(v.events.map((e) => e.audioId));

    // Per audio coverage check
    let fullyCoveredCount = 0;
    for (const audioId of engagedAudioIds) {
      const audioDuration = audioDurationMap.get(audioId) || 1;
      const vAudioIntervals = v.intervals
        .filter((inv) => inv.audioId === audioId)
        .map((inv) => ({ start: inv.audioStartSecond, end: inv.audioEndSecond }));
      const { totalUniqueSeconds } = calculateUnionCoverage(vAudioIntervals);
      if ((totalUniqueSeconds / audioDuration) >= 0.95) {
        fullyCoveredCount++;
      }
    }

    let totalRewinds = 0;
    let totalSkips = 0;
    for (const ev of v.events) {
      if (ev.eventType === "seeked" && ev.positionBefore !== null && ev.positionAfter !== null) {
        if (ev.positionAfter < ev.positionBefore) totalRewinds++;
        else if (ev.positionAfter > ev.positionBefore) totalSkips++;
      }
    }

    const latestSession = v.sessions[0];

    return {
      visitorId: v.id,
      recipientLabel: v.invitation?.recipientLabel,
      firstSeenAt: v.createdAt,
      lastSeenAt: v.lastSeenAt,
      sessionCount: v.sessions.length,
      browser: latestSession?.browser ?? undefined,
      os: latestSession?.os ?? undefined,
      deviceType: latestSession?.deviceType ?? undefined,
      deviceModel: latestSession?.deviceModel ?? undefined,
      ipAddress: latestSession?.ipAddress ?? undefined,
      approximateRegion: latestSession?.approximateRegion ?? undefined,
      totalListeningTimeSeconds,
      recordingsEngaged: engagedAudioIds.size,
      recordingsFullyCovered: fullyCoveredCount,
      totalRewinds,
      totalSkips,
    };
  });
}

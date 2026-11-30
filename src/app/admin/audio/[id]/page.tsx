import React from "react";
import { redirect, notFound } from "next/navigation";
import { checkIsAdminAuthenticated } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { getAudioAnalytics, calculateUnionCoverage } from "@/lib/analytics";
import { AudioHeatmapChart } from "@/components/AudioHeatmapChart";
import Link from "next/link";
import {
  ArrowLeft,
  Users,
  Clock,
  Play,
  RotateCcw,
  CheckCircle2,
  FastForward,
  TrendingUp,
  ArrowRight,
} from "lucide-react";


interface AudioDetailPageProps {
  params: Promise<{ id: string }>;
}

function formatSeconds(secs: number): string {
  if (isNaN(secs) || secs <= 0) return "0s";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  if (m === 0) return `${s}s`;
  return `${m}m ${s}s`;
}

function formatTime(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default async function AudioDetailPage({ params }: AudioDetailPageProps) {
  const isAuthed = await checkIsAdminAuthenticated();
  if (!isAuthed) {
    redirect("/admin/login");
  }

  const { id } = await params;
  const analytics = await getAudioAnalytics(id);

  if (!analytics) {
    notFound();
  }

  // Fetch visitors who listened to this audio
  const visitorsWithIntervals = await prisma.visitor.findMany({
    where: {
      intervals: {
        some: { audioId: id },
      },
    },
    include: {
      invitation: true,
      intervals: {
        where: { audioId: id },
      },
      events: {
        where: { audioId: id },
      },
      sessions: {
        orderBy: { lastActivityAt: "desc" },
        take: 1,
      },
    },
  });

  const visitorBreakdown = visitorsWithIntervals.map((v) => {
    const totalListeningSeconds = v.intervals.reduce((acc, inv) => acc + inv.durationSeconds, 0);
    const ranges = v.intervals.map((inv) => ({
      start: inv.audioStartSecond,
      end: inv.audioEndSecond,
    }));
    const { totalUniqueSeconds } = calculateUnionCoverage(ranges);
    const covPercent = Math.min(100, (totalUniqueSeconds / analytics.durationSeconds) * 100);

    const rewinds = v.events.filter(
      (e) =>
        e.eventType === "seeked" &&
        e.positionBefore !== null &&
        e.positionAfter !== null &&
        e.positionAfter < e.positionBefore
    ).length;

    const skips = v.events.filter(
      (e) =>
        e.eventType === "seeked" &&
        e.positionBefore !== null &&
        e.positionAfter !== null &&
        e.positionAfter > e.positionBefore
    ).length;

    return {
      visitorId: v.id,
      recipientLabel: v.invitation?.recipientLabel,
      totalListeningSeconds,
      uniqueCoverageSeconds: totalUniqueSeconds,
      coveragePercentage: covPercent,
      rewinds,
      skips,
      lastSeenAt: v.lastSeenAt,
      device: `${v.sessions[0]?.os || "OS"} / ${v.sessions[0]?.browser || "Browser"}`,
    };
  });

  return (
    <div className="space-y-8">
      {/* Back button & Header */}
      <div>
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white mb-3 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Overview</span>
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-blue-400 bg-blue-950/60 border border-blue-900/40 px-2.5 py-0.5 rounded-full">
                {analytics.audioId}
              </span>
              <span className="text-xs font-mono text-slate-400">
                Duration: {formatSeconds(analytics.durationSeconds)}
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-1">
              {analytics.title}
            </h1>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-400">Unique Listeners</span>
            <Users className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl font-bold text-white tracking-tight">
            {analytics.distinctVisitorsCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {analytics.totalPlays} total plays ({analytics.totalFirstPlays} first plays)
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-400">Total Listening Time</span>
            <Clock className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-2xl font-bold text-white tracking-tight">
            {formatSeconds(analytics.totalListeningTimeSeconds)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Avg {formatSeconds(analytics.averageListeningTimeSeconds)} per listener
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-400">Union Coverage</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-bold text-white tracking-tight">
            {analytics.coveragePercentage.toFixed(1)}%
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {analytics.fullCoverageVisitorsCount} reached full coverage (≥95%)
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-400">Rewinds vs Skips</span>
            <RotateCcw className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl font-bold text-white tracking-tight">
            {analytics.rewindCount} / {analytics.forwardSkipCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {analytics.endReachedCount} natural track completions
          </div>
        </div>
      </div>

      {/* Heatmap Visualizer */}
      <div className="space-y-3">
        <div>
          <h2 className="text-lg font-bold text-white">Per-Second Playback Heatmap</h2>
          <p className="text-xs text-slate-400">
            Cumulative playback passes, distinct listeners, rewind targets, and forward skip bypasses
            second-by-second
          </p>
        </div>

        <AudioHeatmapChart
          initialHeatmap={analytics.heatmap}
          durationSeconds={analytics.durationSeconds}
        />
      </div>

      {/* Top Ranked Sections */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
          <h3 className="text-sm font-bold text-blue-400 mb-3 flex items-center gap-1.5">
            <Play className="w-4 h-4" />
            <span>Most-Played Intervals</span>
          </h3>
          {analytics.topPlayedIntervals.length === 0 ? (
            <p className="text-xs text-slate-500">No playback passes recorded yet.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {analytics.topPlayedIntervals.map((item, i) => (
                <li
                  key={i}
                  className="flex items-center justify-between p-2.5 rounded-lg bg-slate-800/50 border border-slate-800"
                >
                  <span className="font-mono text-slate-200">
                    {formatTime(item.start)} - {formatTime(item.end)}
                  </span>
                  <span className="font-semibold text-blue-400">
                    {item.passes} playback passes
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
          <h3 className="text-sm font-bold text-amber-400 mb-3 flex items-center gap-1.5">
            <RotateCcw className="w-4 h-4" />
            <span>Most-Rewound Targets</span>
          </h3>
          {analytics.topRewoundIntervals.length === 0 ? (
            <p className="text-xs text-slate-500">No backward seeks recorded yet.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {analytics.topRewoundIntervals.map((item, i) => (
                <li
                  key={i}
                  className="flex items-center justify-between p-2.5 rounded-lg bg-slate-800/50 border border-slate-800"
                >
                  <span className="font-mono text-slate-200">
                    {formatTime(item.start)} - {formatTime(item.end)}
                  </span>
                  <span className="font-semibold text-amber-400">
                    {item.count} rewind landings
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
          <h3 className="text-sm font-bold text-cyan-400 mb-3 flex items-center gap-1.5">
            <FastForward className="w-4 h-4" />
            <span>Most-Skipped Over Sections</span>
          </h3>
          {analytics.topSkippedIntervals.length === 0 ? (
            <p className="text-xs text-slate-500">No forward skips recorded yet.</p>
          ) : (
            <ul className="space-y-2 text-xs">
              {analytics.topSkippedIntervals.map((item, i) => (
                <li
                  key={i}
                  className="flex items-center justify-between p-2.5 rounded-lg bg-slate-800/50 border border-slate-800"
                >
                  <span className="font-mono text-slate-200">
                    {formatTime(item.start)} - {formatTime(item.end)}
                  </span>
                  <span className="font-semibold text-cyan-400">
                    {item.count} forward bypasses
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* Visitor Breakdown Table */}
      <div className="space-y-3">
        <h2 className="text-lg font-bold text-white">Listeners Who Engaged with this Recording</h2>

        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-900 border-b border-slate-800 uppercase font-semibold text-slate-400 tracking-wider">
                <tr>
                  <th className="py-3 px-4">Visitor / Label</th>
                  <th className="py-3 px-4">Device</th>
                  <th className="py-3 px-4">Listening Time</th>
                  <th className="py-3 px-4">Coverage</th>
                  <th className="py-3 px-4">Rewinds / Skips</th>
                  <th className="py-3 px-4">Last Activity</th>
                  <th className="py-3 px-4 text-right">Audit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {visitorBreakdown.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-slate-500">
                      No listeners recorded for this audio recording yet.
                    </td>
                  </tr>
                ) : (
                  visitorBreakdown.map((vb) => (
                    <tr key={vb.visitorId} className="hover:bg-slate-800/30 transition">
                      <td className="py-3 px-4 font-mono text-slate-200">
                        {vb.visitorId.slice(0, 12)}...
                        {vb.recipientLabel && (
                          <span className="ml-2 text-[10px] font-sans font-semibold text-blue-400 bg-blue-950/60 px-2 py-0.5 rounded border border-blue-900/40">
                            {vb.recipientLabel}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-400">{vb.device}</td>
                      <td className="py-3 px-4 font-semibold text-purple-300">
                        {formatSeconds(vb.totalListeningSeconds)}
                      </td>
                      <td className="py-3 px-4">
                        <span className="font-semibold text-white">
                          {vb.coveragePercentage.toFixed(1)}%
                        </span>
                        {vb.coveragePercentage >= 95 && (
                          <span className="ml-1.5 text-[10px] text-emerald-400 font-semibold">
                            (Full)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="text-amber-400">{vb.rewinds} rew</span>
                        {" • "}
                        <span className="text-cyan-400">{vb.skips} skips</span>
                      </td>
                      <td className="py-3 px-4 text-slate-400">
                        {new Date(vb.lastSeenAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <Link
                          href={`/admin/visitors/${vb.visitorId}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-800 hover:bg-blue-600 text-slate-300 hover:text-white transition"
                        >
                          <span>Timeline</span>
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

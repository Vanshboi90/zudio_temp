import React from "react";
import { redirect } from "next/navigation";
import { checkIsAdminAuthenticated } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { getAudioAnalytics, getVisitorSummaryList } from "@/lib/analytics";
import Link from "next/link";
import {
  Users,
  Clock,
  Play,
  RotateCcw,
  CheckCircle2,
  Headphones,
  ArrowRight,
  TrendingUp,
  FileSpreadsheet,
} from "lucide-react";


function formatSeconds(secs: number): string {
  if (isNaN(secs) || secs <= 0) return "0s";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  if (m === 0) return `${s}s`;
  return `${m}m ${s}s`;
}

export default async function AdminOverviewPage() {
  const isAuthed = await checkIsAdminAuthenticated();
  if (!isAuthed) {
    redirect("/admin/login");
  }

  const visitors = await prisma.visitor.findMany();
  const sessions = await prisma.session.findMany();
  const audioFiles = await prisma.audioFile.findMany({
    orderBy: { displayOrder: "asc" },
  });

  const visitorSummaries = await getVisitorSummaryList();

  const audioAnalytics = await Promise.all(
    audioFiles.map((a) => getAudioAnalytics(a.id))
  );

  const totalVisitorsCount = visitors.length;
  const returningVisitorsCount = visitors.filter((v) => {
    return v.createdAt.getTime() !== v.lastSeenAt.getTime();
  }).length;

  const totalSessionsCount = sessions.length;
  const totalPlays = audioAnalytics.reduce((acc, a) => acc + (a?.totalPlays || 0), 0);
  const totalListeningSeconds = audioAnalytics.reduce(
    (acc, a) => acc + (a?.totalListeningTimeSeconds || 0),
    0
  );
  const totalRewinds = audioAnalytics.reduce((acc, a) => acc + (a?.rewindCount || 0), 0);
  const totalSkips = audioAnalytics.reduce((acc, a) => acc + (a?.forwardSkipCount || 0), 0);

  return (
    <div className="space-y-8">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Behavioral Analytics Dashboard
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Aggregate listener telemetry and per-second playback engagement across{" "}
            {audioFiles.length} {audioFiles.length === 1 ? "recording" : "recordings"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/admin/manage"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold border border-slate-700 transition"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export & Manage</span>
          </Link>
        </div>
      </div>

      {/* KPI Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-400">Total Unique Visitors</span>
            <Users className="w-4 h-4 text-blue-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {totalVisitorsCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {returningVisitorsCount} returning browser profiles
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-400">Total Sessions</span>
            <TrendingUp className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {totalSessionsCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Avg {totalVisitorsCount > 0 ? (totalSessionsCount / totalVisitorsCount).toFixed(1) : 0} sessions/visitor
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-400">Actual Listening Time</span>
            <Clock className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {formatSeconds(totalListeningSeconds)}
          </div>
          <div className="text-xs text-slate-500 mt-1">Active wall-clock playback</div>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800/80">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-slate-400">Navigation Actions</span>
            <RotateCcw className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-2xl sm:text-3xl font-bold text-white tracking-tight">
            {totalRewinds + totalSkips}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {totalRewinds} rewinds • {totalSkips} forward skips
          </div>
        </div>
      </div>

      {/* Configured Recordings Overview Cards */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">
            Configured Audio {audioFiles.length === 1 ? "Recording" : "Recordings"}
          </h2>
          <span className="text-xs text-slate-400">Click any recording to inspect per-second heatmap</span>
        </div>

        <div className={`grid grid-cols-1 ${audioFiles.length > 1 ? "md:grid-cols-3" : "md:grid-cols-1 max-w-xl"} gap-6`}>
          {audioAnalytics.map((item, idx) => {
            if (!item) return null;
            return (
              <div
                key={item.audioId}
                className="p-6 rounded-2xl bg-slate-900/70 border border-slate-800 hover:border-blue-500/50 transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-semibold uppercase tracking-wider text-blue-400 bg-blue-950/60 border border-blue-900/40 px-2.5 py-0.5 rounded-full">
                      Track {idx + 1}
                    </span>
                    <span className="text-xs font-mono text-slate-400">
                      Duration: {formatSeconds(item.durationSeconds)}
                    </span>
                  </div>

                  <h3 className="text-lg font-bold text-white mb-2">{item.title}</h3>

                  <div className="space-y-3 mt-4 text-xs">
                    {/* Coverage Progress Bar */}
                    <div>
                      <div className="flex justify-between text-slate-400 mb-1">
                        <span>Unique Coverage</span>
                        <span className="font-semibold text-white">
                          {item.coveragePercentage.toFixed(1)}%
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-blue-500 rounded-full"
                          style={{ width: `${item.coveragePercentage}%` }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80 text-slate-300">
                      <div>
                        <span className="text-slate-500 block">Listeners</span>
                        <span className="font-semibold text-white text-sm">
                          {item.distinctVisitorsCount}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Listening Time</span>
                        <span className="font-semibold text-white text-sm">
                          {formatSeconds(item.totalListeningTimeSeconds)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Full Coverage (≥95%)</span>
                        <span className="font-semibold text-emerald-400 text-sm">
                          {item.fullCoverageVisitorsCount}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">End Reached</span>
                        <span className="font-semibold text-purple-400 text-sm">
                          {item.endReachedCount}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Rewinds</span>
                        <span className="font-semibold text-amber-400 text-sm">
                          {item.rewindCount}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Forward Skips</span>
                        <span className="font-semibold text-cyan-400 text-sm">
                          {item.forwardSkipCount}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="pt-6 mt-4 border-t border-slate-800">
                  <Link
                    href={`/admin/audio/${item.audioId}`}
                    className="w-full py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-blue-600 hover:text-white text-slate-300 text-xs font-semibold flex items-center justify-center gap-2 transition"
                  >
                    <span>Inspect Per-Second Heatmap</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Visitor Cohort Table */}
      <div className="space-y-4 pt-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">Observed Visitor Profiles</h2>
          <span className="text-xs text-slate-400 font-mono">
            {visitorSummaries.length} total visitor profiles
          </span>
        </div>

        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-900 border-b border-slate-800 uppercase font-semibold text-slate-400 tracking-wider">
                <tr>
                  <th className="py-3.5 px-4">Visitor / Label</th>
                  <th className="py-3.5 px-4">Device / OS</th>
                  <th className="py-3.5 px-4">Sessions</th>
                  <th className="py-3.5 px-4">Listening Time</th>
                  <th className="py-3.5 px-4">Recordings Engaged</th>
                  <th className="py-3.5 px-4">Full (≥95%)</th>
                  <th className="py-3.5 px-4">Rewinds / Skips</th>
                  <th className="py-3.5 px-4">Last Active</th>
                  <th className="py-3.5 px-4 text-right">Timeline</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {visitorSummaries.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-slate-500">
                      No visitor activity recorded yet. Open the listening page to generate telemetry.
                    </td>
                  </tr>
                ) : (
                  visitorSummaries.map((v) => (
                    <tr key={v.visitorId} className="hover:bg-slate-800/30 transition">
                      <td className="py-3.5 px-4">
                        <div className="font-mono text-slate-200 font-medium">
                          {v.visitorId.slice(0, 12)}...
                        </div>
                        {v.recipientLabel && (
                          <span className="inline-block mt-0.5 text-[11px] font-semibold text-blue-400 bg-blue-950/60 px-2 py-0.5 rounded border border-blue-900/40">
                            {v.recipientLabel}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-slate-300">
                        <div className="font-medium text-white">
                          {v.deviceModel || v.deviceType}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {v.os} • {v.browser}
                        </div>
                        {v.ipAddress && (
                          <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                            {v.ipAddress} {v.approximateRegion ? `(${v.approximateRegion})` : ""}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-semibold text-white">{v.sessionCount}</td>
                      <td className="py-3.5 px-4 font-semibold text-purple-300">
                        {formatSeconds(v.totalListeningTimeSeconds)}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-semibold text-white">{v.recordingsEngaged}</span>
                        <span className="text-slate-500"> / {audioFiles.length}</span>
                      </td>
                      <td className="py-3.5 px-4 text-emerald-400 font-semibold">
                        {v.recordingsFullyCovered} / {audioFiles.length}
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="text-amber-400 font-medium">{v.totalRewinds} rew</span>
                        {" • "}
                        <span className="text-cyan-400 font-medium">{v.totalSkips} skips</span>
                      </td>
                      <td className="py-3.5 px-4 text-slate-400">
                        {new Date(v.lastSeenAt).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                          month: "short",
                          day: "numeric",
                        })}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <Link
                          href={`/admin/visitors/${v.visitorId}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-blue-600 hover:text-white text-slate-300 text-xs font-semibold transition"
                        >
                          <span>Audit Trail</span>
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

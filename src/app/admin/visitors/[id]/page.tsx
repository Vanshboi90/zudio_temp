import React from "react";
import { redirect, notFound } from "next/navigation";
import { checkIsAdminAuthenticated } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { calculateUnionCoverage } from "@/lib/analytics";
import Link from "next/link";
import {
  ArrowLeft,
  User,
  Clock,
  Layers,
  RotateCcw,
  FastForward,
  Play,
  Pause,
  CheckCircle2,
  Calendar,
  Monitor,
  AlertTriangle,
  Globe,
  BatteryCharging,
  Wifi,
  Cpu,
} from "lucide-react";

interface VisitorDetailPageProps {
  params: Promise<{ id: string }>;
}

function formatSeconds(secs: number): string {
  if (isNaN(secs) || secs <= 0) return "0s";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  if (m === 0) return `${s}s`;
  return `${m}m ${s}s`;
}

function formatTime(secs?: number | null): string {
  if (secs === null || secs === undefined || isNaN(secs)) return "-";
  const m = Math.floor(secs / 60);
  const s = Math.floor(secs % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default async function VisitorDetailPage({ params }: VisitorDetailPageProps) {
  const isAuthed = await checkIsAdminAuthenticated();
  if (!isAuthed) {
    redirect("/admin/login");
  }

  const { id } = await params;

  const visitor = await prisma.visitor.findUnique({
    where: { id },
    include: {
      invitation: true,
      sessions: {
        orderBy: { startedAt: "desc" },
      },
      intervals: {
        orderBy: { wallStartTime: "asc" },
      },
      events: {
        orderBy: { eventTimestamp: "desc" },
        include: {
          audio: true,
        },
      },
    },
  });

  if (!visitor) {
    notFound();
  }

  // Check if invitation was forwarded to other devices
  let sharedVisitorsCount = 0;
  if (visitor.invitationId) {
    sharedVisitorsCount = await prisma.visitor.count({
      where: {
        invitationId: visitor.invitationId,
        id: { not: visitor.id },
      },
    });
  }

  const audioFiles = await prisma.audioFile.findMany({
    orderBy: { displayOrder: "asc" },
  });

  // Calculate engagement per audio file for this visitor
  const audioEngagement = audioFiles.map((a) => {
    const vIntervals = visitor.intervals.filter((i) => i.audioId === a.id);
    const listeningTime = vIntervals.reduce((acc, i) => acc + i.durationSeconds, 0);
    const ranges = vIntervals.map((i) => ({
      start: i.audioStartSecond,
      end: i.audioEndSecond,
    }));
    const { totalUniqueSeconds } = calculateUnionCoverage(ranges);
    const coveragePercent = Math.min(100, (totalUniqueSeconds / a.durationSeconds) * 100);

    const hasEnded = visitor.events.some((e) => e.audioId === a.id && e.eventType === "ended");

    return {
      audioId: a.id,
      title: a.title,
      duration: a.durationSeconds,
      listeningTime,
      uniqueCoverageSeconds: totalUniqueSeconds,
      coveragePercent,
      hasEnded,
    };
  });

  const totalListeningSeconds = visitor.intervals.reduce((acc, i) => acc + i.durationSeconds, 0);
  const latestSession = visitor.sessions[0];

  const pageOpenEvent = visitor.events.find((e) => e.eventType === "page_open");
  let openMeta: {
    screenResolution?: string;
    timezone?: string;
    gpuRenderer?: string;
    cpuCores?: string;
    ramGb?: string;
    touchPoints?: number;
    language?: string;
    battery?: { level?: number; charging?: boolean };
    network?: { effectiveType?: string; downlink?: number; rtt?: number };
  } = {};

  if (pageOpenEvent?.metadata) {
    try {
      openMeta = JSON.parse(pageOpenEvent.metadata);
    } catch {
      // Ignore
    }
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div>
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 hover:text-white mb-3 transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Dashboard</span>
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-purple-400 bg-purple-950/60 border border-purple-900/40 px-2.5 py-0.5 rounded-full">
                Visitor Profile
              </span>
              {visitor.invitation && (
                <span className="text-xs font-semibold text-blue-400 bg-blue-950/60 border border-blue-900/40 px-2.5 py-0.5 rounded-full">
                  Recipient: {visitor.invitation.recipientLabel}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-1 font-mono">
              {visitor.id}
            </h1>
          </div>
        </div>
      </div>

      {/* Forwarding / Multi-device Alert */}
      {sharedVisitorsCount > 0 && (
        <div className="p-4 rounded-xl bg-amber-950/40 border border-amber-800/60 text-amber-200 text-xs flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
          <div>
            <span className="font-bold">Forwarded Link Alert:</span> This personalized invitation link was opened by{" "}
            <strong>{sharedVisitorsCount} other browser profile(s) / device(s)</strong>. This indicates the recipient forwarded or opened the link on multiple distinct devices.
          </div>
        </div>
      )}

      {/* Profile Overview Details */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
          <span className="text-xs text-slate-500 block mb-1">First Seen</span>
          <div className="text-sm font-semibold text-white">
            {new Date(visitor.createdAt).toLocaleString([], {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </div>
          <span className="text-xs text-slate-500 mt-1 block">
            Last seen {new Date(visitor.lastSeenAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
          <span className="text-xs text-slate-500 block mb-1">Total Listening Time</span>
          <div className="text-xl font-bold text-purple-300">
            {formatSeconds(totalListeningSeconds)}
          </div>
          <span className="text-xs text-slate-500 mt-1 block">
            Across {audioFiles.length} {audioFiles.length === 1 ? "recording" : "recordings"}
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
          <span className="text-xs text-slate-500 block mb-1">Recorded Sessions</span>
          <div className="text-xl font-bold text-white">{visitor.sessions.length}</div>
          <span className="text-xs text-slate-500 mt-1 block">
            {visitor.sessions.length > 1 ? "Returning visitor" : "Single visit"}
          </span>
        </div>

        <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800">
          <span className="text-xs text-slate-500 block mb-1">Device & Location</span>
          <div className="text-sm font-semibold text-white">
            {latestSession?.deviceModel || latestSession?.deviceType || "Desktop"}
          </div>
          <span className="text-xs text-slate-400 mt-0.5 block">
            {latestSession?.os} • {latestSession?.browser}
          </span>
          {latestSession?.ipAddress && (
            <span className="text-[11px] text-blue-400 font-mono mt-1 block">
              IP: {latestSession.ipAddress} {latestSession.approximateRegion ? `(${latestSession.approximateRegion})` : ""}
            </span>
          )}
        </div>
      </div>

      {/* Hardware & Network Diagnostics (Silent Fingerprint) */}
      <div className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-4">
        <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300 flex items-center gap-2">
          <Cpu className="w-4 h-4 text-blue-400" />
          <span>Device & Network Hardware Diagnostics (Silent Telemetry)</span>
        </h2>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80">
            <span className="text-slate-500 block mb-0.5">Screen & PPI</span>
            <span className="font-mono text-slate-200">
              {openMeta.screenResolution || "N/A"}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80">
            <span className="text-slate-500 block mb-0.5">CPU & Memory</span>
            <span className="font-mono text-slate-200">
              {openMeta.cpuCores || "N/A"} {openMeta.ramGb ? `• ${openMeta.ramGb} RAM` : ""}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80">
            <span className="text-slate-500 block mb-0.5">Network Speed</span>
            <span className="font-mono text-emerald-400 flex items-center gap-1">
              <Wifi className="w-3 h-3 inline" />
              {openMeta.network?.effectiveType ? openMeta.network.effectiveType.toUpperCase() : "Broadband/WiFi"}
              {openMeta.network?.downlink ? ` (${openMeta.network.downlink}M)` : ""}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80">
            <span className="text-slate-500 block mb-0.5">Battery Status</span>
            <span className="font-mono text-amber-300 flex items-center gap-1">
              <BatteryCharging className="w-3 h-3 inline" />
              {openMeta.battery?.level !== undefined
                ? `${openMeta.battery.level}% ${openMeta.battery.charging ? "(Charging)" : ""}`
                : "Desktop/AC"}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80">
            <span className="text-slate-500 block mb-0.5">Timezone</span>
            <span className="text-slate-200 truncate block">
              {openMeta.timezone || "N/A"}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80">
            <span className="text-slate-500 block mb-0.5">Language</span>
            <span className="text-slate-200 uppercase font-mono">
              {openMeta.language || "N/A"}
            </span>
          </div>
        </div>

        {openMeta.gpuRenderer && (
          <div className="text-[11px] text-slate-400 bg-slate-950/40 px-3 py-2 rounded-lg border border-slate-800/60 font-mono">
            <span className="text-slate-500">GPU Hardware: </span>
            {openMeta.gpuRenderer}
          </div>
        )}
      </div>

      {/* Engagement per Audio File */}
      <div className="space-y-4">
        <h2 className="text-lg font-bold text-white">Coverage Breakdown by Recording</h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {audioEngagement.map((a, idx) => (
            <div key={a.audioId} className="p-5 rounded-2xl bg-slate-900/60 border border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-blue-400 uppercase">Track {idx + 1}</span>
                <span className="text-xs font-mono text-slate-400">{formatSeconds(a.duration)}</span>
              </div>
              <h3 className="text-sm font-bold text-white">{a.title}</h3>

              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">Unique Coverage</span>
                  <span className="font-semibold text-white">{a.coveragePercent.toFixed(1)}%</span>
                </div>
                <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      a.coveragePercent >= 95 ? "bg-emerald-500" : "bg-blue-500"
                    }`}
                    style={{ width: `${a.coveragePercent}%` }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-800/80 text-xs text-slate-300">
                <div>
                  <span className="text-slate-500 block">Listening Time</span>
                  <span className="font-semibold text-white">{formatSeconds(a.listeningTime)}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">End Reached</span>
                  <span
                    className={`font-semibold ${a.hasEnded ? "text-emerald-400" : "text-slate-500"}`}
                  >
                    {a.hasEnded ? "Yes" : "No"}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Chronological Action Timeline */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-white">Chronological Action Audit Trail</h2>
          <span className="text-xs text-slate-400">{visitor.events.length} recorded events</span>
        </div>

        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-300">
              <thead className="bg-slate-900 border-b border-slate-800 uppercase font-semibold text-slate-400 tracking-wider">
                <tr>
                  <th className="py-3 px-4">Timestamp (UTC)</th>
                  <th className="py-3 px-4">Event Type</th>
                  <th className="py-3 px-4">Recording</th>
                  <th className="py-3 px-4">Media Position</th>
                  <th className="py-3 px-4">Playback Rate</th>
                  <th className="py-3 px-4">Details / Navigation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {visitor.events.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      No events recorded for this visitor.
                    </td>
                  </tr>
                ) : (
                  visitor.events.map((ev) => {
                    const isRewind =
                      ev.eventType === "seeked" &&
                      ev.positionBefore !== null &&
                      ev.positionAfter !== null &&
                      ev.positionAfter < ev.positionBefore;

                    const isSkip =
                      ev.eventType === "seeked" &&
                      ev.positionBefore !== null &&
                      ev.positionAfter !== null &&
                      ev.positionAfter > ev.positionBefore;

                    return (
                      <tr key={ev.id} className="hover:bg-slate-800/30 transition">
                        <td className="py-3 px-4 font-mono text-slate-400">
                          {new Date(ev.eventTimestamp).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold uppercase ${
                              ev.eventType === "first_play"
                                ? "bg-emerald-950 text-emerald-300 border border-emerald-800"
                                : ev.eventType === "play"
                                ? "bg-blue-950 text-blue-300 border border-blue-800"
                                : ev.eventType === "pause"
                                ? "bg-slate-800 text-slate-300 border border-slate-700"
                                : isRewind
                                ? "bg-amber-950 text-amber-300 border border-amber-800"
                                : isSkip
                                ? "bg-cyan-950 text-cyan-300 border border-cyan-800"
                                : ev.eventType === "ended"
                                ? "bg-purple-950 text-purple-300 border border-purple-800"
                                : "bg-slate-800/60 text-slate-400"
                            }`}
                          >
                            {isRewind ? "Rewind" : isSkip ? "Forward Skip" : ev.eventType.replace("_", " ")}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-medium text-slate-200">
                          {ev.audio?.title || ev.audioId}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-300">
                          {ev.positionBefore !== null && ev.positionAfter !== null ? (
                            isRewind || isSkip ? (
                              <span>
                                {formatTime(ev.positionBefore)} → {formatTime(ev.positionAfter)}
                              </span>
                            ) : (
                              formatTime(ev.positionAfter)
                            )
                          ) : (
                            "-"
                          )}
                        </td>
                        <td className="py-3 px-4 text-slate-400">{ev.playbackRate}x</td>
                        <td className="py-3 px-4 text-slate-400 font-mono text-[11px]">
                          {isRewind && ev.positionBefore !== null && ev.positionAfter !== null && (
                            <span className="text-amber-400">
                              -{(ev.positionBefore - ev.positionAfter).toFixed(1)}s rewind
                            </span>
                          )}
                          {isSkip && ev.positionBefore !== null && ev.positionAfter !== null && (
                            <span className="text-cyan-400">
                              +{(ev.positionAfter - ev.positionBefore).toFixed(1)}s skip
                            </span>
                          )}
                          {!isRewind && !isSkip && ev.metadata ? ev.metadata : "-"}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

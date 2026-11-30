"use client";

import React, { useState } from "react";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  CartesianGrid,
} from "recharts";
import { SecondHeatmapPoint } from "@/lib/analytics";

interface AudioHeatmapChartProps {
  initialHeatmap: SecondHeatmapPoint[];
  durationSeconds: number;
}

export function AudioHeatmapChart({ initialHeatmap, durationSeconds }: AudioHeatmapChartProps) {
  const [bucketSize, setBucketSize] = useState<number>(1);
  const [activeMetric, setActiveMetric] = useState<"all" | "passes" | "rewinds" | "skips">("all");

  // Aggregate into buckets if bucketSize > 1
  const aggregatedData = React.useMemo(() => {
    if (bucketSize === 1) return initialHeatmap;

    const result: SecondHeatmapPoint[] = [];
    for (let i = 0; i < initialHeatmap.length; i += bucketSize) {
      const slice = initialHeatmap.slice(i, i + bucketSize);
      const totalPasses = slice.reduce((a, b) => a + b.playbackPasses, 0);
      const maxVisitors = Math.max(...slice.map((s) => s.distinctVisitors), 0);
      const totalRewindOrigins = slice.reduce((a, b) => a + b.rewindOrigins, 0);
      const totalRewindTargets = slice.reduce((a, b) => a + b.rewindTargets, 0);
      const totalSkips = slice.reduce((a, b) => a + b.skippedBypasses, 0);

      const start = i;
      const m = Math.floor(start / 60);
      const s = start % 60;
      const timeLabel = `${m}:${s.toString().padStart(2, "0")}`;

      result.push({
        second: start,
        timeLabel,
        playbackPasses: totalPasses,
        distinctVisitors: maxVisitors,
        rewindOrigins: totalRewindOrigins,
        rewindTargets: totalRewindTargets,
        skippedBypasses: totalSkips,
      });
    }
    return result;
  }, [initialHeatmap, bucketSize]);

  return (
    <div className="space-y-4">
      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-slate-900 border border-slate-800">
        {/* Bucket granularity */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-400">Resolution:</span>
          {[1, 5, 10].map((size) => (
            <button
              key={size}
              onClick={() => setBucketSize(size)}
              className={`text-xs px-2.5 py-1 rounded-lg font-medium transition ${
                bucketSize === size
                  ? "bg-blue-600 text-white"
                  : "bg-slate-800 text-slate-400 hover:text-white"
              }`}
            >
              {size}s buckets
            </button>
          ))}
        </div>

        {/* Metric filter */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-slate-400">Filter:</span>
          {(
            [
              { key: "all", label: "All Layers" },
              { key: "passes", label: "Playback Passes" },
              { key: "rewinds", label: "Rewinds" },
              { key: "skips", label: "Skipped Intervals" },
            ] as const
          ).map((m) => (
            <button
              key={m.key}
              onClick={() => setActiveMetric(m.key)}
              className={`text-xs px-2.5 py-1 rounded-lg font-medium transition ${
                activeMetric === m.key
                  ? "bg-slate-700 text-white border border-slate-600"
                  : "bg-slate-800/80 text-slate-400 hover:text-white"
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Visualizer */}
      <div className="h-80 w-full p-4 rounded-2xl bg-slate-900/60 border border-slate-800">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={aggregatedData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
            <XAxis
              dataKey="timeLabel"
              stroke="#64748b"
              fontSize={11}
              tickLine={false}
              interval={Math.max(1, Math.floor(aggregatedData.length / 10))}
            />
            <YAxis stroke="#64748b" fontSize={11} tickLine={false} allowDecimals={false} />
            <Tooltip
              contentStyle={{
                backgroundColor: "#0f172a",
                borderColor: "#334155",
                borderRadius: "0.75rem",
                fontSize: "0.75rem",
                color: "#e2e8f0",
              }}
            />
            <Legend wrapperStyle={{ fontSize: "0.75rem", paddingTop: "0.5rem" }} />

            {(activeMetric === "all" || activeMetric === "passes") && (
              <Bar
                dataKey="playbackPasses"
                name="Playback Passes"
                fill="#3b82f6"
                radius={[4, 4, 0, 0]}
                opacity={0.85}
              />
            )}

            {(activeMetric === "all" || activeMetric === "passes") && (
              <Line
                type="monotone"
                dataKey="distinctVisitors"
                name="Distinct Visitors"
                stroke="#10b981"
                strokeWidth={2}
                dot={false}
              />
            )}

            {(activeMetric === "all" || activeMetric === "rewinds") && (
              <Line
                type="monotone"
                dataKey="rewindTargets"
                name="Rewind Destination"
                stroke="#f59e0b"
                strokeWidth={2}
                dot={false}
              />
            )}

            {(activeMetric === "all" || activeMetric === "skips") && (
              <Line
                type="monotone"
                dataKey="skippedBypasses"
                name="Skipped Over"
                stroke="#06b6d4"
                strokeWidth={2}
                strokeDasharray="4 4"
                dot={false}
              />
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

"use client";

import React, { useState, useEffect, useRef } from "react";
import { AudioCatalogItem } from "@/lib/telemetry-types";
import { useAudioTelemetry } from "@/hooks/useAudioTelemetry";
import { AudioPlayer } from "./AudioPlayer";
import { ShieldCheck, Info, Headphones } from "lucide-react";

interface ListenerPageClientProps {
  visitorId: string;
  sessionId: string;
  isNewVisitor: boolean;
  recipientLabel?: string;
  recordings: AudioCatalogItem[];
}

function getGpuRenderer(): string | null {
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl") ||
      (canvas.getContext("experimental-webgl") as WebGLRenderingContext | null);
    if (!gl) return null;
    const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
    if (!debugInfo) return null;
    return gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
  } catch {
    return null;
  }
}

export function ListenerPageClient({
  visitorId,
  sessionId,
  isNewVisitor,
  recipientLabel,
  recordings,
}: ListenerPageClientProps) {
  const [activeAudioId, setActiveAudioId] = useState<string | null>(null);
  const initialOpenedRef = useRef<boolean>(false);

  const {
    recordEvent,
    activeAudioIdRef,
    lastPositionRef,
    playbackRateRef,
    hasFirstPlayedRef,
  } = useAudioTelemetry({ visitorId, sessionId });

  // Record page_open once on mount with all silent telemetry
  useEffect(() => {
    if (!initialOpenedRef.current) {
      initialOpenedRef.current = true;

      const captureSilentFingerprint = async () => {
        let detectedModel: string | undefined;

        // 1. Client Hints (High-entropy model on Chrome/Edge/Android)
        try {
          const navAny = navigator as unknown as {
            userAgentData?: {
              getHighEntropyValues?: (hints: string[]) => Promise<{ model?: string; platformVersion?: string }>;
            };
          };
          if (navAny.userAgentData?.getHighEntropyValues) {
            const hints = await navAny.userAgentData.getHighEntropyValues(["model", "platformVersion"]);
            if (hints.model) detectedModel = hints.model;
          }
        } catch {
          // Ignore
        }

        // 2. Battery status (Silently available on Android Chrome)
        let batteryInfo: { level?: number; charging?: boolean } | null = null;
        try {
          const navAny = navigator as unknown as {
            getBattery?: () => Promise<{ level: number; charging: boolean }>;
          };
          if (navAny.getBattery) {
            const b = await navAny.getBattery();
            batteryInfo = {
              level: Math.round(b.level * 100),
              charging: b.charging,
            };
          }
        } catch {
          // Ignore
        }

        // 3. Network connection info
        let networkInfo: { effectiveType?: string; downlink?: number; rtt?: number } | null = null;
        try {
          const navAny = navigator as unknown as {
            connection?: { effectiveType?: string; downlink?: number; rtt?: number };
          };
          if (navAny.connection) {
            networkInfo = {
              effectiveType: navAny.connection.effectiveType,
              downlink: navAny.connection.downlink,
              rtt: navAny.connection.rtt,
            };
          }
        } catch {
          // Ignore
        }

        // 4. Hardware specs (RAM, Cores, GPU, Screen)
        const gpu = getGpuRenderer();
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const resolution = `${window.screen.width}x${window.screen.height} (@${window.devicePixelRatio || 1}x)`;
        const cpuCores = navigator.hardwareConcurrency || null;
        const navWithMem = navigator as unknown as { deviceMemory?: number };
        const ramGb = navWithMem.deviceMemory || null;
        const touchPoints = navigator.maxTouchPoints || 0;

        recordEvent("page_open", recordings[0]?.id || "system", {
          metadata: {
            referrer: document.referrer || "direct",
            recipientLabel,
            detectedModel,
            gpuRenderer: gpu,
            timezone,
            language: navigator.language,
            screenResolution: resolution,
            cpuCores: cpuCores ? `${cpuCores} cores` : null,
            ramGb: ramGb ? `${ramGb} GB` : null,
            touchPoints,
            battery: batteryInfo,
            network: networkInfo,
          },
        });
      };

      captureSilentFingerprint();
    }
  }, [recordEvent, recordings, recipientLabel]);

  const handleAudioActivated = (id: string) => {
    setActiveAudioId(id);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center py-10 px-4 sm:px-6 lg:px-8">
      <div className="w-full max-w-3xl space-y-8">
        {/* Header Section */}
        <div className="text-center space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-900 border border-slate-800 text-xs text-slate-300 font-medium">
            <Headphones className="w-4 h-4 text-blue-400" />
            <span>Private Listening Experience</span>
            {recipientLabel && (
              <>
                <span className="text-slate-600">•</span>
                <span className="text-blue-300 font-semibold">{recipientLabel}</span>
              </>
            )}
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
            Audio Review & Analytics Session
          </h1>
          <p className="text-sm sm:text-base text-slate-400 max-w-xl mx-auto">
            Please listen to the three audio recordings below at your convenience. You can seek, pause, rewind, or revisit this page anytime.
          </p>
        </div>

        {/* Privacy & Telemetry Disclosure Banner */}
        <div className="bg-slate-900/60 border border-slate-800/80 rounded-2xl p-5 backdrop-blur-sm">
          <div className="flex items-start gap-3.5">
            <Info className="w-5 h-5 text-blue-400 mt-0.5 shrink-0" />
            <div className="text-xs sm:text-sm text-slate-300 space-y-2 leading-relaxed">
              <p className="font-semibold text-slate-200">Notice on Privacy & Analytics Collection</p>
              <p className="text-slate-400">
                This research site measures aggregate and session-level listening behavior (play duration, pauses, seeking, and section rewinds). A privacy-preserving first-party cookie is used to associate returning sessions from this browser. No microphone, webcam, or third-party tracking is used.
              </p>
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-slate-500 font-mono">
                  Visitor ID: {visitorId.slice(0, 10)}... • {isNewVisitor ? "First visit" : "Returning visitor"}
                </span>
                <span className="inline-flex items-center gap-1 text-xs text-emerald-400 font-medium">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Telemetry Active
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Three Audio Recordings */}
        <div className="space-y-6">
          {recordings.map((rec) => (
            <AudioPlayer
              key={rec.id}
              id={rec.id}
              title={rec.title}
              description={rec.description}
              durationSeconds={rec.durationSeconds}
              streamUrl={`/api/audio/${rec.id}/stream?token=${rec.streamToken}`}
              orderNumber={rec.displayOrder}
              isActive={activeAudioId === rec.id}
              onActivated={handleAudioActivated}
              recordEvent={recordEvent}
              activeAudioIdRef={activeAudioIdRef}
              lastPositionRef={lastPositionRef}
              playbackRateRef={playbackRateRef}
              hasFirstPlayedRef={hasFirstPlayedRef}
            />
          ))}
        </div>

        {/* Footer */}
        <div className="text-center pt-8 border-t border-slate-900 text-xs text-slate-500">
          <p>Confidential listening session. Audio distribution is restricted.</p>
        </div>
      </div>
    </div>
  );
}

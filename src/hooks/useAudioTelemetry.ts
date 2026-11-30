"use client";

import { useEffect, useRef, useCallback } from "react";
import { EventType, TelemetryEventPayload } from "@/lib/telemetry-types";

interface UseAudioTelemetryProps {
  visitorId: string;
  sessionId: string;
}

export function useAudioTelemetry({ visitorId, sessionId }: UseAudioTelemetryProps) {
  const queueRef = useRef<TelemetryEventPayload[]>([]);
  const sequenceRef = useRef<number>(0);
  const isFlushingRef = useRef<boolean>(false);
  const activeAudioIdRef = useRef<string | null>(null);
  const lastPositionRef = useRef<Record<string, number>>({});
  const playbackRateRef = useRef<Record<string, number>>({});
  const hasFirstPlayedRef = useRef<Record<string, boolean>>({});

  const flushQueue = useCallback(async (isExit = false) => {
    if (queueRef.current.length === 0) return;
    const batch = [...queueRef.current];
    queueRef.current = [];

    const payloadString = JSON.stringify({ events: batch });

    if (isExit && typeof navigator !== "undefined" && navigator.sendBeacon) {
      try {
        const blob = new Blob([payloadString], { type: "application/json" });
        const success = navigator.sendBeacon("/api/telemetry/events", blob);
        if (success) return;
      } catch {
        // Fallback to fetch keepalive
      }
    }

    try {
      isFlushingRef.current = true;
      const res = await fetch("/api/telemetry/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payloadString,
        keepalive: isExit,
      });

      if (!res.ok) {
        // Re-queue events if network failure and not exiting
        if (!isExit) {
          queueRef.current = [...batch, ...queueRef.current];
        }
      }
    } catch {
      if (!isExit) {
        queueRef.current = [...batch, ...queueRef.current];
      }
    } finally {
      isFlushingRef.current = false;
    }
  }, []);

  const recordEvent = useCallback(
    (
      eventType: EventType,
      audioId: string,
      details?: {
        positionBefore?: number;
        positionAfter?: number;
        playbackRate?: number;
        metadata?: Record<string, unknown>;
      }
    ) => {
      sequenceRef.current += 1;
      const event: TelemetryEventPayload = {
        eventId: crypto.randomUUID(),
        visitorId,
        sessionId,
        audioId,
        eventType,
        eventTimestamp: new Date().toISOString(),
        positionBefore: details?.positionBefore,
        positionAfter: details?.positionAfter,
        playbackRate: details?.playbackRate ?? playbackRateRef.current[audioId] ?? 1.0,
        sequenceNumber: sequenceRef.current,
        metadata: details?.metadata,
      };

      queueRef.current.push(event);

      // Immediately flush high-priority events
      if (
        eventType === "first_play" ||
        eventType === "pause" ||
        eventType === "ended" ||
        eventType === "seeked"
      ) {
        flushQueue();
      }
    },
    [visitorId, sessionId, flushQueue]
  );

  // Periodic flush every 3 seconds for batched telemetry
  useEffect(() => {
    const interval = setInterval(() => {
      if (queueRef.current.length > 0 && !isFlushingRef.current) {
        flushQueue();
      }
    }, 3000);
    return () => clearInterval(interval);
  }, [flushQueue]);

  // Page unload and visibility change listeners
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        if (activeAudioIdRef.current) {
          const currentAudio = activeAudioIdRef.current;
          const pos = lastPositionRef.current[currentAudio] ?? 0;
          recordEvent("heartbeat", currentAudio, {
            positionBefore: pos,
            positionAfter: pos,
            metadata: { visibility: "hidden" },
          });
        }
        flushQueue(true);
      }
    };

    const handleBeforeUnload = () => {
      if (activeAudioIdRef.current) {
        const currentAudio = activeAudioIdRef.current;
        const pos = lastPositionRef.current[currentAudio] ?? 0;
        recordEvent("exit", currentAudio, {
          positionBefore: pos,
          positionAfter: pos,
          metadata: { exitType: "beforeunload" },
        });
      }
      flushQueue(true);
    };

    window.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("beforeunload", handleBeforeUnload);

    return () => {
      window.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [recordEvent, flushQueue]);

  return {
    recordEvent,
    activeAudioIdRef,
    lastPositionRef,
    playbackRateRef,
    hasFirstPlayedRef,
    flushQueue,
  };
}

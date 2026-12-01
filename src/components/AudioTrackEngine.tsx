"use client";

import React, { useRef, useEffect, useImperativeHandle, forwardRef, useState } from "react";
import { EventType } from "@/lib/telemetry-types";

export interface TrackState {
  id: string;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playbackRate: number;
  volume: number;
  isMuted: boolean;
}

export interface AudioTrackEngineHandle {
  play: () => Promise<void>;
  pause: () => void;
  togglePlay: () => Promise<void>;
  startSeek: () => void;
  previewSeek: (time: number) => void;
  commitSeek: (time: number) => void;
  jumpSeconds: (offset: number) => void;
  setRate: (rate: number) => void;
  setVolume: (vol: number) => void;
  toggleMute: () => void;
}

interface AudioTrackEngineProps {
  id: string;
  streamUrl: string;
  initialDuration: number;
  isActive: boolean;
  onActivated: (id: string) => void;
  onStateChange: (id: string, state: TrackState) => void;
  recordEvent: (
    eventType: EventType,
    audioId: string,
    details?: {
      positionBefore?: number;
      positionAfter?: number;
      playbackRate?: number;
      metadata?: Record<string, unknown>;
    }
  ) => void;
  activeAudioIdRef: React.MutableRefObject<string | null>;
  lastPositionRef: React.MutableRefObject<Record<string, number>>;
  playbackRateRef: React.MutableRefObject<Record<string, number>>;
  hasFirstPlayedRef: React.MutableRefObject<Record<string, boolean>>;
}

export const AudioTrackEngine = forwardRef<AudioTrackEngineHandle, AudioTrackEngineProps>(
  function AudioTrackEngine(
    {
      id,
      streamUrl,
      initialDuration,
      isActive,
      onActivated,
      onStateChange,
      recordEvent,
      activeAudioIdRef,
      lastPositionRef,
      playbackRateRef,
      hasFirstPlayedRef,
    },
    ref
  ) {
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [currentTime, setCurrentTime] = useState(0);
    const [duration, setDuration] = useState(initialDuration);
    const [playbackRate, setPlaybackRate] = useState(1.0);
    const [volume, setVolume] = useState(1.0);
    const [isMuted, setIsMuted] = useState(false);

    const isSeekingRef = useRef(false);
    const preSeekPosRef = useRef(0);
    const lastReportedPosRef = useRef(0);
    const heartbeatTimerRef = useRef<NodeJS.Timeout | null>(null);

    // Sync state upward
    useEffect(() => {
      onStateChange(id, {
        id,
        isPlaying,
        currentTime,
        duration,
        playbackRate,
        volume,
        isMuted,
      });
    }, [id, isPlaying, currentTime, duration, playbackRate, volume, isMuted, onStateChange]);

    // Pause if another track becomes active
    useEffect(() => {
      if (!isActive && isPlaying && audioRef.current) {
        audioRef.current.pause();
        setIsPlaying(false);
      }
    }, [isActive, isPlaying]);

    useEffect(() => {
      playbackRateRef.current[id] = playbackRate;
    }, [id, playbackRate, playbackRateRef]);

    // 5-second heartbeat while actively playing
    useEffect(() => {
      if (isPlaying) {
        heartbeatTimerRef.current = setInterval(() => {
          if (audioRef.current && !isSeekingRef.current) {
            const pos = audioRef.current.currentTime;
            const prevPos = lastReportedPosRef.current;
            lastPositionRef.current[id] = pos;
            lastReportedPosRef.current = pos;

            recordEvent("heartbeat", id, {
              positionBefore: prevPos,
              positionAfter: pos,
              playbackRate,
            });
          }
        }, 5000);
      } else if (heartbeatTimerRef.current) {
        clearInterval(heartbeatTimerRef.current);
        heartbeatTimerRef.current = null;
      }

      return () => {
        if (heartbeatTimerRef.current) {
          clearInterval(heartbeatTimerRef.current);
          heartbeatTimerRef.current = null;
        }
      };
    }, [isPlaying, id, playbackRate, recordEvent, lastPositionRef]);

    useImperativeHandle(ref, () => ({
      async play() {
        if (!audioRef.current) return;
        onActivated(id);
        activeAudioIdRef.current = id;
        try {
          await audioRef.current.play();
        } catch (err) {
          console.error("Playback failed to start:", err);
        }
      },
      pause() {
        audioRef.current?.pause();
      },
      async togglePlay() {
        if (!audioRef.current) return;
        if (isPlaying) {
          audioRef.current.pause();
        } else {
          onActivated(id);
          activeAudioIdRef.current = id;
          try {
            await audioRef.current.play();
          } catch (err) {
            console.error("Playback failed to start:", err);
          }
        }
      },
      startSeek() {
        if (!audioRef.current) return;
        isSeekingRef.current = true;
        const fromPos = audioRef.current.currentTime;
        preSeekPosRef.current = fromPos;

        // Flush any unrecorded playback segment prior to seek
        if (isPlaying && fromPos > lastReportedPosRef.current + 0.2) {
          recordEvent("heartbeat", id, {
            positionBefore: lastReportedPosRef.current,
            positionAfter: fromPos,
            playbackRate,
          });
          lastReportedPosRef.current = fromPos;
        }

        recordEvent("seeking", id, {
          positionBefore: fromPos,
          positionAfter: fromPos,
          playbackRate,
        });
      },
      previewSeek(time: number) {
        setCurrentTime(time);
      },
      commitSeek(targetTime: number) {
        if (!audioRef.current) return;
        const clamped = Math.max(0, Math.min(duration, targetTime));
        audioRef.current.currentTime = clamped;
        setCurrentTime(clamped);
        isSeekingRef.current = false;

        const fromPos = preSeekPosRef.current;
        const toPos = clamped;
        const delta = toPos - fromPos;
        const direction = delta < 0 ? "rewind" : "skip_forward";

        lastPositionRef.current[id] = toPos;
        lastReportedPosRef.current = toPos;

        recordEvent("seeked", id, {
          positionBefore: fromPos,
          positionAfter: toPos,
          playbackRate,
          metadata: {
            direction,
            seekDeltaSeconds: Math.abs(delta),
          },
        });
      },
      jumpSeconds(offset: number) {
        if (!audioRef.current) return;
        const fromPos = audioRef.current.currentTime;

        if (isPlaying && fromPos > lastReportedPosRef.current + 0.2) {
          recordEvent("heartbeat", id, {
            positionBefore: lastReportedPosRef.current,
            positionAfter: fromPos,
            playbackRate,
          });
        }

        const toPos = Math.max(0, Math.min(duration, fromPos + offset));
        audioRef.current.currentTime = toPos;
        setCurrentTime(toPos);
        lastPositionRef.current[id] = toPos;
        lastReportedPosRef.current = toPos;

        const direction = offset < 0 ? "rewind" : "skip_forward";
        recordEvent("seeked", id, {
          positionBefore: fromPos,
          positionAfter: toPos,
          playbackRate,
          metadata: {
            direction,
            seekDeltaSeconds: Math.abs(toPos - fromPos),
            quickButton: true,
          },
        });
      },
      setRate(newRate: number) {
        setPlaybackRate(newRate);
        if (audioRef.current) {
          audioRef.current.playbackRate = newRate;
        }
        playbackRateRef.current[id] = newRate;
        const pos = audioRef.current ? audioRef.current.currentTime : currentTime;
        recordEvent("ratechange", id, {
          positionBefore: pos,
          positionAfter: pos,
          playbackRate: newRate,
        });
      },
      setVolume(val: number) {
        setVolume(val);
        if (audioRef.current) {
          audioRef.current.volume = val;
          if (val === 0) {
            audioRef.current.muted = true;
            setIsMuted(true);
          } else if (isMuted) {
            audioRef.current.muted = false;
            setIsMuted(false);
          }
        }
      },
      toggleMute() {
        if (!audioRef.current) return;
        const nextMute = !isMuted;
        audioRef.current.muted = nextMute;
        setIsMuted(nextMute);
      },
    }));

    const onPlayEvent = () => {
      setIsPlaying(true);
      activeAudioIdRef.current = id;
      const pos = audioRef.current ? audioRef.current.currentTime : 0;
      lastPositionRef.current[id] = pos;
      lastReportedPosRef.current = pos;

      if (!hasFirstPlayedRef.current[id]) {
        hasFirstPlayedRef.current[id] = true;
        recordEvent("first_play", id, {
          positionBefore: 0,
          positionAfter: pos,
          playbackRate,
        });
      } else {
        recordEvent("play", id, {
          positionBefore: pos,
          positionAfter: pos,
          playbackRate,
        });
      }
    };

    const onPauseEvent = () => {
      setIsPlaying(false);
      if (activeAudioIdRef.current === id) {
        activeAudioIdRef.current = null;
      }
      const pos = audioRef.current ? audioRef.current.currentTime : 0;
      const prevPos = lastReportedPosRef.current;
      lastPositionRef.current[id] = pos;
      lastReportedPosRef.current = pos;

      recordEvent("pause", id, {
        positionBefore: prevPos,
        positionAfter: pos,
        playbackRate,
      });
    };

    const onTimeUpdate = () => {
      if (!isSeekingRef.current && audioRef.current) {
        const cur = audioRef.current.currentTime;
        setCurrentTime(cur);
        lastPositionRef.current[id] = cur;
      }
    };

    const onLoadedMetadata = () => {
      if (audioRef.current && audioRef.current.duration && !isNaN(audioRef.current.duration)) {
        setDuration(audioRef.current.duration);
      }
    };

    const onEndedEvent = () => {
      setIsPlaying(false);
      if (activeAudioIdRef.current === id) {
        activeAudioIdRef.current = null;
      }
      const endPos = audioRef.current ? audioRef.current.currentTime : duration;
      const prevPos = lastReportedPosRef.current;
      lastPositionRef.current[id] = endPos;
      lastReportedPosRef.current = endPos;

      recordEvent("ended", id, {
        positionBefore: prevPos,
        positionAfter: endPos,
        playbackRate,
      });
    };

    return (
      <audio
        ref={audioRef}
        src={streamUrl}
        preload="metadata"
        onPlay={onPlayEvent}
        onPause={onPauseEvent}
        onTimeUpdate={onTimeUpdate}
        onLoadedMetadata={onLoadedMetadata}
        onEnded={onEndedEvent}
      />
    );
  }
);

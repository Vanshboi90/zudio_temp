"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { Play, Pause, RotateCcw, RotateCw, Volume2, VolumeX, Gauge } from "lucide-react";
import { EventType } from "@/lib/telemetry-types";

interface AudioPlayerProps {
  id: string;
  title: string;
  description?: string | null;
  durationSeconds: number;
  streamUrl: string;
  orderNumber: number;
  isActive: boolean;
  onActivated: (id: string) => void;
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

function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export function AudioPlayer({
  id,
  title,
  description,
  durationSeconds,
  streamUrl,
  orderNumber,
  isActive,
  onActivated,
  recordEvent,
  activeAudioIdRef,
  lastPositionRef,
  playbackRateRef,
  hasFirstPlayedRef,
}: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [volume, setVolume] = useState<number>(1.0);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [duration, setDuration] = useState<number>(durationSeconds);
  const [isSeeking, setIsSeeking] = useState<boolean>(false);

  const preSeekPosRef = useRef<number>(0);
  const heartbeatTimerRef = useRef<NodeJS.Timeout | null>(null);

  // If another player was activated, pause this one
  useEffect(() => {
    if (!isActive && isPlaying && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
  }, [isActive, isPlaying]);

  // Keep track of rate and positions in shared refs
  useEffect(() => {
    playbackRateRef.current[id] = playbackRate;
  }, [id, playbackRate, playbackRateRef]);

  // Heartbeat interval while playing
  useEffect(() => {
    if (isPlaying) {
      heartbeatTimerRef.current = setInterval(() => {
        if (audioRef.current) {
          const pos = audioRef.current.currentTime;
          lastPositionRef.current[id] = pos;
          recordEvent("heartbeat", id, {
            positionBefore: pos,
            positionAfter: pos,
            playbackRate,
          });
        }
      }, 5000);
    } else {
      if (heartbeatTimerRef.current) {
        clearInterval(heartbeatTimerRef.current);
        heartbeatTimerRef.current = null;
      }
    }

    return () => {
      if (heartbeatTimerRef.current) {
        clearInterval(heartbeatTimerRef.current);
        heartbeatTimerRef.current = null;
      }
    };
  }, [isPlaying, id, playbackRate, recordEvent, lastPositionRef]);

  const handlePlayPause = async () => {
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
  };

  const onPlayEvent = () => {
    setIsPlaying(true);
    activeAudioIdRef.current = id;
    const pos = audioRef.current ? audioRef.current.currentTime : 0;
    lastPositionRef.current[id] = pos;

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
    lastPositionRef.current[id] = pos;
    recordEvent("pause", id, {
      positionBefore: pos,
      positionAfter: pos,
      playbackRate,
    });
  };

  const onTimeUpdate = () => {
    if (!isSeeking && audioRef.current) {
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
    lastPositionRef.current[id] = endPos;
    recordEvent("ended", id, {
      positionBefore: endPos,
      positionAfter: endPos,
      playbackRate,
    });
  };

  const handleSeekStart = () => {
    if (!audioRef.current) return;
    setIsSeeking(true);
    preSeekPosRef.current = audioRef.current.currentTime;
    recordEvent("seeking", id, {
      positionBefore: preSeekPosRef.current,
      positionAfter: preSeekPosRef.current,
      playbackRate,
    });
  };

  const handleSeekChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setCurrentTime(val);
  };

  const handleSeekEnd = (e: React.MouseEvent<HTMLInputElement> | React.TouchEvent<HTMLInputElement>) => {
    if (!audioRef.current) return;
    const target = e.currentTarget as HTMLInputElement;
    const targetTime = parseFloat(target.value);
    audioRef.current.currentTime = targetTime;
    setCurrentTime(targetTime);
    setIsSeeking(false);

    const fromPos = preSeekPosRef.current;
    const toPos = targetTime;
    const delta = toPos - fromPos;
    const direction = delta < 0 ? "rewind" : "skip_forward";

    lastPositionRef.current[id] = toPos;
    recordEvent("seeked", id, {
      positionBefore: fromPos,
      positionAfter: toPos,
      playbackRate,
      metadata: {
        direction,
        seekDeltaSeconds: Math.abs(delta),
      },
    });
  };

  const jumpSeconds = useCallback(
    (offset: number) => {
      if (!audioRef.current) return;
      const fromPos = audioRef.current.currentTime;
      const toPos = Math.max(0, Math.min(duration, fromPos + offset));
      audioRef.current.currentTime = toPos;
      setCurrentTime(toPos);
      lastPositionRef.current[id] = toPos;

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
    [duration, id, playbackRate, recordEvent, lastPositionRef]
  );

  const handleRateChange = (newRate: number) => {
    setPlaybackRate(newRate);
    if (audioRef.current) {
      audioRef.current.playbackRate = newRate;
    }
    playbackRateRef.current[id] = newRate;
    recordEvent("ratechange", id, {
      positionBefore: currentTime,
      positionAfter: currentTime,
      playbackRate: newRate,
    });
  };

  const toggleMute = () => {
    if (!audioRef.current) return;
    const nextMute = !isMuted;
    audioRef.current.muted = nextMute;
    setIsMuted(nextMute);
  };

  const handleVolumeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setVolume(val);
    if (audioRef.current) {
      audioRef.current.volume = val;
      if (val === 0) setIsMuted(true);
      else if (isMuted) setIsMuted(false);
    }
  };

  const progressPercent = duration > 0 ? (currentTime / duration) * 100 : 0;

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      className={`border rounded-2xl p-6 transition-all duration-300 ${
        isActive
          ? "border-blue-500 bg-slate-900/90 shadow-lg shadow-blue-500/10 ring-1 ring-blue-500/20"
          : "border-slate-800 bg-slate-900/40 hover:border-slate-700"
      }`}
    >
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

      {/* Header */}
      <div className="flex items-start justify-between gap-4 mb-4">
        <div>
          <span className="inline-block text-xs font-semibold uppercase tracking-wider text-blue-400 bg-blue-950/60 px-2.5 py-1 rounded-full border border-blue-800/40 mb-2">
            Recording {orderNumber}
          </span>
          <h3 className="text-xl font-bold text-white tracking-tight">{title}</h3>
          {description && <p className="text-sm text-slate-400 mt-1">{description}</p>}
        </div>
        <div className="text-right">
          <span className="text-xs font-mono text-slate-400 bg-slate-800/80 px-2.5 py-1 rounded-md border border-slate-700/50">
            {formatTime(duration)}
          </span>
        </div>
      </div>

      {/* Seek Progress Bar */}
      <div className="space-y-1 mb-5">
        <div className="relative w-full flex items-center group">
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.1}
            value={currentTime}
            onMouseDown={handleSeekStart}
            onTouchStart={handleSeekStart}
            onChange={handleSeekChange}
            onMouseUp={handleSeekEnd}
            onTouchEnd={handleSeekEnd}
            aria-label={`Seek timeline for ${title}`}
            className="w-full h-2 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500 transition-all focus:outline-none"
            style={{
              background: `linear-gradient(to right, #3b82f6 ${progressPercent}%, #1e293b ${progressPercent}%)`,
            }}
          />
        </div>
        <div className="flex justify-between text-xs font-mono text-slate-400 select-none">
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        {/* Playback Controls */}
        <div className="flex items-center gap-2">
          {/* Rewind 10s */}
          <button
            onClick={() => jumpSeconds(-10)}
            aria-label="Rewind 10 seconds"
            className="p-2.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition active:scale-95"
            title="Rewind 10 seconds"
          >
            <RotateCcw className="w-5 h-5" />
          </button>

          {/* Main Play/Pause */}
          <button
            onClick={handlePlayPause}
            aria-label={isPlaying ? "Pause" : "Play"}
            className="p-4 rounded-full bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-600/30 transition transform active:scale-95 focus:outline-none focus:ring-2 focus:ring-blue-400"
          >
            {isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current ml-0.5" />}
          </button>

          {/* Forward 10s */}
          <button
            onClick={() => jumpSeconds(10)}
            aria-label="Skip forward 10 seconds"
            className="p-2.5 rounded-full text-slate-400 hover:text-white hover:bg-slate-800 transition active:scale-95"
            title="Skip forward 10 seconds"
          >
            <RotateCw className="w-5 h-5" />
          </button>
        </div>

        {/* Speed & Volume */}
        <div className="flex items-center gap-4">
          {/* Speed Selector */}
          <div className="flex items-center gap-1 bg-slate-800/80 px-2 py-1 rounded-lg border border-slate-700/60">
            <Gauge className="w-4 h-4 text-slate-400 ml-1" />
            {[0.75, 1, 1.25, 1.5, 2].map((rate) => (
              <button
                key={rate}
                onClick={() => handleRateChange(rate)}
                className={`text-xs px-2 py-1 rounded font-medium transition ${
                  playbackRate === rate
                    ? "bg-blue-600 text-white shadow-sm"
                    : "text-slate-400 hover:text-slate-200 hover:bg-slate-700/50"
                }`}
              >
                {rate}x
              </button>
            ))}
          </div>

          {/* Volume Control */}
          <div className="hidden sm:flex items-center gap-2">
            <button
              onClick={toggleMute}
              className="text-slate-400 hover:text-white p-1 transition"
              aria-label={isMuted ? "Unmute" : "Mute"}
            >
              {isMuted || volume === 0 ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={isMuted ? 0 : volume}
              onChange={handleVolumeChange}
              aria-label="Volume slider"
              className="w-16 h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

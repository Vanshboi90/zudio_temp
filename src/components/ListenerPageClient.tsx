"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { AudioCatalogItem } from "@/lib/telemetry-types";
import { useAudioTelemetry } from "@/hooks/useAudioTelemetry";
import { AudioTrackEngine, AudioTrackEngineHandle, TrackState } from "./AudioTrackEngine";
import {
  Search,
  HelpCircle,
  Settings,
  LayoutGrid,
  LayoutList,
  Info,
  Home,
  HardDrive,
  Users,
  Clock,
  Star,
  Trash2,
  Cloud,
  Play,
  Pause,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  MoreVertical,
  ChevronRight,
  ChevronLeft,
  ArrowLeft,
  X,
  Check,
  ShieldCheck,
  SlidersHorizontal,
  Folder,
  Music,
  Maximize2,
  Menu,
} from "lucide-react";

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

function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function formatDateLabel(isoDate: string): string {
  try {
    return new Date(isoDate).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return "Nov 30, 2026";
  }
}

/** Official Google Drive triangle emblem */
function GoogleDriveLogo() {
  return (
    <svg viewBox="0 0 87.3 78" className="w-8 h-8 shrink-0" aria-hidden="true">
      <path
        d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z"
        fill="#0066da"
      />
      <path
        d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z"
        fill="#00ac47"
      />
      <path
        d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z"
        fill="#ea4335"
      />
      <path
        d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z"
        fill="#00832d"
      />
      <path
        d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z"
        fill="#2684fc"
      />
      <path
        d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z"
        fill="#ffba00"
      />
    </svg>
  );
}

/** Drive-style Red Audio File Badge */
function DriveAudioIcon({ size = "sm" }: { size?: "sm" | "md" | "lg" }) {
  const boxClass =
    size === "lg"
      ? "w-14 h-14 rounded-2xl"
      : size === "md"
      ? "w-7 h-7 rounded-md"
      : "w-5 h-5 rounded";
  const iconClass =
    size === "lg" ? "w-7 h-7" : size === "md" ? "w-4 h-4" : "w-3.5 h-3.5";

  return (
    <div
      className={`${boxClass} bg-[#D93025] text-white flex items-center justify-center shrink-0 shadow-xs`}
    >
      <Music className={iconClass} />
    </div>
  );
}

/** Static/Animated Audio Waveform Graphic for Drive Card Thumbnail */
function WaveformVisual({ isPlaying, dark = false }: { isPlaying: boolean; dark?: boolean }) {
  const bars = [28, 48, 72, 40, 86, 62, 95, 52, 78, 36, 68, 88, 44, 60, 32, 54, 74, 42];
  return (
    <div className="flex items-center justify-center gap-1 h-14 px-3" aria-hidden="true">
      {bars.map((height, idx) => (
        <span
          key={idx}
          className={`w-1.5 rounded-full transition-all duration-300 ${
            isPlaying
              ? dark
                ? "bg-[#8AB4F8] animate-pulse"
                : "bg-[#1A73E8] animate-pulse"
              : dark
              ? "bg-slate-600"
              : "bg-[#C4C7C5]"
          }`}
          style={{
            height: `${isPlaying ? Math.max(20, (height + ((idx * 17) % 30)) % 100) : height}%`,
            animationDelay: `${idx * 65}ms`,
          }}
        />
      ))}
    </div>
  );
}

type NavSection = "shared" | "home" | "recent" | "starred" | "trash";

export function ListenerPageClient({
  visitorId,
  sessionId,
  isNewVisitor,
  recipientLabel,
  recordings,
}: ListenerPageClientProps) {
  const [activeAudioId, setActiveAudioId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(recordings[0]?.id ?? null);
  const [previewAudioId, setPreviewAudioId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [navSection, setNavSection] = useState<NavSection>("shared");
  const [searchQuery, setSearchQuery] = useState("");
  const [showDetailsPanel, setShowDetailsPanel] = useState(false);
  const [showPrivacyModal, setShowPrivacyModal] = useState(false);
  const [showMobileSidebar, setShowMobileSidebar] = useState(false);
  const [starredIds, setStarredIds] = useState<Record<string, boolean>>({});
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const [trackStates, setTrackStates] = useState<Record<string, TrackState>>(() => {
    const initial: Record<string, TrackState> = {};
    for (const rec of recordings) {
      initial[rec.id] = {
        id: rec.id,
        isPlaying: false,
        currentTime: 0,
        duration: rec.durationSeconds,
        playbackRate: 1.0,
        volume: 1.0,
        isMuted: false,
      };
    }
    return initial;
  });

  const engineRefs = useRef<Record<string, AudioTrackEngineHandle | null>>({});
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

        try {
          const navAny = navigator as unknown as {
            userAgentData?: {
              getHighEntropyValues?: (
                hints: string[]
              ) => Promise<{ model?: string; platformVersion?: string }>;
            };
          };
          if (navAny.userAgentData?.getHighEntropyValues) {
            const hints = await navAny.userAgentData.getHighEntropyValues([
              "model",
              "platformVersion",
            ]);
            if (hints.model) detectedModel = hints.model;
          }
        } catch {
          // Ignore
        }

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

        const gpu = getGpuRenderer();
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        const resolution = `${window.screen.width}x${window.screen.height} (@${
          window.devicePixelRatio || 1
        }x)`;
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

  const handleTrackStateChange = useCallback((id: string, state: TrackState) => {
    setTrackStates((prev) => ({ ...prev, [id]: state }));
  }, []);

  const handleAudioActivated = useCallback((id: string) => {
    setActiveAudioId(id);
    setSelectedId(id);
  }, []);

  const openAndPlayRecording = async (id: string, shouldPlay = true) => {
    setSelectedId(id);
    setPreviewAudioId(id);
    setOpenMenuId(null);
    if (shouldPlay) {
      await engineRefs.current[id]?.play();
    }
  };

  const toggleStar = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    setStarredIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  // Close menus on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPreviewAudioId(null);
        setOpenMenuId(null);
        setShowPrivacyModal(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Filtered recordings based on Drive nav section and search bar
  const filteredRecordings = recordings.filter((rec) => {
    if (navSection === "trash") return false;
    if (navSection === "starred" && !starredIds[rec.id]) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        rec.title.toLowerCase().includes(q) ||
        (rec.description?.toLowerCase().includes(q) ?? false)
      );
    }
    return true;
  });

  const selectedRecording =
    recordings.find((r) => r.id === (previewAudioId || selectedId || activeAudioId)) ||
    recordings[0];

  const previewRecording = previewAudioId
    ? recordings.find((r) => r.id === previewAudioId) || null
    : null;
  const previewIndex = previewRecording
    ? recordings.findIndex((r) => r.id === previewRecording.id)
    : -1;

  const miniPlayerRecording =
    !previewAudioId && activeAudioId
      ? recordings.find((r) => r.id === activeAudioId) || null
      : null;

  const sectionLabelMap: Record<NavSection, string> = {
    home: "Home",
    shared: "Shared with me",
    recent: "Recent",
    starred: "Starred",
    trash: "Trash",
  };

  const avatarLetter = (recipientLabel?.trim()?.[0] || "G").toUpperCase();

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => openMenuId && setOpenMenuId(null)}
      className="min-h-screen bg-[#F8FAFD] text-[#1F1F1F] flex flex-col select-none font-sans"
    >
      {/* Persistent Audio Engines (never unmount so playback & heartbeats stay intact) */}
      <div className="hidden" aria-hidden="true">
        {recordings.map((rec) => (
          <AudioTrackEngine
            key={rec.id}
            ref={(el) => {
              engineRefs.current[rec.id] = el;
            }}
            id={rec.id}
            streamUrl={`/api/audio/${rec.id}/stream?token=${rec.streamToken}`}
            initialDuration={rec.durationSeconds}
            isActive={activeAudioId === rec.id}
            onActivated={handleAudioActivated}
            onStateChange={handleTrackStateChange}
            recordEvent={recordEvent}
            activeAudioIdRef={activeAudioIdRef}
            lastPositionRef={lastPositionRef}
            playbackRateRef={playbackRateRef}
            hasFirstPlayedRef={hasFirstPlayedRef}
          />
        ))}
      </div>

      {/* Top Google Drive Header */}
      <header className="px-3 sm:px-5 py-2.5 sm:py-0 sm:h-16 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 sm:gap-3 bg-[#F8FAFD] sticky top-0 z-30">
        {/* Left: Hamburger + Drive Logo */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 md:w-56">
          <button
            onClick={() => setShowMobileSidebar((v) => !v)}
            className="md:hidden p-2 -ml-1 rounded-full hover:bg-[#E9EEF6] text-[#444746] transition"
            aria-label="Toggle navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 cursor-default">
            <GoogleDriveLogo />
            <span className="text-xl sm:text-[22px] font-normal tracking-tight text-[#444746]">
              Drive
            </span>
          </div>
        </div>

        {/* Center: Pill Search Bar (full width second row on mobile, centered inline on sm+) */}
        <div className="order-last w-full sm:order-none sm:flex-1 sm:max-w-2xl">
          <div className="flex items-center bg-[#E9EEF6] focus-within:bg-white focus-within:shadow-md focus-within:ring-1 focus-within:ring-[#C4C7C5] rounded-full h-10 sm:h-11 px-3.5 sm:px-4 transition-all">
            <Search className="w-4 h-4 sm:w-5 sm:h-5 text-[#444746] shrink-0 mr-2.5 sm:mr-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search in Drive"
              aria-label="Search in Drive"
              className="w-full bg-transparent text-sm text-[#1F1F1F] placeholder-[#444746] focus:outline-none"
            />
            {searchQuery ? (
              <button
                onClick={() => setSearchQuery("")}
                className="p-1.5 rounded-full hover:bg-black/5 text-[#444746]"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <button
                onClick={() => setShowDetailsPanel((v) => !v)}
                className="p-1.5 rounded-full hover:bg-black/5 text-[#444746]"
                title="Search options & file info"
                aria-label="Search options"
              >
                <SlidersHorizontal className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Right: Drive Utility Icons */}
        <div className="flex items-center gap-1 sm:gap-1.5">
          <button
            onClick={() => setShowPrivacyModal(true)}
            className="p-2 sm:p-2.5 rounded-full hover:bg-[#E9EEF6] text-[#444746] transition"
            title="Privacy & Notice"
            aria-label="Privacy & Notice"
          >
            <HelpCircle className="w-5 h-5" />
          </button>
          <button
            onClick={() => setShowDetailsPanel((v) => !v)}
            className="hidden sm:inline-flex p-2.5 rounded-full hover:bg-[#E9EEF6] text-[#444746] transition"
            title="Session details"
            aria-label="Session details"
          >
            <Settings className="w-5 h-5" />
          </button>

          {/* Google 9-dot Grid */}
          <div
            className="hidden sm:inline-flex p-2.5 rounded-full hover:bg-[#E9EEF6] text-[#444746] transition cursor-default"
            title="Shared Workspace"
          >
            <svg viewBox="0 0 24 24" className="w-5 h-5 fill-current">
              <path d="M6,8c1.1,0 2,-0.9 2,-2s-0.9,-2 -2,-2 -2,0.9 -2,2 0.9,2 2,2zM12,20c1.1,0 2,-0.9 2,-2s-0.9,-2 -2,-2 -2,0.9 -2,2 0.9,2 2,2zM6,20c1.1,0 2,-0.9 2,-2s-0.9,-2 -2,-2 -2,0.9 -2,2 0.9,2 2,2zM6,14c1.1,0 2,-0.9 2,-2s-0.9,-2 -2,-2 -2,0.9 -2,2 0.9,2 2,2zM12,14c1.1,0 2,-0.9 2,-2s-0.9,-2 -2,-2 -2,0.9 -2,2 0.9,2 2,2zM16,6c0,1.1 0.9,2 2,2s2,-0.9 2,-2 -0.9,-2 -2,-2 -2,0.9 -2,2zM12,8c1.1,0 2,-0.9 2,-2s-0.9,-2 -2,-2 -2,0.9 -2,2 0.9,2 2,2zM18,14c1.1,0 2,-0.9 2,-2s-0.9,-2 -2,-2 -2,0.9 -2,2 0.9,2 2,2zM18,20c1.1,0 2,-0.9 2,-2s-0.9,-2 -2,-2 -2,0.9 -2,2 0.9,2 2,2z" />
            </svg>
          </div>

          {/* Listener Avatar Badge */}
          <button
            onClick={() => setShowPrivacyModal(true)}
            title={recipientLabel ? `Shared with ${recipientLabel}` : "Guest Listener"}
            className="ml-0.5 sm:ml-1 w-8 h-8 rounded-full bg-[#1A73E8] text-white text-sm font-medium flex items-center justify-center shadow-xs hover:ring-4 hover:ring-[#E9EEF6] transition shrink-0"
          >
            {avatarLetter}
          </button>
        </div>
      </header>

      {/* Main Workspace Area */}
      <div className="flex-1 flex px-2 sm:px-4 pb-3 sm:pb-4 gap-3 relative overflow-hidden">
        {/* Mobile Sidebar Drawer Backdrop */}
        {showMobileSidebar && (
          <div
            onClick={() => setShowMobileSidebar(false)}
            className="fixed inset-0 z-40 bg-black/40 md:hidden"
          />
        )}

        {/* Left Navigation Sidebar */}
        <aside
          className={`${
            showMobileSidebar
              ? "fixed left-0 top-0 bottom-0 z-50 w-72 max-w-[82vw] bg-[#F8FAFD] p-3 shadow-2xl flex"
              : "hidden md:flex md:w-56 lg:w-60 shrink-0"
          } flex-col justify-between py-2 overflow-y-auto`}
        >
          <div className="space-y-1">
            {/* Mobile Drawer Header */}
            <div className="flex md:hidden items-center justify-between px-3 pb-3 mb-2 border-b border-[#E1E3E1]">
              <div className="flex items-center gap-2">
                <GoogleDriveLogo />
                <span className="text-xl font-normal text-[#444746]">Drive</span>
              </div>
              <button
                onClick={() => setShowMobileSidebar(false)}
                className="p-2 rounded-full hover:bg-[#E9EEF6] text-[#444746]"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Folder Badge replacing "+ New" to honor FR-01 (no uploads) */}
            <div className="px-3 pb-3">
              <div className="inline-flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-white shadow-sm border border-[#E1E3E1] text-sm font-medium text-[#1F1F1F]">
                <Folder className="w-5 h-5 text-[#1A73E8]" />
                <span>Shared Folder</span>
              </div>
            </div>

            {(
              [
                { id: "home", label: "Home", icon: Home },
                { id: "shared", label: "Shared with me", icon: Users },
                { id: "recent", label: "Recent", icon: Clock },
                { id: "starred", label: "Starred", icon: Star },
                { id: "trash", label: "Trash", icon: Trash2 },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = navSection === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setNavSection(item.id);
                    setShowMobileSidebar(false);
                  }}
                  className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-full text-sm font-medium transition ${
                    active
                      ? "bg-[#C2E7FF] text-[#001D35]"
                      : "text-[#444746] hover:bg-[#E9EEF6]"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}

            <div className="pt-3 mt-3 border-t border-[#E1E3E1] px-4 space-y-2.5">
              <div className="flex items-center gap-3 text-sm text-[#444746]">
                <HardDrive className="w-4 h-4 shrink-0" />
                <span>Read-only access</span>
              </div>
              <div className="flex items-center gap-3 text-sm text-[#444746]">
                <Cloud className="w-4 h-4 shrink-0" />
                <span>Storage (3 files)</span>
              </div>
              <div className="w-full h-1 bg-[#E1E3E1] rounded-full overflow-hidden">
                <div className="h-full bg-[#1A73E8] w-[12%] rounded-full" />
              </div>
              <p className="text-xs text-[#444746]">11.4 MB of 15 GB used</p>
            </div>
          </div>
        </aside>

        {/* Center White Rounded Drive Content Card */}
        <main className="flex-1 bg-white rounded-2xl border border-[#E1E3E1]/70 shadow-xs flex flex-col overflow-hidden min-w-0">
          {/* Toolbar & Breadcrumbs */}
          <div className="px-3.5 sm:px-6 pt-3.5 sm:pt-4 pb-3 flex items-center justify-between gap-2 border-b border-[#F1F3F4]">
            <div className="flex items-center gap-1 sm:gap-1.5 text-base sm:text-xl font-normal text-[#1F1F1F] min-w-0">
              <button
                onClick={() => setNavSection("shared")}
                className="px-1.5 sm:px-2 py-1 rounded-lg hover:bg-[#F0F4F9] transition shrink-0"
              >
                {sectionLabelMap[navSection]}
              </button>
              {navSection !== "trash" && (
                <>
                  <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 text-[#444746] shrink-0" />
                  <span className="px-2 py-1 rounded-lg bg-[#F0F4F9]/60 font-medium text-sm sm:text-lg flex items-center gap-2 min-w-0">
                    <span className="truncate">Private Audio Recordings</span>
                    {recipientLabel && (
                      <span className="hidden sm:inline-block text-xs font-medium text-[#0B57D0] bg-[#D3E3FD] px-2.5 py-0.5 rounded-full shrink-0">
                        {recipientLabel}
                      </span>
                    )}
                  </span>
                </>
              )}
            </div>

            {/* View Switcher & Details Toggle */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <div className="inline-flex items-center rounded-full border border-[#747775]/50 overflow-hidden bg-white">
                <button
                  onClick={() => setViewMode("list")}
                  aria-label="List layout"
                  title="List layout"
                  className={`flex items-center gap-1 px-2.5 sm:px-3 py-1.5 text-xs font-medium transition ${
                    viewMode === "list"
                      ? "bg-[#C2E7FF] text-[#001D35]"
                      : "text-[#444746] hover:bg-[#F0F4F9]"
                  }`}
                >
                  {viewMode === "list" && <Check className="w-3.5 h-3.5" />}
                  <LayoutList className="w-4 h-4" />
                </button>
                <div className="w-px h-5 bg-[#747775]/40" />
                <button
                  onClick={() => setViewMode("grid")}
                  aria-label="Grid layout"
                  title="Grid layout"
                  className={`flex items-center gap-1 px-2.5 sm:px-3 py-1.5 text-xs font-medium transition ${
                    viewMode === "grid"
                      ? "bg-[#C2E7FF] text-[#001D35]"
                      : "text-[#444746] hover:bg-[#F0F4F9]"
                  }`}
                >
                  {viewMode === "grid" && <Check className="w-3.5 h-3.5" />}
                  <LayoutGrid className="w-4 h-4" />
                </button>
              </div>

              <button
                onClick={() => setShowDetailsPanel((v) => !v)}
                aria-label="Toggle details panel"
                title="View details"
                className={`p-2 rounded-full transition ${
                  showDetailsPanel
                    ? "bg-[#C2E7FF] text-[#001D35]"
                    : "text-[#444746] hover:bg-[#F0F4F9]"
                }`}
              >
                <Info className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Drive Filter Chips + Privacy Notice */}
          <div className="px-3.5 sm:px-6 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white">
            <div className="flex items-center gap-2 overflow-x-auto pb-0.5 sm:pb-0">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-[#747775]/40 text-xs font-medium text-[#1F1F1F] bg-[#C2E7FF]/30 shrink-0">
                <Music className="w-3.5 h-3.5 text-[#D93025]" />
                <span>Type: Audio</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-[#747775]/40 text-xs font-medium text-[#444746] shrink-0">
                <span>People: Owner</span>
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-[#747775]/40 text-xs font-medium text-[#444746] shrink-0">
                <span>3 files • View only</span>
              </span>
              {recipientLabel && (
                <span className="sm:hidden inline-flex items-center px-2.5 py-1 rounded-lg bg-[#D3E3FD] text-[#0B57D0] text-xs font-medium shrink-0">
                  {recipientLabel}
                </span>
              )}
            </div>

            <button
              onClick={() => setShowPrivacyModal(true)}
              className="text-xs text-[#0B57D0] hover:underline font-medium inline-flex items-center gap-1 self-start sm:self-auto shrink-0"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Analytics & Cookie Notice</span>
            </button>
          </div>

          {/* Files Workspace Area */}
          <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 pb-24">
            {filteredRecordings.length === 0 ? (
              <div className="h-64 flex flex-col items-center justify-center text-center text-[#5F6368] space-y-2">
                <Folder className="w-12 h-12 text-[#C4C7C5]" />
                <p className="text-sm font-medium text-[#1F1F1F]">
                  {navSection === "trash"
                    ? "Trash is empty"
                    : navSection === "starred"
                    ? "No starred recordings"
                    : "No audio recordings match your search"}
                </p>
                {navSection !== "shared" && (
                  <button
                    onClick={() => {
                      setNavSection("shared");
                      setSearchQuery("");
                    }}
                    className="text-xs font-medium text-[#0B57D0] hover:underline"
                  >
                    Return to Shared with me
                  </button>
                )}
              </div>
            ) : viewMode === "grid" ? (
              /* GOOGLE DRIVE GRID VIEW */
              <div className="space-y-4">
                <div className="text-xs font-medium text-[#444746]">Files</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredRecordings.map((rec) => {
                    const st = trackStates[rec.id];
                    const isPlaying = st?.isPlaying ?? false;
                    const isSelected = selectedId === rec.id;
                    const current = st?.currentTime ?? 0;
                    const dur = st?.duration || rec.durationSeconds;
                    const pct = dur > 0 ? Math.min(100, (current / dur) * 100) : 0;

                    return (
                      <div
                        key={rec.id}
                        onClick={() => setSelectedId(rec.id)}
                        onDoubleClick={() => openAndPlayRecording(rec.id, true)}
                        className={`group relative rounded-xl p-3 transition-all cursor-pointer border ${
                          isSelected
                            ? "bg-[#C2E7FF]/45 border-[#0B57D0]/40"
                            : "bg-[#F0F4F9] hover:bg-[#E9EEF6] border-transparent"
                        }`}
                      >
                        {/* Card Top Row: Red Audio Icon + Filename + Menu */}
                        <div className="flex items-center justify-between gap-2 mb-2.5 px-1">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <DriveAudioIcon size="sm" />
                            <span
                              className="text-sm font-medium text-[#1F1F1F] truncate"
                              title={rec.title}
                            >
                              {rec.title}
                            </span>
                          </div>

                          <div className="relative">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenuId(openMenuId === rec.id ? null : rec.id);
                              }}
                              aria-label="File actions"
                              className="p-1.5 rounded-full hover:bg-black/10 text-[#444746] transition"
                            >
                              <MoreVertical className="w-4 h-4" />
                            </button>

                            {openMenuId === rec.id && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className="absolute right-0 top-8 w-44 bg-white rounded-lg shadow-lg border border-[#E1E3E1] py-1.5 z-20 text-xs text-[#1F1F1F]"
                              >
                                <button
                                  onClick={() => openAndPlayRecording(rec.id, true)}
                                  className="w-full px-3.5 py-2 text-left hover:bg-[#F0F4F9] flex items-center gap-2.5"
                                >
                                  <Play className="w-3.5 h-3.5 text-[#444746]" />
                                  <span>Open & Play</span>
                                </button>
                                <button
                                  onClick={(e) => {
                                    toggleStar(rec.id, e);
                                    setOpenMenuId(null);
                                  }}
                                  className="w-full px-3.5 py-2 text-left hover:bg-[#F0F4F9] flex items-center gap-2.5"
                                >
                                  <Star className="w-3.5 h-3.5 text-[#444746]" />
                                  <span>{starredIds[rec.id] ? "Remove star" : "Add to Starred"}</span>
                                </button>
                                <button
                                  onClick={() => {
                                    setSelectedId(rec.id);
                                    setShowDetailsPanel(true);
                                    setOpenMenuId(null);
                                  }}
                                  className="w-full px-3.5 py-2 text-left hover:bg-[#F0F4F9] flex items-center gap-2.5"
                                >
                                  <Info className="w-3.5 h-3.5 text-[#444746]" />
                                  <span>File information</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Center Preview Thumbnail Box */}
                        <div
                          onClick={(e) => {
                            e.stopPropagation();
                            openAndPlayRecording(rec.id, !isPlaying);
                          }}
                          className="relative bg-white rounded-lg h-36 border border-[#E1E3E1]/80 flex flex-col items-center justify-center overflow-hidden"
                        >
                          <WaveformVisual isPlaying={isPlaying} />

                          {/* Play / Pause Action Pill */}
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isPlaying) {
                                engineRefs.current[rec.id]?.pause();
                              } else {
                                openAndPlayRecording(rec.id, true);
                              }
                            }}
                            aria-label={isPlaying ? `Pause ${rec.title}` : `Play ${rec.title}`}
                            className={`mt-1 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium shadow-xs transition transform active:scale-95 ${
                              isPlaying
                                ? "bg-[#D3E3FD] text-[#041E49]"
                                : "bg-[#1A73E8] hover:bg-[#1557B0] text-white"
                            }`}
                          >
                            {isPlaying ? (
                              <>
                                <Pause className="w-3.5 h-3.5 fill-current" />
                                <span>Playing • {formatTime(current)}</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3.5 h-3.5 fill-current" />
                                <span>Play audio</span>
                              </>
                            )}
                          </button>

                          {/* Subtle progress hairline along bottom of thumbnail */}
                          {current > 0 && (
                            <div className="absolute bottom-0 left-0 right-0 h-1 bg-[#E9EEF6]">
                              <div
                                className="h-full bg-[#1A73E8] transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          )}
                        </div>

                        {/* Card Footer */}
                        <div className="mt-2.5 px-1 flex items-center justify-between text-xs text-[#444746]">
                          <span className="truncate">
                            Track {rec.displayOrder} • {formatTime(dur)}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {starredIds[rec.id] && (
                              <Star className="w-3.5 h-3.5 text-[#F4B400] fill-[#F4B400]" />
                            )}
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setPreviewAudioId(rec.id);
                              }}
                              className="text-[#0B57D0] hover:underline font-medium"
                            >
                              Preview
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* GOOGLE DRIVE LIST VIEW */
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E1E3E1] text-xs font-medium text-[#444746]">
                      <th className="py-2.5 px-3">Name</th>
                      <th className="py-2.5 px-3 hidden sm:table-cell">Owner</th>
                      <th className="py-2.5 px-3 hidden md:table-cell">Date modified</th>
                      <th className="py-2.5 px-3">Duration</th>
                      <th className="py-2.5 px-3 text-right">Playback</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1F3F4]">
                    {filteredRecordings.map((rec) => {
                      const st = trackStates[rec.id];
                      const isPlaying = st?.isPlaying ?? false;
                      const isSelected = selectedId === rec.id;
                      const current = st?.currentTime ?? 0;
                      const dur = st?.duration || rec.durationSeconds;

                      return (
                        <tr
                          key={rec.id}
                          onClick={() => setSelectedId(rec.id)}
                          onDoubleClick={() => openAndPlayRecording(rec.id, true)}
                          className={`cursor-pointer transition ${
                            isSelected ? "bg-[#C2E7FF]/40" : "hover:bg-[#F0F4F9]"
                          }`}
                        >
                          <td className="py-3 px-2.5 sm:px-3 max-w-[165px] sm:max-w-none">
                            <div className="flex items-center gap-2.5 sm:gap-3">
                              <DriveAudioIcon size="sm" />
                              <div className="min-w-0">
                                <div className="font-medium text-[#1F1F1F] truncate flex items-center gap-1.5">
                                  <span className="truncate">{rec.title}</span>
                                  {starredIds[rec.id] && (
                                    <Star className="w-3.5 h-3.5 text-[#F4B400] fill-[#F4B400] shrink-0" />
                                  )}
                                </div>
                                {rec.description && (
                                  <div className="text-xs text-[#5F6368] truncate">
                                    {rec.description}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-xs text-[#444746] hidden sm:table-cell">
                            <div className="flex items-center gap-2">
                              <span className="w-6 h-6 rounded-full bg-[#E9EEF6] text-[#444746] text-[11px] font-medium flex items-center justify-center">
                                O
                              </span>
                              <span>Owner</span>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-xs text-[#444746] hidden md:table-cell">
                            {formatDateLabel(rec.createdAt)}
                          </td>
                          <td className="py-3 px-3 text-xs font-mono text-[#444746]">
                            {isPlaying || current > 0
                              ? `${formatTime(current)} / ${formatTime(dur)}`
                              : formatTime(dur)}
                          </td>
                          <td className="py-3 px-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (isPlaying) engineRefs.current[rec.id]?.pause();
                                  else openAndPlayRecording(rec.id, true);
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-medium transition"
                              >
                                {isPlaying ? (
                                  <>
                                    <Pause className="w-3.5 h-3.5 fill-current" />
                                    <span>Pause</span>
                                  </>
                                ) : (
                                  <>
                                    <Play className="w-3.5 h-3.5 fill-current" />
                                    <span>Play</span>
                                  </>
                                )}
                              </button>
                              <button
                                onClick={(e) => toggleStar(rec.id, e)}
                                aria-label="Toggle star"
                                className="p-1.5 rounded-full hover:bg-black/5 text-[#444746]"
                              >
                                <Star
                                  className={`w-4 h-4 ${
                                    starredIds[rec.id] ? "text-[#F4B400] fill-[#F4B400]" : ""
                                  }`}
                                />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </main>

        {/* Right Details Panel Backdrop on Mobile/Tablet */}
        {showDetailsPanel && selectedRecording && (
          <div
            onClick={() => setShowDetailsPanel(false)}
            className="fixed inset-0 z-40 bg-black/35 lg:hidden"
          />
        )}

        {/* Right Details Panel (toggled by (i) button like Google Drive) */}
        {showDetailsPanel && selectedRecording && (
          <aside className="fixed inset-y-0 right-0 z-50 w-80 max-w-[85vw] lg:static lg:w-72 bg-white lg:rounded-2xl border-l lg:border border-[#E1E3E1]/70 shadow-2xl lg:shadow-xs flex flex-col overflow-hidden shrink-0">
            <div className="px-4 py-4 border-b border-[#F1F3F4] flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <DriveAudioIcon size="sm" />
                <span className="text-sm font-medium text-[#1F1F1F] truncate">
                  {selectedRecording.title}
                </span>
              </div>
              <button
                onClick={() => setShowDetailsPanel(false)}
                className="p-1.5 rounded-full hover:bg-[#F0F4F9] text-[#444746]"
                aria-label="Close details panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-5 overflow-y-auto text-xs">
              <div className="bg-[#F8FAFD] rounded-xl p-4 flex flex-col items-center justify-center border border-[#E1E3E1]/60">
                <DriveAudioIcon size="lg" />
                <p className="mt-3 font-medium text-[#1F1F1F] text-center">
                  {selectedRecording.title}
                </p>
                <button
                  onClick={() => openAndPlayRecording(selectedRecording.id, true)}
                  className="mt-3 px-4 py-1.5 rounded-full bg-[#1A73E8] text-white font-medium hover:bg-[#1557B0] transition"
                >
                  Open audio player
                </button>
              </div>

              <div className="space-y-3">
                <h4 className="font-medium text-sm text-[#1F1F1F]">File details</h4>
                <div>
                  <span className="text-[#5F6368] block">Type</span>
                  <span className="text-[#1F1F1F] font-medium">Audio Recording (Stream)</span>
                </div>
                <div>
                  <span className="text-[#5F6368] block">Duration</span>
                  <span className="text-[#1F1F1F] font-medium font-mono">
                    {formatTime(selectedRecording.durationSeconds)}
                  </span>
                </div>
                <div>
                  <span className="text-[#5F6368] block">Location</span>
                  <span className="text-[#1F1F1F] font-medium">Shared with me</span>
                </div>
                <div>
                  <span className="text-[#5F6368] block">Owner</span>
                  <span className="text-[#1F1F1F] font-medium">Private Research Host</span>
                </div>
                {selectedRecording.description && (
                  <div>
                    <span className="text-[#5F6368] block">Description</span>
                    <span className="text-[#1F1F1F]">{selectedRecording.description}</span>
                  </div>
                )}
              </div>

              <div className="pt-4 border-t border-[#F1F3F4] space-y-2">
                <h4 className="font-medium text-sm text-[#1F1F1F] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#137333]" />
                  <span>Session & Privacy</span>
                </h4>
                <p className="text-[#5F6368] leading-relaxed">
                  Listening coverage, pauses, seeks, and session browser ID are recorded for private
                  research.
                </p>
                <div className="p-2.5 rounded-lg bg-[#F8FAFD] border border-[#E1E3E1] font-mono text-[11px] text-[#444746] space-y-1">
                  <div>Visitor: {visitorId.slice(0, 12)}...</div>
                  <div>Status: {isNewVisitor ? "First visit" : "Returning browser"}</div>
                </div>
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Sticky Mini-Player Dock (when playing outside the dark preview modal) */}
      {miniPlayerRecording && (
        <div className="fixed bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 z-30 w-[calc(100%-1rem)] sm:w-[calc(100%-1.5rem)] max-w-3xl bg-[#1E1F20] text-white rounded-2xl shadow-2xl border border-white/10 px-3 sm:px-4 py-2.5 sm:py-3 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          {(() => {
            const st = trackStates[miniPlayerRecording.id];
            const isPlaying = st?.isPlaying ?? false;
            const current = st?.currentTime ?? 0;
            const dur = st?.duration || miniPlayerRecording.durationSeconds;
            const rate = st?.playbackRate ?? 1.0;
            const pct = dur > 0 ? (current / dur) * 100 : 0;

            return (
              <>
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <DriveAudioIcon size="md" />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-medium truncate">
                      {miniPlayerRecording.title}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      {formatTime(current)} / {formatTime(dur)} • {rate}x
                    </div>
                  </div>
                </div>

                {/* Mini Scrub Bar */}
                <div className="w-full sm:w-48 order-3 sm:order-2 flex items-center">
                  <input
                    type="range"
                    min={0}
                    max={dur || 100}
                    step={0.1}
                    value={current}
                    onMouseDown={() => engineRefs.current[miniPlayerRecording.id]?.startSeek()}
                    onTouchStart={() => engineRefs.current[miniPlayerRecording.id]?.startSeek()}
                    onChange={(e) =>
                      engineRefs.current[miniPlayerRecording.id]?.previewSeek(
                        parseFloat(e.target.value)
                      )
                    }
                    onMouseUp={(e) =>
                      engineRefs.current[miniPlayerRecording.id]?.commitSeek(
                        parseFloat(e.currentTarget.value)
                      )
                    }
                    onTouchEnd={(e) =>
                      engineRefs.current[miniPlayerRecording.id]?.commitSeek(
                        parseFloat(e.currentTarget.value)
                      )
                    }
                    aria-label={`Seek ${miniPlayerRecording.title}`}
                    className="w-full h-1.5 rounded-lg appearance-none cursor-pointer accent-[#8AB4F8]"
                    style={{
                      background: `linear-gradient(to right, #8AB4F8 ${pct}%, #444746 ${pct}%)`,
                    }}
                  />
                </div>

                <div className="flex items-center gap-1.5 order-2 sm:order-3">
                  <button
                    onClick={() => engineRefs.current[miniPlayerRecording.id]?.jumpSeconds(-10)}
                    className="p-2 rounded-full hover:bg-white/10 text-slate-300"
                    title="Rewind 10s"
                    aria-label="Rewind 10 seconds"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => engineRefs.current[miniPlayerRecording.id]?.togglePlay()}
                    className="p-2.5 rounded-full bg-[#8AB4F8] text-[#041E49] hover:bg-[#A8C7FA] transition"
                    aria-label={isPlaying ? "Pause" : "Play"}
                  >
                    {isPlaying ? (
                      <Pause className="w-4 h-4 fill-current" />
                    ) : (
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    )}
                  </button>
                  <button
                    onClick={() => engineRefs.current[miniPlayerRecording.id]?.jumpSeconds(10)}
                    className="p-2 rounded-full hover:bg-white/10 text-slate-300"
                    title="Forward 10s"
                    aria-label="Skip forward 10 seconds"
                  >
                    <RotateCw className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setPreviewAudioId(miniPlayerRecording.id)}
                    className="p-2 rounded-full hover:bg-white/10 text-slate-300"
                    title="Expand Drive player"
                    aria-label="Expand Drive player"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* GOOGLE DRIVE DARK MEDIA PREVIEW MODAL */}
      {previewRecording && (
        <div
          className="fixed inset-0 z-50 bg-[#131314]/95 backdrop-blur-xs flex flex-col text-white"
          role="dialog"
          aria-modal="true"
          aria-label={`Previewing ${previewRecording.title}`}
        >
          {/* Preview Top Header (exact Drive Dark Viewer Header, no Download button) */}
          <div className="h-16 px-4 sm:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setPreviewAudioId(null)}
                className="p-2 rounded-full hover:bg-white/10 text-slate-200 transition"
                aria-label="Back to folder"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <DriveAudioIcon size="md" />
              <div className="min-w-0">
                <h2 className="text-sm sm:text-base font-medium text-white truncate">
                  {previewRecording.title}
                </h2>
                <p className="text-xs text-slate-400 truncate">
                  Recording {previewRecording.displayOrder} of {recordings.length}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={(e) => toggleStar(previewRecording.id, e)}
                className="p-2 rounded-full hover:bg-white/10 text-slate-200 transition"
                title={starredIds[previewRecording.id] ? "Remove star" : "Star"}
                aria-label="Star recording"
              >
                <Star
                  className={`w-5 h-5 ${
                    starredIds[previewRecording.id] ? "text-[#F4B400] fill-[#F4B400]" : ""
                  }`}
                />
              </button>
              <button
                onClick={() => setShowPrivacyModal(true)}
                className="p-2 rounded-full hover:bg-white/10 text-slate-200 transition"
                title="Analytics & Privacy Details"
                aria-label="Analytics & Privacy Details"
              >
                <Info className="w-5 h-5" />
              </button>
              <button
                onClick={() => setPreviewAudioId(null)}
                className="p-2 rounded-full hover:bg-white/10 text-slate-200 transition"
                aria-label="Close preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Preview Body with Left/Right Track Arrows */}
          <div className="flex-1 flex items-center justify-center px-3 sm:px-8 py-3 overflow-y-auto relative">
            {/* Previous Track Button */}
            {previewIndex > 0 && (
              <button
                onClick={() => openAndPlayRecording(recordings[previewIndex - 1].id, true)}
                aria-label="Previous recording"
                className="hidden sm:flex absolute left-4 md:left-8 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>
            )}

            {/* Centered Google Drive Audio Player Box */}
            {(() => {
              const st = trackStates[previewRecording.id];
              const isPlaying = st?.isPlaying ?? false;
              const current = st?.currentTime ?? 0;
              const dur = st?.duration || previewRecording.durationSeconds;
              const rate = st?.playbackRate ?? 1.0;
              const vol = st?.volume ?? 1.0;
              const isMuted = st?.isMuted ?? false;
              const pct = dur > 0 ? (current / dur) * 100 : 0;

              return (
                <div className="w-full max-w-xl bg-[#202124] border border-white/10 rounded-2xl p-4 sm:p-8 shadow-2xl space-y-5 sm:space-y-6 my-auto">
                  {/* Audio Artwork & Waveform */}
                  <div className="bg-[#171717] rounded-xl p-4 sm:p-6 flex flex-col items-center justify-center border border-white/5 space-y-3 sm:space-y-4">
                    <DriveAudioIcon size="lg" />
                    <WaveformVisual isPlaying={isPlaying} dark />
                    <div className="text-center">
                      <h3 className="text-sm sm:text-lg font-medium text-white">
                        {previewRecording.title}
                      </h3>
                      {previewRecording.description && (
                        <p className="text-xs sm:text-sm text-slate-400 mt-1">
                          {previewRecording.description}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Seek Bar */}
                  <div className="space-y-1.5">
                    <input
                      type="range"
                      min={0}
                      max={dur || 100}
                      step={0.1}
                      value={current}
                      onMouseDown={() => engineRefs.current[previewRecording.id]?.startSeek()}
                      onTouchStart={() => engineRefs.current[previewRecording.id]?.startSeek()}
                      onChange={(e) =>
                        engineRefs.current[previewRecording.id]?.previewSeek(
                          parseFloat(e.target.value)
                        )
                      }
                      onMouseUp={(e) =>
                        engineRefs.current[previewRecording.id]?.commitSeek(
                          parseFloat(e.currentTarget.value)
                        )
                      }
                      onTouchEnd={(e) =>
                        engineRefs.current[previewRecording.id]?.commitSeek(
                          parseFloat(e.currentTarget.value)
                        )
                      }
                      aria-label={`Seek timeline for ${previewRecording.title}`}
                      className="w-full h-2 rounded-lg appearance-none cursor-pointer accent-[#8AB4F8]"
                      style={{
                        background: `linear-gradient(to right, #8AB4F8 ${pct}%, #3C4043 ${pct}%)`,
                      }}
                    />
                    <div className="flex justify-between text-xs font-mono text-slate-400">
                      <span>{formatTime(current)}</span>
                      <span>{formatTime(dur)}</span>
                    </div>
                  </div>

                  {/* Playback Controls */}
                  <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="flex items-center gap-3 sm:gap-2">
                      <button
                        onClick={() => engineRefs.current[previewRecording.id]?.jumpSeconds(-10)}
                        className="p-2.5 rounded-full hover:bg-white/10 text-slate-300 transition"
                        title="Rewind 10 seconds"
                        aria-label="Rewind 10 seconds"
                      >
                        <RotateCcw className="w-5 h-5" />
                      </button>

                      <button
                        onClick={() => engineRefs.current[previewRecording.id]?.togglePlay()}
                        aria-label={isPlaying ? "Pause" : "Play"}
                        className="p-4 rounded-full bg-[#8AB4F8] hover:bg-[#A8C7FA] text-[#041E49] shadow-lg transition transform active:scale-95"
                      >
                        {isPlaying ? (
                          <Pause className="w-6 h-6 fill-current" />
                        ) : (
                          <Play className="w-6 h-6 fill-current ml-0.5" />
                        )}
                      </button>

                      <button
                        onClick={() => engineRefs.current[previewRecording.id]?.jumpSeconds(10)}
                        className="p-2.5 rounded-full hover:bg-white/10 text-slate-300 transition"
                        title="Skip forward 10 seconds"
                        aria-label="Skip forward 10 seconds"
                      >
                        <RotateCw className="w-5 h-5" />
                      </button>
                    </div>

                    {/* Speed + Volume */}
                    <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
                      <div className="flex items-center gap-1 bg-[#303134] p-1 rounded-lg">
                        {[0.75, 1, 1.25, 1.5, 2].map((r) => (
                          <button
                            key={r}
                            onClick={() => engineRefs.current[previewRecording.id]?.setRate(r)}
                            className={`text-xs px-2 py-1 rounded font-medium transition ${
                              rate === r
                                ? "bg-[#8AB4F8] text-[#041E49]"
                                : "text-slate-300 hover:bg-white/10"
                            }`}
                          >
                            {r}x
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => engineRefs.current[previewRecording.id]?.toggleMute()}
                          className="text-slate-300 hover:text-white p-1.5 rounded-full hover:bg-white/10"
                          aria-label={isMuted ? "Unmute" : "Mute"}
                        >
                          {isMuted || vol === 0 ? (
                            <VolumeX className="w-4 h-4" />
                          ) : (
                            <Volume2 className="w-4 h-4" />
                          )}
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={isMuted ? 0 : vol}
                          onChange={(e) =>
                            engineRefs.current[previewRecording.id]?.setVolume(
                              parseFloat(e.target.value)
                            )
                          }
                          aria-label="Volume slider"
                          className="hidden sm:block w-16 h-1.5 bg-[#3C4043] rounded-lg appearance-none cursor-pointer accent-[#8AB4F8]"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* Next Track Button */}
            {previewIndex >= 0 && previewIndex < recordings.length - 1 && (
              <button
                onClick={() => openAndPlayRecording(recordings[previewIndex + 1].id, true)}
                aria-label="Next recording"
                className="hidden sm:flex absolute right-4 md:right-8 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            )}
          </div>

          {/* Mobile Track Switcher Strip */}
          <div className="sm:hidden px-4 py-3 flex items-center justify-between border-t border-white/10 text-xs">
            <button
              disabled={previewIndex <= 0}
              onClick={() =>
                previewIndex > 0 && openAndPlayRecording(recordings[previewIndex - 1].id, true)
              }
              className="px-3 py-1.5 rounded-full bg-white/10 disabled:opacity-30"
            >
              Previous
            </button>
            <span className="text-slate-400">
              {previewIndex + 1} / {recordings.length}
            </span>
            <button
              disabled={previewIndex >= recordings.length - 1}
              onClick={() =>
                previewIndex < recordings.length - 1 &&
                openAndPlayRecording(recordings[previewIndex + 1].id, true)
              }
              className="px-3 py-1.5 rounded-full bg-white/10 disabled:opacity-30"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Privacy & Telemetry Disclosure Modal */}
      {showPrivacyModal && (
        <div
          onClick={() => setShowPrivacyModal(false)}
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-[#E1E3E1] p-6 space-y-4 text-[#1F1F1F]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-full bg-[#D3E3FD] text-[#0B57D0]">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold">Privacy & Listening Analytics</h3>
                  <p className="text-xs text-[#5F6368]">Shared folder disclosure</p>
                </div>
              </div>
              <button
                onClick={() => setShowPrivacyModal(false)}
                className="p-1.5 rounded-full hover:bg-[#F0F4F9] text-[#444746]"
                aria-label="Close privacy dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs sm:text-sm text-[#444746] space-y-2.5 leading-relaxed">
              <p>
                This private audio portal measures session-level listening behavior (play duration,
                pauses, seeks, rewinds, and playback speed) across the three shared recordings.
              </p>
              <p>
                A first-party cookie is stored to recognize returning visits from this browser
                profile. No microphone, webcam, or third-party ad tracking is used.
              </p>
            </div>

            <div className="p-3 rounded-xl bg-[#F8FAFD] border border-[#E1E3E1] text-xs font-mono text-[#444746] space-y-1">
              <div>Visitor ID: {visitorId}</div>
              <div>Session Status: {isNewVisitor ? "First Visit" : "Returning Visitor"}</div>
              {recipientLabel && <div>Recipient Label: {recipientLabel}</div>}
            </div>

            <div className="flex justify-end pt-1">
              <button
                onClick={() => setShowPrivacyModal(false)}
                className="px-5 py-2 rounded-full bg-[#1A73E8] hover:bg-[#1557B0] text-white text-xs font-medium transition"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

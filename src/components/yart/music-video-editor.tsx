/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  X,
  Upload,
  Video,
  Music,
  Sliders,
  Sparkles,
  Type,
  Play,
  Square,
  Scissors,
  Circle,
  Check,
  Gauge,
} from "lucide-react";
import { loadSavedProjects, type SavedProject } from "@/lib/projects-store";
import { BASE_EXPLORE_TRACKS } from "@/lib/catalog-data";

export interface VideoFilterPreset {
  id: string;
  label: string;
  cssFilter: string;
  overlayClass?: string;
}

export const VIDEO_FILTERS: VideoFilterPreset[] = [
  { id: "raw", label: "Raw", cssFilter: "none" },
  { id: "purple-haze", label: "Purple Haze", cssFilter: "contrast(1.12) saturate(1.35) hue-rotate(-14deg)", overlayClass: "bg-purple-600/15 mix-blend-screen" },
  { id: "vhs", label: "VHS Tape", cssFilter: "contrast(1.2) saturate(0.85) sepia(0.22)", overlayClass: "bg-[repeating-linear-gradient(0deg,rgba(0,0,0,0.22)_0px,rgba(0,0,0,0.22)_1px,transparent_1px,transparent_3px)]" },
  { id: "noir", label: "Noir B&W", cssFilter: "grayscale(1) contrast(1.35) brightness(0.95)" },
  { id: "neon", label: "Cyber Neon", cssFilter: "contrast(1.25) saturate(1.75) brightness(1.05)", overlayClass: "bg-fuchsia-500/10 mix-blend-overlay" },
  { id: "warm-film", label: "Warm Film", cssFilter: "sepia(0.25) contrast(1.08) saturate(1.2) brightness(1.02)" },
  { id: "high-contrast", label: "Punchy", cssFilter: "contrast(1.35) saturate(1.25)" },
  { id: "dream", label: "Dream Glow", cssFilter: "brightness(1.1) contrast(0.95) saturate(1.3) blur(0.4px)", overlayClass: "bg-violet-400/15 mix-blend-screen" },
];

export interface EditedMusicVideo {
  id: string;
  videoUrl?: string;
  cover: string;
  songTitle: string;
  songBpm: number;
  songSeed: number;
  audioUrl?: string;
  audioOffsetSec: number;
  trimStartSec: number;
  trimEndSec: number;
  filterId: string;
  playbackRate: number;
  overlayText: string;
  overlayStyle: "bold" | "neon" | "minimal" | "vhs";
  overlayPosition: "top" | "center" | "bottom";
  beatPulse: boolean;
  caption: string;
}

interface MusicVideoEditorProps {
  open: boolean;
  initialSong?: { title: string; bpm: number; seed: number; cover: string };
  onClose: () => void;
  onPublish: (video: EditedMusicVideo) => void;
}

export function MusicVideoEditor({ open, initialSong, onClose, onPublish }: MusicVideoEditorProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);

  const [projects, setProjects] = useState<SavedProject[]>([]);
  const [videoUrl, setVideoUrl] = useState<string | undefined>(undefined);
  const [videoDuration, setVideoDuration] = useState<number>(15);
  const [trimStart, setTrimStart] = useState<number>(0);
  const [trimEnd, setTrimEnd] = useState<number>(15);
  const [filterId, setFilterId] = useState<string>("purple-haze");
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [overlayText, setOverlayText] = useState<string>("");
  const [overlayStyle, setOverlayStyle] = useState<"bold" | "neon" | "minimal" | "vhs">("bold");
  const [overlayPosition, setOverlayPosition] = useState<"top" | "center" | "bottom">("center");
  const [beatPulse, setBeatPulse] = useState<boolean>(true);
  const [caption, setCaption] = useState<string>("");
  const [isPreviewPlaying, setIsPreviewPlaying] = useState<boolean>(false);
  const [isRecordingCam, setIsRecordingCam] = useState<boolean>(false);
  const [camError, setCamError] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<"media" | "trim" | "filters" | "text" | "audio">("media");

  const [selectedSong, setSelectedSong] = useState<{
    title: string;
    bpm: number;
    seed: number;
    cover: string;
    audioUrl?: string;
  }>(
    initialSong ?? {
      title: BASE_EXPLORE_TRACKS[0].title,
      bpm: BASE_EXPLORE_TRACKS[0].bpm,
      seed: BASE_EXPLORE_TRACKS[0].seed,
      cover: BASE_EXPLORE_TRACKS[0].cover,
    },
  );
  const [audioOffsetSec, setAudioOffsetSec] = useState<number>(0);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      setProjects(loadSavedProjects());
      if (initialSong) {
        setSelectedSong(initialSong);
      }
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open, initialSong]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    v.playbackRate = playbackRate;
  }, [playbackRate]);

  if (!open) return null;

  const activeFilter = VIDEO_FILTERS.find((f) => f.id === filterId) ?? VIDEO_FILTERS[0];

  const handleVideoFile = (file: File) => {
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    setCamError(null);
    setTrimStart(0);
    setIsPreviewPlaying(false);
  };

  const handleAudioFile = (file: File) => {
    const url = URL.createObjectURL(file);
    setSelectedSong({
      title: file.name.replace(/\.[^.]+$/, ""),
      bpm: 120,
      seed: 11,
      cover: "/images/pack-vinyl.jpg",
      audioUrl: url,
    });
  };

  const handleToggleRecordWebcam = async () => {
    setCamError(null);
    if (isRecordingCam) {
      mediaRecorderRef.current?.stop();
      setIsRecordingCam(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" }, audio: false });
      recChunksRef.current = [];
      const mr = new MediaRecorder(stream);
      mediaRecorderRef.current = mr;
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) recChunksRef.current.push(e.data);
      };
      mr.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recChunksRef.current, { type: "video/webm" });
        const url = URL.createObjectURL(blob);
        setVideoUrl(url);
        setTrimStart(0);
      };
      mr.start();
      setIsRecordingCam(true);
    } catch {
      setCamError("Camera permission unavailable — upload a video file or use a Visualizer background.");
    }
  };

  const handleTogglePreview = () => {
    const v = videoRef.current;
    const a = audioRef.current;
    if (isPreviewPlaying) {
      v?.pause();
      a?.pause();
      setIsPreviewPlaying(false);
    } else {
      if (v) {
        v.currentTime = trimStart;
        v.playbackRate = playbackRate;
        void v.play();
      }
      if (a && selectedSong.audioUrl) {
        a.currentTime = audioOffsetSec;
        void a.play();
      }
      setIsPreviewPlaying(true);
    }
  };

  const handlePublish = () => {
    onPublish({
      id: `mv-${Math.floor(Math.random() * 900000 + 100000)}`,
      videoUrl,
      cover: selectedSong.cover,
      songTitle: selectedSong.title,
      songBpm: selectedSong.bpm,
      songSeed: selectedSong.seed,
      audioUrl: selectedSong.audioUrl,
      audioOffsetSec,
      trimStartSec: trimStart,
      trimEndSec: trimEnd,
      filterId,
      playbackRate,
      overlayText: overlayText.trim(),
      overlayStyle,
      overlayPosition,
      beatPulse,
      caption: caption.trim() || `Music video for "${selectedSong.title}" #yartlab #musicvideo`,
    });
    setIsPreviewPlaying(false);
    onClose();
  };

  const overlayPosClass =
    overlayPosition === "top"
      ? "top-10"
      : overlayPosition === "bottom"
        ? "bottom-20"
        : "top-1/2 -translate-y-1/2";

  const overlayTextClass =
    overlayStyle === "neon"
      ? "text-xl font-extrabold text-[#e9d5ff] drop-shadow-[0_0_16px_rgba(168,85,247,0.95)] tracking-wide uppercase"
      : overlayStyle === "vhs"
        ? "font-mono text-sm font-bold text-amber-200 bg-black/60 px-2.5 py-1 tracking-widest uppercase"
        : overlayStyle === "minimal"
          ? "text-xs font-semibold text-white bg-black/55 backdrop-blur-md px-3 py-1 rounded-full border border-white/15"
          : "text-xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] tracking-tight";

  return (
    <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/85 p-3 sm:p-5 backdrop-blur-sm">
      <div className="w-full max-w-5xl max-h-[92vh] rounded-2xl border border-[#322059] bg-[#0d0818] text-white shadow-2xl flex flex-col overflow-hidden">
        {/* TOP HEADER */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-3">
          <div className="flex items-center gap-2">
            <Video className="h-4 w-4 text-[#a855f7]" />
            <span className="text-sm font-bold text-white">YartLab Music Video Editor</span>
            <span className="hidden sm:inline rounded-full bg-purple-500/20 px-2.5 py-0.5 text-[10px] font-semibold text-[#d8b4fe]">
              9:16 Vertical
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePublish}
              className="inline-flex h-8 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] px-4 text-xs font-semibold text-white hover:brightness-110 cursor-pointer"
            >
              <Check className="h-3.5 w-3.5" /> Post to Feed
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close editor"
              className="rounded-lg p-1.5 text-white/60 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* MAIN 2-COLUMN WORKSPACE */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[340px_1fr] overflow-y-auto">
          {/* LEFT: LIVE 9:16 MUSIC VIDEO PREVIEW */}
          <div className="flex flex-col items-center justify-center bg-[#07040d] p-5 border-b md:border-b-0 md:border-r border-white/10">
            <div className="relative w-[260px] h-[462px] rounded-2xl overflow-hidden border border-white/15 bg-gradient-to-b from-[#2c0f5e] via-[#120926] to-black shadow-2xl">
              {videoUrl ? (
                <video
                  ref={videoRef}
                  src={videoUrl}
                  muted
                  playsInline
                  loop
                  onLoadedMetadata={(e) => {
                    const dur = Math.max(2, Math.floor(e.currentTarget.duration || 15));
                    setVideoDuration(dur);
                    setTrimEnd(dur);
                  }}
                  onTimeUpdate={(e) => {
                    if (e.currentTarget.currentTime >= trimEnd) {
                      e.currentTarget.currentTime = trimStart;
                    }
                  }}
                  style={{ filter: activeFilter.cssFilter }}
                  className={`h-full w-full object-cover transition-transform ${
                    beatPulse && isPreviewPlaying ? "animate-pulse" : ""
                  }`}
                />
              ) : (
                <div
                  style={{ filter: activeFilter.cssFilter }}
                  className="h-full w-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-[#3b1566] via-[#170c2e] to-[#08050f]"
                >
                  <img
                    src={selectedSong.cover}
                    alt={selectedSong.title}
                    className={`h-36 w-36 rounded-2xl object-cover shadow-2xl border border-white/20 ${
                      beatPulse && isPreviewPlaying ? "scale-105 transition-transform duration-300" : ""
                    }`}
                  />
                  <div className="mt-4 text-xs font-semibold text-white/75">
                    Visualizer Mode (or upload a video)
                  </div>
                </div>
              )}

              {activeFilter.overlayClass && (
                <div className={`pointer-events-none absolute inset-0 ${activeFilter.overlayClass}`} />
              )}

              {/* Live Text / Lyric Overlay */}
              {overlayText.trim() && (
                <div className={`pointer-events-none absolute inset-x-4 text-center ${overlayPosClass}`}>
                  <span className={overlayTextClass}>{overlayText}</span>
                </div>
              )}

              {/* Bottom Song Ticker */}
              <div className="pointer-events-none absolute inset-x-3 bottom-3 rounded-xl bg-black/55 backdrop-blur-md px-3 py-2 border border-white/10">
                <div className="flex items-center gap-2 text-[11px] font-semibold text-white truncate">
                  <Music className="h-3 w-3 text-[#c084fc] shrink-0" />
                  <span className="truncate">{selectedSong.title}</span>
                  <span className="text-white/50 font-mono shrink-0">{selectedSong.bpm} BPM</span>
                </div>
              </div>

              {/* Center Play/Pause Tap */}
              <button
                type="button"
                onClick={handleTogglePreview}
                aria-label={isPreviewPlaying ? "Pause preview" : "Play preview"}
                className="absolute top-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white hover:bg-[#7c3aed] cursor-pointer"
              >
                {isPreviewPlaying ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
              </button>
            </div>

            {selectedSong.audioUrl && <audio ref={audioRef} src={selectedSong.audioUrl} loop />}

            <div className="mt-3 flex items-center gap-2 text-[11px] text-white/55">
              <span>{activeFilter.label}</span>
              <span>·</span>
              <span>{playbackRate}x</span>
              <span>·</span>
              <span>
                {trimStart}s–{trimEnd}s
              </span>
            </div>
          </div>

          {/* RIGHT: EDITING CONTROLS & TIMELINE */}
          <div className="flex flex-col p-5 space-y-4">
            {/* Tool Tabs */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-white/10 pb-3">
              {[
                { id: "media" as const, label: "Clip & Camera", icon: Upload },
                { id: "audio" as const, label: "Song & Sync", icon: Music },
                { id: "trim" as const, label: "Trim & Speed", icon: Scissors },
                { id: "filters" as const, label: "Color Grade", icon: Sparkles },
                { id: "text" as const, label: "Lyrics / Text", icon: Type },
              ].map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTool(t.id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                      activeTool === t.id
                        ? "bg-white text-black"
                        : "bg-[#19112b] text-white/75 hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* TOOL PANELS */}
            {activeTool === "media" && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#36245e] bg-[#130b26] p-5 text-center hover:border-[#a855f7] cursor-pointer"
                  >
                    <Upload className="h-6 w-6 text-[#a855f7]" />
                    <span className="mt-2 text-xs font-semibold text-white">Upload Video Clip</span>
                    <span className="mt-0.5 text-[11px] text-white/50">MP4, MOV, WebM</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleVideoFile(f);
                    }}
                  />

                  <button
                    type="button"
                    onClick={() => void handleToggleRecordWebcam()}
                    className={`flex flex-col items-center justify-center rounded-xl border p-5 text-center transition cursor-pointer ${
                      isRecordingCam
                        ? "border-rose-500 bg-rose-950/40"
                        : "border-white/15 bg-[#130b26] hover:border-[#a855f7]"
                    }`}
                  >
                    <Circle className={`h-6 w-6 ${isRecordingCam ? "text-rose-500 fill-rose-500 animate-pulse" : "text-rose-400"}`} />
                    <span className="mt-2 text-xs font-semibold text-white">
                      {isRecordingCam ? "Stop Recording" : "Record from Camera"}
                    </span>
                    <span className="mt-0.5 text-[11px] text-white/50">Film a take live in browser</span>
                  </button>
                </div>

                {camError && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                    {camError}
                  </div>
                )}

                {videoUrl && (
                  <button
                    type="button"
                    onClick={() => setVideoUrl(undefined)}
                    className="text-xs text-white/55 hover:text-rose-400 cursor-pointer"
                  >
                    Remove uploaded clip (switch back to Visualizer)
                  </button>
                )}
              </div>
            )}

            {activeTool === "audio" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">Pick a Song for Your Video</span>
                  <button
                    type="button"
                    onClick={() => audioInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-full border border-white/15 px-3 py-1 text-[11px] font-semibold text-white hover:border-[#a855f7] cursor-pointer"
                  >
                    <Upload className="h-3 w-3 text-[#a855f7]" /> Upload MP3/WAV
                  </button>
                  <input
                    ref={audioInputRef}
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleAudioFile(f);
                    }}
                  />
                </div>

                <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                  {projects.map((p, i) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() =>
                        setSelectedSong({
                          title: p.name,
                          bpm: p.bpm,
                          seed: i + 3,
                          cover: "/images/pack-vinyl.jpg",
                        })
                      }
                      className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs cursor-pointer ${
                        selectedSong.title === p.name
                          ? "border-[#a855f7] bg-[#241445]"
                          : "border-white/10 bg-[#140e24] hover:border-white/25"
                      }`}
                    >
                      <span className="font-semibold text-white truncate">{p.name} (My Project)</span>
                      <span className="text-[11px] text-white/50 font-mono">{p.bpm} BPM</span>
                    </button>
                  ))}
                  {BASE_EXPLORE_TRACKS.slice(0, 5).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() =>
                        setSelectedSong({ title: t.title, bpm: t.bpm, seed: t.seed, cover: t.cover })
                      }
                      className={`w-full flex items-center justify-between rounded-xl border px-3 py-2 text-left text-xs cursor-pointer ${
                        selectedSong.title === t.title
                          ? "border-[#a855f7] bg-[#241445]"
                          : "border-white/10 bg-[#140e24] hover:border-white/25"
                      }`}
                    >
                      <span className="font-semibold text-white truncate">
                        {t.title} · <span className="text-white/55 font-normal">{t.artist}</span>
                      </span>
                      <span className="text-[11px] text-white/50 font-mono">{t.bpm} BPM</span>
                    </button>
                  ))}
                </div>

                <div>
                  <div className="flex justify-between text-xs text-white/70 mb-1">
                    <span>Song Drop / Start Offset</span>
                    <span className="font-mono">{audioOffsetSec}s</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    step={1}
                    value={audioOffsetSec}
                    onChange={(e) => setAudioOffsetSec(Number(e.target.value))}
                    className="w-full h-1.5 accent-[#a855f7]"
                  />
                </div>
              </div>
            )}

            {activeTool === "trim" && (
              <div className="space-y-4">
                <div className="rounded-xl border border-white/10 bg-[#140e24] p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white flex items-center gap-1.5">
                      <Scissors className="h-3.5 w-3.5 text-[#a855f7]" /> Clip Trim Window
                    </span>
                    <span className="font-mono text-[#c084fc]">
                      {trimStart}s → {trimEnd}s ({Math.max(1, trimEnd - trimStart)}s)
                    </span>
                  </div>
                  <div className="space-y-2">
                    <label className="block text-[11px] text-white/60">
                      Start ({trimStart}s)
                      <input
                        type="range"
                        min={0}
                        max={Math.max(1, trimEnd - 1)}
                        step={1}
                        value={trimStart}
                        onChange={(e) => setTrimStart(Number(e.target.value))}
                        className="mt-1 w-full h-1.5 accent-[#a855f7]"
                      />
                    </label>
                    <label className="block text-[11px] text-white/60">
                      End ({trimEnd}s)
                      <input
                        type="range"
                        min={Math.min(videoDuration, trimStart + 1)}
                        max={videoDuration}
                        step={1}
                        value={trimEnd}
                        onChange={(e) => setTrimEnd(Number(e.target.value))}
                        className="mt-1 w-full h-1.5 accent-[#a855f7]"
                      />
                    </label>
                  </div>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#140e24] p-4 space-y-2.5">
                  <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                    <Gauge className="h-3.5 w-3.5 text-[#a855f7]" /> Playback Speed
                  </div>
                  <div className="flex items-center gap-2">
                    {[0.5, 0.75, 1, 1.5, 2].map((spd) => (
                      <button
                        key={spd}
                        type="button"
                        onClick={() => setPlaybackRate(spd)}
                        className={`flex-1 rounded-lg py-1.5 text-xs font-semibold cursor-pointer ${
                          playbackRate === spd
                            ? "bg-[#7c3aed] text-white"
                            : "bg-[#1d1433] text-white/70 hover:text-white"
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center justify-between rounded-xl border border-white/10 bg-[#140e24] px-4 py-3 text-xs cursor-pointer">
                  <span className="font-semibold text-white flex items-center gap-1.5">
                    <Sliders className="h-3.5 w-3.5 text-[#a855f7]" /> Beat-Synced Visual Pulse
                  </span>
                  <input
                    type="checkbox"
                    checked={beatPulse}
                    onChange={(e) => setBeatPulse(e.target.checked)}
                    className="accent-[#a855f7]"
                  />
                </label>
              </div>
            )}

            {activeTool === "filters" && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {VIDEO_FILTERS.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterId(f.id)}
                    className={`rounded-xl border p-2.5 text-center transition cursor-pointer ${
                      filterId === f.id
                        ? "border-[#a855f7] bg-[#241445] text-white"
                        : "border-white/10 bg-[#140e24] text-white/75 hover:border-white/30"
                    }`}
                  >
                    <div
                      className="mx-auto h-12 w-full rounded-lg bg-gradient-to-br from-[#7c3aed] via-[#ec4899] to-[#1e1b4b] mb-1.5"
                      style={{ filter: f.cssFilter }}
                    />
                    <div className="text-[11px] font-semibold">{f.label}</div>
                  </button>
                ))}
              </div>
            )}

            {activeTool === "text" && (
              <div className="space-y-3">
                <input
                  type="text"
                  value={overlayText}
                  onChange={(e) => setOverlayText(e.target.value)}
                  placeholder="Add lyrics, song title, or hook text..."
                  className="h-10 w-full rounded-xl border border-white/15 bg-[#140e24] px-3.5 text-xs text-white placeholder:text-white/40 focus:border-[#a855f7] focus:outline-none"
                />
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-[11px] text-white/60 mb-1.5">Text Style</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(["bold", "neon", "minimal", "vhs"] as const).map((st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setOverlayStyle(st)}
                          className={`rounded-lg py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                            overlayStyle === st
                              ? "bg-[#7c3aed] text-white"
                              : "bg-[#19112b] text-white/70 hover:text-white"
                          }`}
                        >
                          {st}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-white/60 mb-1.5">Position</div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(["top", "center", "bottom"] as const).map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          onClick={() => setOverlayPosition(pos)}
                          className={`rounded-lg py-1.5 text-xs font-semibold capitalize cursor-pointer ${
                            overlayPosition === pos
                              ? "bg-[#7c3aed] text-white"
                              : "bg-[#19112b] text-white/70 hover:text-white"
                          }`}
                        >
                          {pos}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* CAPTION & POST FOOTER */}
            <div className="mt-auto pt-3 border-t border-white/10 space-y-2">
              <label className="block text-[11px] font-semibold text-white/60">
                Video Caption &amp; Hashtags
              </label>
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="e.g. Official snippet for my new drop #yartlab #musicvideo #fyp"
                className="h-9 w-full rounded-xl border border-white/15 bg-[#140e24] px-3.5 text-xs text-white placeholder:text-white/40 focus:border-[#a855f7] focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

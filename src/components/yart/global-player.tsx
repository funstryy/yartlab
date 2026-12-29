"use client";

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Play, Square, Volume2, GitFork, Heart, X } from "lucide-react";
import { yartAudio } from "@/lib/audio-engine";
import { WaveformCanvas, computeGroovePeaks } from "@/components/yart/real-waveform";

export interface PlayerTrack {
  id: string;
  title: string;
  artist: string;
  handle?: string;
  bpm: number;
  seed: number;
  cover?: string;
  genre?: string;
}

interface PlayerContextValue {
  currentTrack: PlayerTrack | null;
  isPlaying: boolean;
  playTrack: (track: PlayerTrack) => void;
  stopTrack: () => void;
  toggleTrack: (track: PlayerTrack) => void;
}

const PlayerContext = createContext<PlayerContextValue | null>(null);

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const [currentTrack, setCurrentTrack] = useState<PlayerTrack | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const stopTrack = useCallback(() => {
    yartAudio.stopPreview();
    setIsPlaying(false);
  }, []);

  const playTrack = useCallback((track: PlayerTrack) => {
    setCurrentTrack(track);
    setIsPlaying(true);
    yartAudio.startGroovePreview(track.seed, track.bpm, () => setIsPlaying(false), 4);
  }, []);

  const toggleTrack = useCallback(
    (track: PlayerTrack) => {
      if (currentTrack?.id === track.id && isPlaying) {
        stopTrack();
      } else {
        playTrack(track);
      }
    },
    [currentTrack, isPlaying, playTrack, stopTrack],
  );

  useEffect(() => {
    return () => yartAudio.stopPreview();
  }, []);

  const value = useMemo(
    () => ({ currentTrack, isPlaying, playTrack, stopTrack, toggleTrack }),
    [currentTrack, isPlaying, playTrack, stopTrack, toggleTrack],
  );

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) {
    throw new Error("usePlayer must be used within PlayerProvider");
  }
  return ctx;
}

export function GlobalPlayerBar() {
  const { currentTrack, isPlaying, toggleTrack, stopTrack } = usePlayer();
  const [volume, setVolume] = useState(0.8);
  const [liked, setLiked] = useState(false);
  const [dismissedId, setDismissedId] = useState<string | null>(null);

  const peaks = useMemo(
    () => (currentTrack ? computeGroovePeaks(currentTrack.seed, 2, 180, true, 1.0) : new Float32Array(0)),
    [currentTrack],
  );

  if (!currentTrack || dismissedId === currentTrack.id) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 border-t border-white/10 bg-[#0d0d12]/95 backdrop-blur-md shadow-[0_-4px_24px_rgba(0,0,0,0.5)] text-white">
      <div className="mx-auto flex h-[66px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
        {/* Track Meta */}
        <div className="flex items-center gap-3 min-w-0 w-[240px] shrink-0">
          <img
            src={currentTrack.cover ?? "/images/pack-vinyl.jpg"}
            alt={currentTrack.title}
            className="h-11 w-11 rounded-lg object-cover shrink-0 border border-white/10"
          />
          <div className="min-w-0">
            <div className="truncate text-xs font-semibold text-white">{currentTrack.title}</div>
            <div className="truncate text-[11px] text-white/55">
              {currentTrack.artist} · <span className="font-mono">{currentTrack.bpm} BPM</span>
            </div>
          </div>
        </div>

        {/* Transport & Live Waveform */}
        <div className="flex flex-1 items-center gap-3 min-w-0 max-w-2xl">
          <button
            type="button"
            onClick={() => toggleTrack(currentTrack)}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] text-white hover:brightness-110 cursor-pointer"
            aria-label={isPlaying ? "Pause track" : "Play track"}
          >
            {isPlaying ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current ml-0.5" />}
          </button>

          <div className="hidden sm:block flex-1 rounded-lg bg-[#16161e] px-2 py-1 border border-white/10">
            <WaveformCanvas peaks={peaks} color={isPlaying ? "#a855f7" : "#6b7280"} height={32} />
          </div>
        </div>

        {/* Actions: Volume, Like, Fork in Studio */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden lg:flex items-center gap-1.5 text-white/60">
            <Volume2 className="h-3.5 w-3.5" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={volume}
              onChange={(e) => {
                const v = Number(e.target.value);
                setVolume(v);
                yartAudio.setMasterVolume(v);
              }}
              className="w-16 h-1 accent-[#a855f7]"
              aria-label="Player Volume"
            />
          </div>

          <button
            type="button"
            onClick={() => setLiked((l) => !l)}
            className={`p-1.5 rounded-full cursor-pointer ${liked ? "text-[#a855f7]" : "text-white/60 hover:text-white"}`}
            aria-label="Like playing track"
          >
            <Heart className={`h-4 w-4 ${liked ? "fill-current" : ""}`} />
          </button>

          <Link
            href={`/studio?fork=${encodeURIComponent(currentTrack.title)}&bpm=${currentTrack.bpm}`}
            className="inline-flex h-8 items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-semibold text-black hover:bg-white/90"
          >
            <GitFork className="h-3.5 w-3.5" /> Fork
          </Link>

          <button
            type="button"
            onClick={() => {
              stopTrack();
              setDismissedId(currentTrack.id);
            }}
            className="p-1 text-white/50 hover:text-white cursor-pointer"
            aria-label="Close player"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Play, Square, Scissors, Upload, Sliders, VolumeX, Volume2 } from "lucide-react";
import { yartAudio } from "@/lib/audio-engine";
import { WaveformCanvas, computeStemPeaks } from "@/components/yart/real-waveform";

interface StemState {
  id: "vocals" | "drums" | "bass" | "other";
  label: string;
  color: string;
  volume: number;
  muted: boolean;
  solo: boolean;
}

const INITIAL_STEMS: StemState[] = [
  { id: "vocals", label: "Vocals", color: "#3b5bff", volume: 0.9, muted: false, solo: false },
  { id: "drums", label: "Drums", color: "#ef4444", volume: 0.95, muted: false, solo: false },
  { id: "bass", label: "Bass", color: "#10b981", volume: 0.88, muted: false, solo: false },
  { id: "other", label: "Other / Keys", color: "#f59e0b", volume: 0.8, muted: false, solo: false },
];

const STEM_PEAKS = {
  vocals: computeStemPeaks("vocals", 260),
  drums: computeStemPeaks("drums", 260),
  bass: computeStemPeaks("bass", 260),
  other: computeStemPeaks("other", 260),
};

export default function SplitterPage() {
  const [stems, setStems] = useState<StemState[]>(INITIAL_STEMS);
  const [trackName, setTrackName] = useState("Cobalt Meridian — 4-Stem Demo");
  const [isPlaying, setIsPlaying] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const stemsRef = useRef(stems);

  useEffect(() => {
    stemsRef.current = stems;
  }, [stems]);

  useEffect(() => {
    return () => yartAudio.stopPreview();
  }, []);

  const getEffectiveLevels = () => {
    const list = stemsRef.current;
    const anySolo = list.some((s) => s.solo);
    const val = (id: StemState["id"]) => {
      const s = list.find((item) => item.id === id);
      if (!s) return 0;
      const audible = anySolo ? s.solo : !s.muted;
      return audible ? s.volume : 0;
    };
    return {
      vocals: val("vocals"),
      drums: val("drums"),
      bass: val("bass"),
      other: val("other"),
    };
  };

  const togglePlay = () => {
    if (isPlaying) {
      yartAudio.stopPreview();
      setIsPlaying(false);
      return;
    }
    setIsPlaying(true);
    yartAudio.startStemSplitPreview(118, getEffectiveLevels, (s) => setActiveStep(s));
  };

  const updateStem = (id: StemState["id"], patch: Partial<StemState>) => {
    setStems((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setTrackName(`${f.name.replace(/\.[^.]+$/, "")} (4-Stem Split Ready)`);
  };

  return (
    <div className="min-h-[calc(100vh-56px)] bg-[#08080a] text-white">
      <section className="border-b border-white/[0.08] bg-[#0e0e13] py-14">
        <div className="mx-auto max-w-[1160px] px-5 sm:px-8 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#121218] px-3 py-1 text-xs font-semibold text-[#a855f7] border border-white/[0.08]">
              <Scissors className="h-3.5 w-3.5" /> Free 4-Stem Splitter
            </span>
            <h1 className="text-[36px] leading-[44px] sm:text-[46px] sm:leading-[54px] font-medium tracking-[-0.025em]">
              Split any song into Vocals, Drums, Bass &amp; Other.
            </h1>
            <p className="text-[16px] leading-[26px] text-white/60">
              Mute vocals for karaoke, isolate drums for sampling, or solo the bassline to learn every note — 100% free with zero daily limits.
            </p>
          </div>

          <label className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-[#222529] px-6 text-sm font-medium text-white hover:bg-[#3a3f46] cursor-pointer">
            <Upload className="h-4 w-4" />
            Load Audio Track
            <input type="file" accept="audio/*" onChange={handleFile} className="sr-only" />
          </label>
        </div>
      </section>

      <section className="mx-auto max-w-[1160px] px-5 py-12 sm:px-8">
        <div className="rounded-2xl bg-[#111317] p-6 text-white shadow-xl border border-[#252932] space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#252932] pb-5">
            <div className="flex items-center gap-3.5">
              <button
                type="button"
                onClick={togglePlay}
                className="flex h-12 w-12 items-center justify-center rounded-full bg-[#121218] text-[#111317] hover:bg-[#e3e9ed] cursor-pointer"
                aria-label={isPlaying ? "Stop stems" : "Play stems"}
              >
                {isPlaying ? <Square className="h-4 w-4 fill-current" /> : <Play className="h-5 w-5 fill-current ml-0.5" />}
              </button>
              <div>
                <div className="text-base font-semibold text-white">{trackName}</div>
                <div className="font-mono text-xs text-[#9ca3af]">118 BPM · 4 Isolated Real-Time Stems</div>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setStems(INITIAL_STEMS)}
                className="rounded-full border border-white/15 px-4 py-2 text-xs font-medium text-[#d1d5db] hover:bg-white/10 cursor-pointer"
              >
                Reset Stems
              </button>
              <Link
                href="/studio"
                className="inline-flex items-center gap-1.5 rounded-full bg-[#7c3aed] px-5 py-2 text-xs font-semibold text-white hover:bg-[#2947e6]"
              >
                <Sliders className="h-3.5 w-3.5" /> Open in Studio
              </Link>
            </div>
          </div>

          <div className="space-y-3">
            {stems.map((stem) => {
              const anySolo = stems.some((s) => s.solo);
              const isAudible = anySolo ? stem.solo : !stem.muted;
              return (
                <div
                  key={stem.id}
                  className="grid grid-cols-1 gap-4 rounded-xl border border-[#252932] bg-[#161921] p-4 md:grid-cols-[240px_1fr] items-center"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: stem.color }} />
                        <span className="text-sm font-semibold text-white">{stem.label}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateStem(stem.id, { muted: !stem.muted })}
                          className={`h-7 w-7 rounded-md text-xs font-bold cursor-pointer ${
                            stem.muted ? "bg-red-500 text-white" : "bg-[#262b36] text-[#9ca3af] hover:text-white"
                          }`}
                        >
                          M
                        </button>
                        <button
                          type="button"
                          onClick={() => updateStem(stem.id, { solo: !stem.solo })}
                          className={`h-7 w-7 rounded-md text-xs font-bold cursor-pointer ${
                            stem.solo ? "bg-amber-400 text-black" : "bg-[#262b36] text-[#9ca3af] hover:text-white"
                          }`}
                        >
                          S
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {isAudible ? (
                        <Volume2 className="h-3.5 w-3.5 text-[#9ca3af]" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5 text-red-400" />
                      )}
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={stem.volume}
                        onChange={(e) => updateStem(stem.id, { volume: Number(e.target.value) })}
                        className="flex-1 accent-[#3b5bff]"
                        aria-label={`${stem.label} volume`}
                      />
                      <span className="font-mono text-[11px] text-[#9ca3af] w-8 text-right">
                        {Math.round(stem.volume * 100)}%
                      </span>
                    </div>
                  </div>

                  {/* True Per-Stem PCM Waveform Canvas */}
                  <div className="rounded-lg bg-[#0d0e11] px-2 py-1.5 border border-[#22252d]">
                    <WaveformCanvas
                      peaks={STEM_PEAKS[stem.id]}
                      color={stem.color}
                      playedColor="#ffffff"
                      progress={isPlaying ? (activeStep + 1) / 16 : 0}
                      height={54}
                      muted={!isAudible}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}

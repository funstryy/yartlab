"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Play, Square, Upload, CheckCircle2, AudioWaveform } from "lucide-react";
import { MASTERING_PRESETS, yartAudio } from "@/lib/audio-engine";
import {
  WaveformCanvas,
  computeGroovePeaks,
  extractAudioBufferPeaks,
} from "@/components/yart/real-waveform";

const DEMO_MIXES = [
  { id: "mix-1", title: "Midnight Cut (Unmastered)", genre: "Hip-Hop", bpm: 122, seed: 11 },
  { id: "mix-2", title: "Amber Tape Sketch", genre: "Lo-Fi", bpm: 86, seed: 14 },
  { id: "mix-3", title: "Hardware Floor Rough Bounce", genre: "House", bpm: 126, seed: 19 },
];

export default function MasteringPage() {
  const [selectedMix, setSelectedMix] = useState(DEMO_MIXES[0]);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [uploadedPeaks, setUploadedPeaks] = useState<Float32Array | null>(null);
  const [selectedPresetId, setSelectedPresetId] = useState(MASTERING_PRESETS[0].id);
  const [bypassed, setBypassed] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const mediaSourceRef = useRef<MediaElementAudioSourceNode | null>(null);

  const activePreset =
    MASTERING_PRESETS.find((p) => p.id === selectedPresetId) ?? MASTERING_PRESETS[0];

  const activePeaks = useMemo(() => {
    if (uploadedPeaks) {
      if (bypassed) return uploadedPeaks;
      const lifted = new Float32Array(uploadedPeaks.length);
      for (let i = 0; i < uploadedPeaks.length; i++) {
        lifted[i] = Math.min(0.96, Math.pow(uploadedPeaks[i], 0.78) * Math.min(1.18, activePreset.makeupGain));
      }
      return lifted;
    }
    return computeGroovePeaks(selectedMix.seed, 2, 260, !bypassed, activePreset.makeupGain);
  }, [uploadedPeaks, bypassed, activePreset.makeupGain, selectedMix.seed]);

  useEffect(() => {
    yartAudio.applyMasteringPreset(bypassed ? null : activePreset);
  }, [activePreset, bypassed]);

  useEffect(() => {
    return () => {
      yartAudio.stopPreview();
      yartAudio.applyMasteringPreset(null);
      if (uploadedUrl) URL.revokeObjectURL(uploadedUrl);
    };
  }, [uploadedUrl]);

  useEffect(() => {
    let rafId = 0;
    const render = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const { width, height } = canvas;
          ctx.fillStyle = "#0b0d11";
          ctx.fillRect(0, 0, width, height);
          const analyser = yartAudio.getAnalyser();
          if (analyser) {
            const data = new Uint8Array(analyser.frequencyBinCount);
            analyser.getByteFrequencyData(data);
            const bars = 64;
            const stride = Math.max(1, Math.floor(data.length / bars));
            const barW = width / bars - 2;
            for (let i = 0; i < bars; i++) {
              const v = data[i * stride] / 255;
              const h = Math.max(4, v * (height - 14));
              ctx.fillStyle = bypassed ? "#5a6372" : "#3b5bff";
              ctx.fillRect(i * (barW + 2), height - h, barW, h);
            }
          }
        }
      }
      rafId = window.requestAnimationFrame(render);
    };
    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [bypassed]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    yartAudio.stopPreview();
    setIsPlaying(false);
    if (uploadedUrl) URL.revokeObjectURL(uploadedUrl);
    setUploadedFileName(file.name);
    setUploadedUrl(URL.createObjectURL(file));

    const ctx = yartAudio.ensureContext();
    if (ctx) {
      try {
        const buf = await file.arrayBuffer();
        const decoded = await ctx.decodeAudioData(buf);
        setUploadedPeaks(extractAudioBufferPeaks(decoded, 260));
      } catch {
        setUploadedPeaks(null);
      }
    }
  };

  const togglePlayback = () => {
    yartAudio.ensureContext();
    yartAudio.applyMasteringPreset(bypassed ? null : activePreset);

    if (uploadedUrl && audioElRef.current) {
      const el = audioElRef.current;
      if (isPlaying) {
        el.pause();
        setIsPlaying(false);
      } else {
        const ctx = yartAudio.ensureContext();
        if (ctx && !mediaSourceRef.current) {
          const source = ctx.createMediaElementSource(el);
          const analyser = yartAudio.getAnalyser();
          source.connect(analyser ?? ctx.destination);
          mediaSourceRef.current = source;
        }
        void el.play();
        setIsPlaying(true);
      }
      return;
    }

    if (isPlaying) {
      yartAudio.stopPreview();
      setIsPlaying(false);
      return;
    }

    setIsPlaying(true);
    yartAudio.startGroovePreview(selectedMix.seed, selectedMix.bpm, () => setIsPlaying(false), 6);
  };

  return (
    <div className="min-h-[calc(100vh-56px)] bg-[#08080a] text-white">
      <section className="border-b border-white/[0.08] bg-[#0e0e13] py-14">
        <div className="mx-auto max-w-[1160px] px-5 sm:px-8 space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#121218] px-3 py-1 text-xs font-semibold text-[#a855f7] border border-white/[0.08]">
            <AudioWaveform className="h-3.5 w-3.5" /> Free Unlimited Mastering
          </span>
          <h1 className="text-[36px] leading-[44px] sm:text-[46px] sm:leading-[54px] font-medium tracking-[-0.025em]">
            Sound like a pro. Get instant results.
          </h1>
          <p className="max-w-2xl text-[16px] leading-[26px] text-white/60">
            Audition Universal, Fire, Clarity, and Tape mastering chains with real-time Web Audio EQ &amp; compression. Unlimited tracks, zero fees.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-[1160px] px-5 py-12 sm:px-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-5">
          <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#cbd5e1] bg-[#f8fafb] p-7 text-center cursor-pointer hover:border-[#a855f7] transition">
            <Upload className="h-6 w-6 text-[#a855f7] mb-2" />
            <span className="text-sm font-semibold text-white">
              {uploadedFileName ?? "Drop or upload WAV / MP3 / OGG"}
            </span>
            <span className="mt-1 text-xs text-white/60">Runs locally in Web Audio — 100% private</span>
            <input type="file" accept="audio/*" onChange={handleFileChange} className="sr-only" />
          </label>

          {uploadedUrl && (
            <audio ref={audioElRef} src={uploadedUrl} onEnded={() => setIsPlaying(false)} className="hidden" />
          )}

          <div className="space-y-2">
            <div className="text-xs font-semibold uppercase tracking-wider text-white/60">
              Or pick a built-in mix
            </div>
            {DEMO_MIXES.map((mix) => {
              const active = !uploadedFileName && selectedMix.id === mix.id;
              return (
                <button
                  key={mix.id}
                  type="button"
                  onClick={() => {
                    yartAudio.stopPreview();
                    setIsPlaying(false);
                    setUploadedFileName(null);
                    setUploadedUrl(null);
                    setSelectedMix(mix);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-left cursor-pointer ${
                    active
                      ? "border-[#222529] bg-[#222529] text-white"
                      : "border-white/[0.08] min-h-[calc(100vh-56px)] bg-[#08080a] text-white hover:bg-[#f8fafb]"
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold">{mix.title}</div>
                    <div className={`text-xs ${active ? "text-white/70" : "text-white/60"}`}>
                      {mix.genre} · {mix.bpm} BPM
                    </div>
                  </div>
                  {active && <CheckCircle2 className="h-4 w-4 text-white shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl bg-[#0e1014] p-6 text-white shadow-xl space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-full bg-[#1a1e28] p-1 text-xs font-medium">
              <button
                type="button"
                onClick={() => setBypassed(true)}
                className={`rounded-full px-4 py-1.5 cursor-pointer ${
                  bypassed ? "bg-[#121218] text-[#111317]" : "text-[#9ca3af] hover:text-white"
                }`}
              >
                Original
              </button>
              <button
                type="button"
                onClick={() => setBypassed(false)}
                className={`rounded-full px-4 py-1.5 cursor-pointer ${
                  !bypassed ? "bg-[#121218] text-[#111317]" : "text-[#9ca3af] hover:text-white"
                }`}
              >
                Mastered
              </button>
            </div>

            <button
              type="button"
              onClick={togglePlayback}
              className="inline-flex items-center gap-2 rounded-full bg-[#121218] px-6 py-2 text-sm font-semibold text-[#111317] hover:bg-[#e3e9ed] cursor-pointer"
            >
              {isPlaying ? <Square className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
              {isPlaying ? "Stop" : "Play"}
            </button>
          </div>

          <div className="rounded-xl border border-[#252a36] bg-[#14171f] px-3 py-2.5">
            <WaveformCanvas
              peaks={activePeaks}
              color={bypassed ? "#64748b" : "#3b5bff"}
              height={68}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            {MASTERING_PRESETS.map((preset) => {
              const selected = !bypassed && preset.id === selectedPresetId;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setBypassed(false);
                    setSelectedPresetId(preset.id);
                  }}
                  className={`rounded-xl border p-4 text-left cursor-pointer ${
                    selected
                      ? "border-[#a855f7] bg-[#7c3aed]/20"
                      : "border-[#252a36] bg-[#161922] hover:border-white/30"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{preset.name}</span>
                    <span className="font-mono text-xs text-[#9ca3af]">{preset.targetLufs}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#9ca3af]">{preset.tagline}</p>
                </button>
              );
            })}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between font-mono text-xs text-[#9ca3af]">
              <span>OUTPUT SPECTRUM</span>
              <span>{bypassed ? "BYPASSED" : `${activePreset.name.toUpperCase()} · ${activePreset.ratio}:1 COMP`}</span>
            </div>
            <canvas ref={canvasRef} width={640} height={140} className="w-full h-[140px] rounded-xl border border-[#252a36]" />
          </div>
        </div>
      </section>
    </div>
  );
}

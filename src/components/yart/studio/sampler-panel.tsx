"use client";

import React, { useEffect, useState } from "react";
import { Upload, Volume2 } from "lucide-react";
import { yartAudio } from "@/lib/audio-engine";
import type { FxModuleInstance } from "@/lib/plugins-and-presets";

interface PadItem {
  index: number;
  label: string;
  keyHint: string;
  color: string;
  pitch: number;
  gain: number;
  buffer?: AudioBuffer | null;
}

const DEFAULT_PADS: PadItem[] = [
  { index: 0, label: "808 Kick", keyHint: "1", color: "#3b5bff", pitch: 0, gain: 0.9 },
  { index: 1, label: "Crisp Snare", keyHint: "2", color: "#3b5bff", pitch: 0, gain: 0.85 },
  { index: 2, label: "Closed Hat", keyHint: "3", color: "#3b5bff", pitch: 0, gain: 0.75 },
  { index: 3, label: "Trap Clap", keyHint: "4", color: "#3b5bff", pitch: 0, gain: 0.85 },
  { index: 4, label: "Open Hat", keyHint: "Q", color: "#10b981", pitch: 0, gain: 0.75 },
  { index: 5, label: "Rim Perc", keyHint: "W", color: "#10b981", pitch: 0, gain: 0.8 },
  { index: 6, label: "Sub 808 C", keyHint: "E", color: "#10b981", pitch: 0, gain: 0.9 },
  { index: 7, label: "Chord Stab", keyHint: "R", color: "#10b981", pitch: 0, gain: 0.8 },
  { index: 8, label: "Vox Chop 1", keyHint: "A", color: "#a855f7", pitch: 0, gain: 0.85 },
  { index: 9, label: "Vox Chop 2", keyHint: "S", color: "#a855f7", pitch: 2, gain: 0.85 },
  { index: 10, label: "Rhodes Hit", keyHint: "D", color: "#a855f7", pitch: 0, gain: 0.8 },
  { index: 11, label: "Bell Pluck", keyHint: "F", color: "#a855f7", pitch: 0, gain: 0.8 },
  { index: 12, label: "Bass Slide", keyHint: "Z", color: "#f59e0b", pitch: -2, gain: 0.9 },
  { index: 13, label: "Perc Roll", keyHint: "X", color: "#f59e0b", pitch: 0, gain: 0.8 },
  { index: 14, label: "Pad Swell", keyHint: "C", color: "#f59e0b", pitch: 0, gain: 0.75 },
  { index: 15, label: "Riser FX", keyHint: "V", color: "#f59e0b", pitch: 4, gain: 0.75 },
];

interface SamplerPanelProps {
  fxChain?: FxModuleInstance[];
}

export function SamplerPanel({ fxChain }: SamplerPanelProps) {
  const [pads, setPads] = useState<PadItem[]>(DEFAULT_PADS);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [activePad, setActivePad] = useState<number | null>(null);

  const triggerPad = (pad: PadItem) => {
    setSelectedIdx(pad.index);
    setActivePad(pad.index);
    yartAudio.triggerSamplerPad(pad.index, {
      pitchSemitones: pad.pitch,
      gain: pad.gain,
      customBuffer: pad.buffer ?? null,
      fxChain,
    });
    window.setTimeout(() => setActivePad((cur) => (cur === pad.index ? null : cur)), 140);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const found = pads.find((p) => p.keyHint.toLowerCase() === e.key.toLowerCase());
      if (found) {
        triggerPad(found);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const selectedPad = pads[selectedIdx];

  const handleLoadSample = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const ctx = yartAudio.ensureContext();
    if (!ctx) return;
    try {
      const buf = await ctx.decodeAudioData(await file.arrayBuffer());
      const cleanName = file.name.replace(/\.[^.]+$/, "").slice(0, 14);
      setPads((prev) =>
        prev.map((p) => (p.index === selectedIdx ? { ...p, label: cleanName, buffer: buf } : p)),
      );
      yartAudio.triggerSamplerPad(selectedIdx, {
        pitchSemitones: selectedPad.pitch,
        gain: selectedPad.gain,
        customBuffer: buf,
        fxChain,
      });
    } catch {
      // ignore unsupported codec
    }
  };

  return (
    <div className="flex h-full gap-4">
      {/* 16-PAD BANDLAB SAMPLER GRID */}
      <div className="grid grid-cols-4 gap-1.5 flex-1 max-w-[540px]">
        {pads.map((pad) => {
          const isSelected = pad.index === selectedIdx;
          const isLit = pad.index === activePad;
          return (
            <button
              key={pad.index}
              type="button"
              onMouseDown={() => triggerPad(pad)}
              style={{
                borderColor: isLit ? "#ffffff" : isSelected ? pad.color : "#262a35",
                backgroundColor: isLit ? pad.color : `${pad.color}1f`,
              }}
              className="rounded-lg border px-2 py-1.5 text-left flex flex-col justify-between transition cursor-pointer"
            >
              <div className="flex items-center justify-between text-[9px] font-mono text-[#c7cdd8]">
                <span>PAD {pad.index + 1}</span>
                <span className="rounded bg-black/40 px-1 text-white">{pad.keyHint}</span>
              </div>
              <div className="truncate text-[11px] font-semibold text-white">{pad.label}</div>
            </button>
          );
        })}
      </div>

      {/* SELECTED PAD INSPECTOR */}
      <div className="w-[260px] shrink-0 rounded-xl border border-[#252935] bg-[#14161e] p-3 flex flex-col justify-between">
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">
              Pad {selectedPad.index + 1}: {selectedPad.label}
            </span>
            <Volume2 className="h-3.5 w-3.5 text-[#3b5bff]" />
          </div>

          <label className="block text-[11px] text-[#9aa0ab]">
            <div className="flex justify-between mb-1">
              <span>Pitch</span>
              <span className="font-mono text-white">{selectedPad.pitch > 0 ? `+${selectedPad.pitch}` : selectedPad.pitch} st</span>
            </div>
            <input
              type="range"
              min={-12}
              max={12}
              step={1}
              value={selectedPad.pitch}
              onChange={(e) => {
                const pitch = Number(e.target.value);
                setPads((prev) => prev.map((p) => (p.index === selectedIdx ? { ...p, pitch } : p)));
              }}
              className="w-full h-1 accent-[#3b5bff]"
            />
          </label>

          <label className="block text-[11px] text-[#9aa0ab]">
            <div className="flex justify-between mb-1">
              <span>Pad Gain</span>
              <span className="font-mono text-white">{Math.round(selectedPad.gain * 100)}%</span>
            </div>
            <input
              type="range"
              min={0.1}
              max={1.2}
              step={0.05}
              value={selectedPad.gain}
              onChange={(e) => {
                const gain = Number(e.target.value);
                setPads((prev) => prev.map((p) => (p.index === selectedIdx ? { ...p, gain } : p)));
              }}
              className="w-full h-1 accent-[#3b5bff]"
            />
          </label>
        </div>

        <label className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-[#363b4b] bg-[#0f1117] py-2 text-[11px] font-medium text-[#c7cdd8] hover:border-[#3b5bff] hover:text-white cursor-pointer">
          <Upload className="h-3.5 w-3.5 text-[#3b5bff]" />
          Load Audio onto Pad {selectedPad.index + 1}
          <input type="file" accept="audio/*" onChange={handleLoadSample} className="sr-only" />
        </label>
      </div>
    </div>
  );
}

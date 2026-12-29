"use client";

import React, { useMemo, useState } from "react";
import { Mic, ZoomIn, ZoomOut, RotateCcw, Sparkles, X } from "lucide-react";
import { WaveformCanvas, computeGroovePeaks } from "@/components/yart/real-waveform";
import type { DawTrack, TimelineClip } from "@/lib/projects-store";

interface AudioRegionEditorProps {
  track: DawTrack;
  clip?: TimelineClip;
  rawPeaks?: Float32Array;
  smoothStep: number;
  totalBars: number;
  onSeekStep: (step: number) => void;
  onOpenAutoPitch: () => void;
  onClose: () => void;
}

export function AudioRegionEditor({
  track,
  clip,
  rawPeaks,
  smoothStep,
  totalBars,
  onSeekStep,
  onOpenAutoPitch,
  onClose,
}: AudioRegionEditorProps) {
  const [pitchShift, setPitchShift] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [regionGainDb, setRegionGainDb] = useState(0);
  const [reversed, setReversed] = useState(false);
  const [editorZoom, setEditorZoom] = useState(1);

  const editorBarWidth = Math.round(76 * editorZoom);
  const activeClip = clip ?? track.clips[0];
  const regionName = activeClip?.name ?? track.name;
  const startBar = activeClip?.startBar ?? 0;
  const lengthBars = activeClip?.lengthBars ?? 4;

  const displayPeaks = useMemo(() => {
    const base = rawPeaks ?? computeGroovePeaks(startBar + 5, Math.max(2, Math.ceil(lengthBars)), 320, false);
    const gainLinear = Math.pow(10, regionGainDb / 20);
    const out = new Float32Array(base.length);
    for (let i = 0; i < base.length; i++) {
      const srcIdx = reversed ? base.length - 1 - i : i;
      out[i] = Math.min(1, base[srcIdx] * gainLinear);
    }
    return out;
  }, [rawPeaks, startBar, lengthBars, regionGainDb, reversed]);

  return (
    <div className="flex h-full min-h-0 -m-3 select-none">
      {/* LEFT BANDLAB REGION INSPECTOR (image.png) */}
      <div className="w-[232px] shrink-0 border-r border-[#2e1f4d] bg-[#100920] p-3 flex flex-col justify-between gap-2 overflow-y-auto">
        {/* Track / Region Header */}
        <div className="flex items-center gap-2 border-b border-[#251842] pb-2">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="text-[#9b89c4] hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
          </button>
          <Mic className="h-3.5 w-3.5 text-[#c084fc] shrink-0" />
          <span className="truncate text-xs font-semibold text-white">{regionName}</span>
        </div>

        {/* Pitch Shift */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#b6a6d9]">
            <span>Pitch Shift</span>
            <span className="font-mono text-white">
              {pitchShift > 0 ? `+${pitchShift}` : pitchShift} st
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-[#2a1c47] bg-[#170f2b] px-2 h-7">
            <button
              type="button"
              onClick={() => setPitchShift((p) => Math.max(-12, p - 1))}
              className="px-2 text-sm font-bold text-[#c9bce8] hover:text-white cursor-pointer"
            >
              −
            </button>
            <button
              type="button"
              onClick={() => setPitchShift(0)}
              className="font-mono text-[11px] text-white/80 hover:text-white cursor-pointer"
              title="Reset pitch shift"
            >
              {pitchShift === 0 ? "0 st" : `${pitchShift > 0 ? "+" : ""}${pitchShift} st`}
            </button>
            <button
              type="button"
              onClick={() => setPitchShift((p) => Math.min(12, p + 1))}
              className="px-2 text-sm font-bold text-[#c9bce8] hover:text-white cursor-pointer"
            >
              +
            </button>
          </div>
        </div>

        {/* Playback Rate (Speed) */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#b6a6d9]">
            <span>Playback Rate (Speed)</span>
            <span className="font-mono text-white">{playbackRate.toFixed(2)}x</span>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-[#2a1c47] bg-[#170f2b] px-2 h-7">
            <button
              type="button"
              onClick={() => setPlaybackRate((r) => Math.max(0.5, Number((r - 0.05).toFixed(2))))}
              className="px-2 text-sm font-bold text-[#c9bce8] hover:text-white cursor-pointer"
            >
              −
            </button>
            <button
              type="button"
              onClick={() => setPlaybackRate(1)}
              className="font-mono text-[11px] text-white/80 hover:text-white cursor-pointer"
              title="Reset speed"
            >
              {playbackRate.toFixed(2)}x
            </button>
            <button
              type="button"
              onClick={() => setPlaybackRate((r) => Math.min(2, Number((r + 0.05).toFixed(2))))}
              className="px-2 text-sm font-bold text-[#c9bce8] hover:text-white cursor-pointer"
            >
              +
            </button>
          </div>
        </div>

        {/* Region Gain */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] text-[#b6a6d9]">
            <span>Region Gain</span>
            <span className="font-mono text-white">
              {regionGainDb >= 0 ? `+${regionGainDb.toFixed(1)}` : regionGainDb.toFixed(1)} dB
            </span>
          </div>
          <input
            type="range"
            min={-18}
            max={12}
            step={0.5}
            value={regionGainDb}
            onChange={(e) => setRegionGainDb(Number(e.target.value))}
            aria-label="Region Gain"
            className="w-full h-1 accent-[#a855f7]"
          />
        </div>

        {/* Reverse & Retune Buttons */}
        <div className="grid grid-cols-2 gap-1.5 pt-0.5">
          <button
            type="button"
            onClick={() => setReversed((r) => !r)}
            className={`inline-flex h-7 items-center justify-center gap-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
              reversed
                ? "bg-[#7c3aed] text-white"
                : "border border-[#322059] bg-[#18102b] text-[#d8c7ff] hover:border-[#a855f7]"
            }`}
          >
            <RotateCcw className="h-3 w-3" /> Reverse
          </button>
          <button
            type="button"
            onClick={onOpenAutoPitch}
            className="inline-flex h-7 items-center justify-center gap-1 rounded-full border border-[#322059] bg-[#18102b] text-[11px] font-semibold text-[#d8c7ff] hover:border-[#a855f7] hover:text-white cursor-pointer"
          >
            <Sparkles className="h-3 w-3 text-[#c084fc]" /> Retune
          </button>
        </div>
      </div>

      {/* RIGHT: BANDLAB LARGE AUDIO REGION WAVEFORM CANVAS (image.png) */}
      <div className="flex-1 flex flex-col min-w-0 overflow-x-auto bg-[#090512] relative">
        {/* Editor Ruler + Zoom Controls */}
        <div className="sticky top-0 z-20 flex h-7 items-center border-b border-[#251842] bg-[#100920]">
          <div
            className="relative flex h-full cursor-ew-resize"
            style={{ width: totalBars * editorBarWidth }}
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const step = Math.max(0, Math.min(totalBars * 16, ((e.clientX - rect.left) / editorBarWidth) * 16));
              onSeekStep(step);
            }}
          >
            {Array.from({ length: totalBars }, (_, bar) => (
              <div
                key={bar}
                style={{ width: editorBarWidth }}
                className="flex items-end border-r border-[#23173d] px-1.5 pb-1 font-mono text-[10px] text-[#9b89c4]"
              >
                {bar + 1}
              </div>
            ))}
          </div>
          <div className="sticky right-0 z-30 flex items-center gap-1 border-l border-[#251842] bg-[#100920] px-2 h-full">
            <button
              type="button"
              onClick={() => setEditorZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
              aria-label="Zoom out editor"
              className="p-1 text-[#b6a6d9] hover:text-white cursor-pointer"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setEditorZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
              aria-label="Zoom in editor"
              className="p-1 text-[#b6a6d9] hover:text-white cursor-pointer"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Full-Height Waveform Region */}
        <div
          className="relative flex-1 min-h-0"
          style={{ width: totalBars * editorBarWidth }}
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const step = Math.max(0, Math.min(totalBars * 16, ((e.clientX - rect.left) / editorBarWidth) * 16));
            onSeekStep(step);
          }}
        >
          {/* Subtle bar gridlines */}
          <div className="absolute inset-0 flex pointer-events-none">
            {Array.from({ length: totalBars }, (_, bar) => (
              <div key={bar} style={{ width: editorBarWidth }} className="h-full border-r border-[#1c1233]" />
            ))}
          </div>

          {/* Large Colored Audio Region Block (BandLab image.png) */}
          {activeClip ? (
            <div
              style={{
                left: startBar * editorBarWidth,
                width: Math.max(120, lengthBars * editorBarWidth),
                backgroundColor: `${track.color}38`,
                borderColor: track.color,
              }}
              className="absolute top-2 bottom-2 rounded-lg border overflow-hidden flex flex-col shadow-lg"
            >
              <div
                style={{ backgroundColor: `${track.color}cc` }}
                className="flex items-center justify-between px-2.5 py-1 text-[11px] font-semibold text-white shrink-0"
              >
                <span className="truncate">{regionName}</span>
                <span className="font-mono text-[10px] opacity-85">
                  {reversed ? "Reversed · " : ""}
                  {lengthBars.toFixed(1)} bars
                </span>
              </div>
              <div className="flex-1 flex items-center px-1 overflow-hidden">
                <WaveformCanvas peaks={displayPeaks} color={track.color} height={152} muted={track.muted} />
              </div>
            </div>
          ) : (
            <div className="absolute inset-0 flex items-center justify-center text-xs text-[#9b89c4]">
              Click any bar on the timeline or hit Record (R) to create an audio region to edit here.
            </div>
          )}

          {/* White Playhead Line */}
          <div
            className="pointer-events-none absolute top-0 bottom-0 z-10 w-[1.5px] bg-white shadow-[0_0_8px_rgba(255,255,255,0.8)]"
            style={{ left: (smoothStep / 16) * editorBarWidth }}
          />
        </div>
      </div>
    </div>
  );
}

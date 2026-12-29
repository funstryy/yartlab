"use client";

import React, { useMemo, useState } from "react";
import { Mic, ZoomIn, ZoomOut, RotateCcw, Sparkles, X, Wand2, RefreshCw } from "lucide-react";
import { WaveformCanvas, computeGroovePeaks } from "@/components/yart/real-waveform";
import type { DawTrack, TimelineClip } from "@/lib/projects-store";

interface AudioRegionEditorProps {
  track: DawTrack;
  clip?: TimelineClip;
  rawPeaks?: Float32Array;
  smoothStep: number;
  totalBars: number;
  onSeekStep: (step: number) => void;
  onUpdateClip?: (clipId: string, patch: Partial<TimelineClip>) => void;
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
  onUpdateClip,
  onOpenAutoPitch,
  onClose,
}: AudioRegionEditorProps) {
  const [editorZoom, setEditorZoom] = useState(1);

  const activeClip = clip ?? track.clips[0];
  const clipId = activeClip?.id ?? "";
  const pitchShift = activeClip?.pitchShift ?? 0;
  const playbackRate = activeClip?.playbackRate ?? 1;
  const regionGainDb = activeClip?.gainDb ?? 0;
  const reversed = Boolean(activeClip?.reversed);
  const fadeInSec = activeClip?.fadeInSec ?? 0;
  const fadeOutSec = activeClip?.fadeOutSec ?? 0;

  const patchClip = (patch: Partial<TimelineClip>) => {
    if (!clipId || !onUpdateClip) return;
    onUpdateClip(clipId, patch);
  };

  const editorBarWidth = Math.round(76 * editorZoom);
  const regionName = activeClip?.name ?? track.name;
  const startBar = activeClip?.startBar ?? 0;
  const lengthBars = activeClip?.lengthBars ?? 4;

  const handleNormalize = () => {
    if (!rawPeaks || rawPeaks.length === 0) {
      patchClip({ gainDb: 3 });
      return;
    }
    let peak = 0;
    for (let i = 0; i < rawPeaks.length; i++) {
      const v = Math.abs(rawPeaks[i]);
      if (v > peak) peak = v;
    }
    if (peak < 0.001) return;
    // Target -1 dBFS (0.891 linear)
    const targetDb = Math.max(-18, Math.min(12, Number((20 * Math.log10(0.891 / peak)).toFixed(1))));
    patchClip({ gainDb: targetDb });
  };

  const handleResetAll = () => {
    patchClip({
      pitchShift: 0,
      playbackRate: 1,
      gainDb: 0,
      reversed: false,
      fadeInSec: 0,
      fadeOutSec: 0,
    });
  };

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
      {/* LEFT BANDLAB REGION INSPECTOR */}
      <div className="w-[244px] shrink-0 border-r border-[#2e1f4d] bg-[#100920] p-3 flex flex-col justify-between gap-2 overflow-y-auto">
        <div className="space-y-2.5">
          {/* Track / Region Header */}
          <div className="flex items-center justify-between gap-2 border-b border-[#251842] pb-2">
            <div className="flex items-center gap-2 min-w-0">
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
            <button
              type="button"
              onClick={handleResetAll}
              title="Reset all region edits"
              className="text-[10px] text-[#9b89c4] hover:text-white flex items-center gap-0.5 cursor-pointer shrink-0"
            >
              <RefreshCw className="h-2.5 w-2.5" /> Reset
            </button>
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
                onClick={() => patchClip({ pitchShift: Math.max(-12, pitchShift - 1) })}
                className="px-2 text-sm font-bold text-[#c9bce8] hover:text-white cursor-pointer"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => patchClip({ pitchShift: 0 })}
                className="font-mono text-[11px] text-white/80 hover:text-white cursor-pointer"
                title="Reset pitch shift"
              >
                {pitchShift === 0 ? "0 st" : `${pitchShift > 0 ? "+" : ""}${pitchShift} st`}
              </button>
              <button
                type="button"
                onClick={() => patchClip({ pitchShift: Math.min(12, pitchShift + 1) })}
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
                onClick={() => patchClip({ playbackRate: Math.max(0.5, Number((playbackRate - 0.05).toFixed(2))) })}
                className="px-2 text-sm font-bold text-[#c9bce8] hover:text-white cursor-pointer"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => patchClip({ playbackRate: 1 })}
                className="font-mono text-[11px] text-white/80 hover:text-white cursor-pointer"
                title="Reset speed"
              >
                {playbackRate.toFixed(2)}x
              </button>
              <button
                type="button"
                onClick={() => patchClip({ playbackRate: Math.min(2, Number((playbackRate + 0.05).toFixed(2))) })}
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
              onChange={(e) => patchClip({ gainDb: Number(e.target.value) })}
              aria-label="Region Gain"
              className="w-full h-1 accent-[#a855f7]"
            />
          </div>

          {/* Fade In / Fade Out */}
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-[10px] text-[#b6a6d9]">
                <span>Fade In</span>
                <span className="font-mono text-white">{fadeInSec.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={4}
                step={0.1}
                value={fadeInSec}
                onChange={(e) => patchClip({ fadeInSec: Number(e.target.value) })}
                aria-label="Fade In"
                className="w-full h-1 accent-[#c084fc]"
              />
            </div>
            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-[10px] text-[#b6a6d9]">
                <span>Fade Out</span>
                <span className="font-mono text-white">{fadeOutSec.toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={4}
                step={0.1}
                value={fadeOutSec}
                onChange={(e) => patchClip({ fadeOutSec: Number(e.target.value) })}
                aria-label="Fade Out"
                className="w-full h-1 accent-[#c084fc]"
              />
            </div>
          </div>

          {/* Reverse, Normalize & Retune Buttons */}
          <div className="grid grid-cols-3 gap-1 pt-0.5">
            <button
              type="button"
              onClick={() => patchClip({ reversed: !reversed })}
              className={`inline-flex h-7 items-center justify-center gap-1 rounded-full text-[10px] font-semibold transition cursor-pointer ${
                reversed
                  ? "bg-[#7c3aed] text-white"
                  : "border border-[#322059] bg-[#18102b] text-[#d8c7ff] hover:border-[#a855f7]"
              }`}
            >
              <RotateCcw className="h-3 w-3" /> Rev
            </button>
            <button
              type="button"
              onClick={handleNormalize}
              className="inline-flex h-7 items-center justify-center gap-1 rounded-full border border-[#322059] bg-[#18102b] text-[10px] font-semibold text-[#d8c7ff] hover:border-[#a855f7] hover:text-white cursor-pointer"
              title="Normalize peak to -1 dBFS"
            >
              <Wand2 className="h-3 w-3 text-[#c084fc]" /> Norm
            </button>
            <button
              type="button"
              onClick={onOpenAutoPitch}
              className="inline-flex h-7 items-center justify-center gap-1 rounded-full border border-[#322059] bg-[#18102b] text-[10px] font-semibold text-[#d8c7ff] hover:border-[#a855f7] hover:text-white cursor-pointer"
            >
              <Sparkles className="h-3 w-3 text-[#c084fc]" /> Tune
            </button>
          </div>
        </div>
      </div>

      {/* RIGHT: BANDLAB LARGE AUDIO REGION WAVEFORM CANVAS */}
      <div className="flex-1 flex flex-col min-w-0 overflow-x-auto bg-[#090512] relative">
        <div
          className="relative flex flex-col flex-1 min-h-0"
          style={{ width: `${Math.max(760, totalBars * editorBarWidth)}px` }}
        >
          {/* Ruler */}
          <div
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const barFloat = Math.max(0, (e.clientX - rect.left) / editorBarWidth);
              onSeekStep(barFloat * 4);
            }}
            className="h-7 shrink-0 border-b border-[#251842] bg-[#0e081c] flex relative cursor-pointer"
          >
            {Array.from({ length: totalBars }, (_, bar) => (
              <div
                key={bar}
                style={{ width: `${editorBarWidth}px` }}
                className="shrink-0 border-r border-[#201438] px-1.5 flex items-end pb-1 text-[10px] font-mono text-[#7c6ba3]"
              >
                {bar + 1}
              </div>
            ))}
          </div>

          {/* Large Waveform Region Area */}
          <div
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const barFloat = Math.max(0, (e.clientX - rect.left) / editorBarWidth);
              onSeekStep(barFloat * 4);
            }}
            className="relative flex-1 min-h-[140px] cursor-pointer"
            style={{
              backgroundImage: `repeating-linear-gradient(to right, transparent 0, transparent ${editorBarWidth - 1}px, rgba(168,85,247,0.08) ${editorBarWidth - 1}px, rgba(168,85,247,0.08) ${editorBarWidth}px)`,
            }}
          >
            {/* Center zero-crossing line */}
            <div className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/10" />

            {/* Region Waveform Block */}
            {activeClip ? (
              <div
                style={{
                  left: `${startBar * editorBarWidth}px`,
                  width: `${Math.max(40, lengthBars * editorBarWidth)}px`,
                }}
                className="absolute top-3 bottom-3 rounded-lg overflow-hidden border border-[#a855f7]/60 bg-[#2b1452]/55"
              >
                <div className="h-5 px-2 flex items-center justify-between bg-[#5b21b6]/80 text-[10px] font-semibold text-white">
                  <span className="truncate">{regionName}</span>
                  <span className="font-mono text-[9px] text-[#e9d5ff] shrink-0">
                    {reversed ? "REV · " : ""}
                    {pitchShift !== 0 ? `${pitchShift > 0 ? "+" : ""}${pitchShift}st · ` : ""}
                    {playbackRate !== 1 ? `${playbackRate.toFixed(2)}x · ` : ""}
                    {regionGainDb !== 0 ? `${regionGainDb > 0 ? "+" : ""}${regionGainDb.toFixed(1)}dB` : "0 dB"}
                  </span>
                </div>
                <div className="relative h-[calc(100%-20px)] w-full">
                  <WaveformCanvas
                    peaks={displayPeaks}
                    color="#d8b4fe"
                  />
                  {/* Visual Fade-In / Fade-Out overlays */}
                  {fadeInSec > 0 && (
                    <div
                      style={{
                        width: `${Math.min(45, fadeInSec * 12)}%`,
                        clipPath: "polygon(0 0, 100% 0, 0 100%)",
                      }}
                      className="pointer-events-none absolute inset-y-0 left-0 bg-black/55 border-r border-[#c084fc]/60"
                    />
                  )}
                  {fadeOutSec > 0 && (
                    <div
                      style={{
                        width: `${Math.min(45, fadeOutSec * 12)}%`,
                        clipPath: "polygon(0 0, 100% 0, 100% 100%)",
                      }}
                      className="pointer-events-none absolute inset-y-0 right-0 bg-black/55 border-l border-[#c084fc]/60"
                    />
                  )}
                </div>
              </div>
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-xs text-[#8f7cb8]">
                No audio region recorded on this track yet — hit Record to capture vocals.
              </div>
            )}

            {/* Continuous Playhead Line */}
            <div
              style={{ left: `${(smoothStep / 4) * editorBarWidth}px` }}
              className="pointer-events-none absolute top-0 bottom-0 z-20 w-[1.5px] bg-white shadow-[0_0_8px_rgba(255,255,255,0.85)]"
            />
          </div>
        </div>

        {/* Bottom-right Zoom Controls */}
        <div className="sticky right-3 bottom-2 self-end mr-3 mb-2 flex items-center gap-1 rounded-full border border-[#322059] bg-[#140b28]/95 px-2 py-1 z-30">
          <button
            type="button"
            onClick={() => setEditorZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
            aria-label="Zoom out region editor"
            className="p-0.5 text-[#c9bce8] hover:text-white cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="font-mono text-[10px] text-[#b6a6d9] w-9 text-center">
            {Math.round(editorZoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setEditorZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
            aria-label="Zoom in region editor"
            className="p-0.5 text-[#c9bce8] hover:text-white cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

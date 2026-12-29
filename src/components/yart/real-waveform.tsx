"use client";

import React, { useEffect, useRef } from "react";
import type { DrumRows, MidiNote } from "@/lib/projects-store";

/**
 * Generates deterministic, physically realistic acoustic PCM peak envelopes
 * matching the exact drum hits or musical groove so waveforms reflect real transients
 * (kick punch, snare burst, hi-hat tick, sustained bass, melodic phrasing).
 */
export function computeDrumClipPeaks(
  pattern: DrumRows,
  lengthBars: number,
  samplesPerBar = 96,
): Float32Array {
  const total = Math.max(32, lengthBars * samplesPerBar);
  const peaks = new Float32Array(total);
  const samplesPerStep = samplesPerBar / 16;

  for (let bar = 0; bar < lengthBars; bar++) {
    for (let step = 0; step < 16; step++) {
      const start = Math.floor((bar * 16 + step) * samplesPerStep);

      const addTransient = (amp: number, decaySamples: number, roughness: number) => {
        for (let k = 0; k < decaySamples && start + k < total; k++) {
          const env = amp * Math.exp(-k / Math.max(1, decaySamples * 0.34));
          const micro = 1 - roughness + roughness * Math.abs(Math.sin((start + k) * 1.9 + step));
          const val = Math.min(1, env * micro);
          if (val > peaks[start + k]) peaks[start + k] = val;
        }
      };

      if (pattern.kick[step]) addTransient(0.96, Math.ceil(samplesPerStep * 1.4), 0.12);
      if (pattern.snare[step]) addTransient(0.84, Math.ceil(samplesPerStep * 1.05), 0.38);
      if (pattern.clap[step]) addTransient(0.76, Math.ceil(samplesPerStep * 0.9), 0.45);
      if (pattern.openhat[step]) addTransient(0.46, Math.ceil(samplesPerStep * 1.25), 0.5);
      if (pattern.hihat[step]) addTransient(0.36, Math.ceil(samplesPerStep * 0.48), 0.45);
      if (pattern.perc[step]) addTransient(0.54, Math.ceil(samplesPerStep * 0.62), 0.25);
    }
  }

  return peaks;
}

/**
 * Computes realistic PCM peak envelope for a musical groove (matching startGroovePreview)
 * with optional mastering compression lift when mastered = true.
 */
const groovePeakCache = new Map<string, Float32Array>();

export function computeGroovePeaks(
  seed: number,
  bars = 2,
  bins = 220,
  mastered = false,
  makeupBoost = 1.0,
): Float32Array {
  const cacheKey = `${seed}:${bars}:${bins}:${mastered ? 1 : 0}:${makeupBoost}`;
  const cached = groovePeakCache.get(cacheKey);
  if (cached) return cached;

  const peaks = new Float32Array(bins);
  const totalSteps = bars * 16;
  const binsPerStep = bins / totalSteps;

  for (let step = 0; step < totalSteps; step++) {
    const start = Math.floor(step * binsPerStep);
    const hasKick = step % 4 === 0 || (seed % 2 === 0 && step % 16 === 10);
    const hasSnare = step % 8 === 4;
    const hasHat = step % 2 === 0 || (seed % 3 === 0 && step % 4 === 3);
    const hasBass = (step + seed) % 4 === 0;
    const hasSynth = (step * 3 + seed) % 5 === 0;

    const span = Math.ceil(binsPerStep * 1.6);
    for (let k = 0; k < span && start + k < bins; k++) {
      const t = k / Math.max(1, binsPerStep);
      let amp = 0.04;
      if (hasKick) amp = Math.max(amp, 0.88 * Math.exp(-t * 1.4));
      if (hasSnare) amp = Math.max(amp, 0.78 * Math.exp(-t * 1.9) * (0.75 + 0.25 * Math.sin(k * 2.7)));
      if (hasBass) amp = Math.max(amp, 0.56 * Math.exp(-t * 0.85));
      if (hasSynth) amp = Math.max(amp, 0.46 * Math.exp(-t * 1.1));
      if (hasHat && t < 0.45) amp = Math.max(amp, 0.34 * Math.exp(-t * 3.8));

      // Mastering compressor visibly lifts body & limits peaks near ceiling
      if (mastered) {
        amp = Math.min(0.96, Math.pow(amp, 0.72) * Math.min(1.18, makeupBoost));
      } else {
        amp = Math.min(0.76, amp * 0.82);
      }

      if (amp > peaks[start + k]) peaks[start + k] = amp;
    }
  }
  if (groovePeakCache.size > 120) groovePeakCache.clear();
  groovePeakCache.set(cacheKey, peaks);
  return peaks;
}

/**
 * Computes distinct, musically accurate stem waveforms matching startStemSplitPreview:
 * - vocals: melodic phrases with clear silent breaths
 * - drums: sharp kick/snare/hat transient spikes
 * - bass: dense low-end sustained notes on beats 0, 6, 10, 14
 * - other: smooth warm chord swells on beats 0, 4, 8, 12
 */
export function computeStemPeaks(
  stem: "vocals" | "drums" | "bass" | "other",
  bins = 240,
): Float32Array {
  const peaks = new Float32Array(bins);
  const steps = 32;
  const bps = bins / steps;

  for (let step = 0; step < steps; step++) {
    const s = step % 16;
    const start = Math.floor(step * bps);

    if (stem === "drums") {
      const hit =
        s % 4 === 0 || s === 10
          ? { a: 0.95, d: 1.3 }
          : s === 4 || s === 12
            ? { a: 0.84, d: 1.0 }
            : s % 2 === 0
              ? { a: 0.36, d: 0.45 }
              : null;
      if (hit) {
        const len = Math.ceil(bps * hit.d);
        for (let k = 0; k < len && start + k < bins; k++) {
          const val = hit.a * Math.exp(-k / Math.max(1, len * 0.3));
          if (val > peaks[start + k]) peaks[start + k] = val;
        }
      }
    } else if (stem === "bass") {
      if (s === 0 || s === 6 || s === 10 || s === 14) {
        const len = Math.ceil(bps * 2.2);
        for (let k = 0; k < len && start + k < bins; k++) {
          const val = 0.82 * Math.exp(-k / Math.max(1, len * 0.65)) * (0.88 + 0.12 * Math.sin(k * 0.8));
          if (val > peaks[start + k]) peaks[start + k] = val;
        }
      }
    } else if (stem === "other") {
      if (s === 0 || s === 4 || s === 8 || s === 12) {
        const len = Math.ceil(bps * 3.6);
        for (let k = 0; k < len && start + k < bins; k++) {
          const attack = Math.min(1, k / Math.max(1, bps * 0.35));
          const decay = Math.exp(-k / Math.max(1, len * 0.85));
          const val = 0.68 * attack * decay;
          if (val > peaks[start + k]) peaks[start + k] = val;
        }
      }
    } else {
      // vocals: phrasing on 2, 5, 9, 13 with natural breath gaps
      if (s === 2 || s === 5 || s === 9 || s === 13) {
        const len = Math.ceil(bps * 1.9);
        for (let k = 0; k < len && start + k < bins; k++) {
          const env = Math.sin((k / len) * Math.PI);
          const vibrato = 0.72 + 0.28 * Math.abs(Math.sin(k * 1.4 + s));
          const val = 0.78 * env * vibrato;
          if (val > peaks[start + k]) peaks[start + k] = val;
        }
      }
    }
  }
  return peaks;
}

/**
 * Extracts real peak buckets directly from a decoded browser AudioBuffer.
 */
export function extractAudioBufferPeaks(buffer: AudioBuffer, bins = 240): Float32Array {
  const channel = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(channel.length / bins));
  const peaks = new Float32Array(bins);
  for (let i = 0; i < bins; i++) {
    const start = i * blockSize;
    let max = 0;
    for (let j = 0; j < blockSize && start + j < channel.length; j += 4) {
      const abs = Math.abs(channel[start + j]);
      if (abs > max) max = abs;
    }
    peaks[i] = max;
  }
  return peaks;
}

interface WaveformCanvasProps {
  peaks: Float32Array;
  color: string;
  playedColor?: string;
  progress?: number; // 0..1
  height?: number;
  muted?: boolean;
  className?: string;
  onSeek?: (progress: number) => void;
}

/**
 * Crisp Retina-DPI symmetric PCM audio waveform rendered on <canvas>.
 * Draws true thin 1.5px peak lines mirrored around the 0 dB center axis.
 */
export function WaveformCanvas({
  peaks,
  color,
  playedColor,
  progress = 0,
  height = 48,
  muted = false,
  className = "",
  onSeek,
}: WaveformCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(80, Math.floor(rect.width || 300));
    const cssH = Math.max(20, height);

    if (canvas.width !== Math.floor(cssW * dpr) || canvas.height !== Math.floor(cssH * dpr)) {
      canvas.width = Math.floor(cssW * dpr);
      canvas.height = Math.floor(cssH * dpr);
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    const midY = cssH / 2;
    const maxAmp = midY - 2;
    const n = peaks.length;

    // Subtle 0dB centerline
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(0, midY - 0.5, cssW, 1);

    // Draw crisp dense peak bars (2px pitch, 1.3px bar)
    const barCount = Math.min(n, Math.floor(cssW / 2));
    const step = n / Math.max(1, barCount);
    const pitch = cssW / Math.max(1, barCount);
    const barW = Math.max(1, Math.min(1.6, pitch * 0.68));

    ctx.globalAlpha = muted ? 0.32 : 0.92;

    for (let i = 0; i < barCount; i++) {
      const idx = Math.min(n - 1, Math.floor(i * step));
      const amp = Math.max(0.03, Math.min(1, peaks[idx]));
      const h = Math.max(1.5, amp * maxAmp);
      const x = i * pitch;
      const frac = i / Math.max(1, barCount);

      ctx.fillStyle = playedColor && progress > 0 && frac <= progress ? playedColor : color;
      ctx.fillRect(x, midY - h, barW, h * 2);
    }

    ctx.restore();
  }, [peaks, color, playedColor, progress, height, muted]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!onSeek) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    onSeek(ratio);
  };

  return (
    <canvas
      ref={canvasRef}
      onClick={handleClick}
      style={{ height }}
      className={`block w-full ${onSeek ? "cursor-pointer" : ""} ${className}`}
    />
  );
}

interface MidiClipCanvasProps {
  notes: MidiNote[];
  lengthBars: number;
  color: string;
  height?: number;
  muted?: boolean;
}

/**
 * Renders exact 1:1 horizontal MIDI note bars inside a Studio timeline clip
 * at their true step X and pitch Y positions (just like BandLab Studio MIDI regions).
 */
export function MidiClipCanvas({
  notes,
  lengthBars,
  color,
  height = 46,
  muted = false,
}: MidiClipCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(60, Math.floor(rect.width || 240));
    const cssH = Math.max(20, height);

    if (canvas.width !== Math.floor(cssW * dpr) || canvas.height !== Math.floor(cssH * dpr)) {
      canvas.width = Math.floor(cssW * dpr);
      canvas.height = Math.floor(cssH * dpr);
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    const totalSteps = Math.max(16, lengthBars * 16);
    const stepW = cssW / totalSteps;
    const minMidi = 46;
    const maxMidi = 69;

    // Subtle bar dividers inside clip
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    for (let b = 1; b < lengthBars; b++) {
      ctx.fillRect((b / lengthBars) * cssW, 0, 1, cssH);
    }

    ctx.globalAlpha = muted ? 0.35 : 0.95;
    ctx.fillStyle = color;

    for (let bar = 0; bar < lengthBars; bar++) {
      for (const note of notes) {
        const x = (bar * 16 + note.step) * stepW + 0.5;
        const w = Math.max(3, stepW * 0.92);
        const normY = 1 - (Math.max(minMidi, Math.min(maxMidi, note.midi)) - minMidi) / (maxMidi - minMidi);
        const y = 3 + normY * (cssH - 9);
        ctx.fillRect(x, y, w, 3.2);
      }
    }

    ctx.restore();
  }, [notes, lengthBars, color, height, muted]);

  return <canvas ref={canvasRef} style={{ height }} className="block w-full" />;
}

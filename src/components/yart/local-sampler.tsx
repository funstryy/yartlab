"use client";

import { useEffect, useRef, useState } from "react";
import { yartAudio } from "@/lib/audio-engine";
import { loadAudioBlob, saveAudioBlob } from "@/lib/audio-storage";
import type { DawTrack } from "@/lib/projects-store";

type Pad = NonNullable<DawTrack["samplerPads"]>[number];
const keys = "1234QWERASDFZXCV";
const colors = ["#8db3ff", "#7cd8bb", "#d5a0f3", "#ffbb74"];
const defaults: Pad[] = [
  "Kick", "Snare", "Hi-hat", "Clap", "Open hat", "Percussion", "D4", "E4",
  "G4", "A4", "B4", "C5", "G2", "A2", "B3", "D5",
].map(name => ({ name, gain: 0.85, pitch: 0 }));

function waveform(buffer: AudioBuffer) {
  const samples = buffer.getChannelData(0);
  const size = Math.ceil(samples.length / 96);
  return Array.from({ length: 96 }, (_, index) => {
    let peak = 0;
    for (let i = index * size; i < (index + 1) * size && i < samples.length; i++) {
      peak = Math.max(peak, Math.abs(samples[i]));
    }
    return Math.min(peak, 1);
  });
}

export function LocalSampler({ track, onUpdateTrack }: {
  track: DawTrack;
  onUpdateTrack: (patch: Partial<DawTrack>) => void;
}) {
  const [selected, setSelected] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const samplerPanel = useRef<HTMLDivElement>(null);
  const buffers = useRef(new Map<string, AudioBuffer>());
  const pads = defaults.map((fallback, index) => track.samplerPads?.[index] ?? fallback);
  const current = pads[selected];
  const latest = useRef({ track, pads, onUpdateTrack });
  useEffect(() => {
    latest.current = { track, pads, onUpdateTrack };
  });

  function update(index: number, patch: Partial<Pad>) {
    if (latest.current.track.id !== track.id) return;
    const samplerPads = latest.current.pads.map((pad, i) => i === index ? { ...pad, ...patch } : pad);
    latest.current.onUpdateTrack({ samplerPads });
  }

  async function play(index: number, pad = pads[index]) {
    setSelected(index);
    setStatus("");
    if (track.muted || !pad.gain || !track.volume) return;
    const ctx = yartAudio.ensureContext();
    if (!ctx) return;
    try {
      await ctx.resume();
      let buffer = pad.blobKey ? buffers.current.get(pad.blobKey) : undefined;
      if (pad.blobKey && !buffer) {
        const audio = await loadAudioBlob(pad.blobKey);
        if (!audio) throw new Error("Missing pad");
        buffer = await ctx.decodeAudioData(await audio.arrayBuffer());
        buffers.current.set(pad.blobKey, buffer);
      }
      if (latest.current.track.id !== track.id) return;
      yartAudio.triggerSamplerPad(index, {
        customBuffer: buffer, gain: track.volume * pad.gain,
        pitchSemitones: pad.pitch, fxChain: track.fxChain,
      });
      setActive(index);
      window.setTimeout(() => setActive(previous => previous === index ? null : previous), 160);
    } catch {
      setStatus("Sample unavailable. Import the audio again.");
    }
  }

  useEffect(() => {
    function hit(event: KeyboardEvent) {
      if (!samplerPanel.current?.getClientRects().length) return;
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
      if ((event.target as HTMLElement)?.closest("input, textarea, select, [contenteditable=true]")) return;
      const index = keys.indexOf(event.key.toUpperCase());
      if (index < 0) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      void play(index);
    }
    window.addEventListener("keydown", hit, true);
    return () => window.removeEventListener("keydown", hit, true);
  });

  async function importPad(file: File) {
    const ctx = yartAudio.ensureContext();
    if (!ctx) return;
    setLoading(true);
    setStatus("");
    try {
      await ctx.resume();
      const buffer = await ctx.decodeAudioData(await file.arrayBuffer());
      const blobKey = "pad-" + crypto.randomUUID();
      if (!await saveAudioBlob(blobKey, file)) {
        setStatus("Storage unavailable. Free some browser storage and retry.");
        return;
      }
      buffers.current.set(blobKey, buffer);
      const pad = { ...current, name: file.name.replace(/\.[^.]+$/, ""), blobKey, peaks: waveform(buffer) };
      update(selected, pad);
      await play(selected, pad);
    } catch {
      setStatus("Could not read this file. Try a WAV or MP3.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div ref={samplerPanel} className="flex h-full flex-col gap-3 overflow-auto text-[11px] md:flex-row">
      <div className="grid min-h-48 flex-1 grid-cols-4 grid-rows-4 gap-1.5">
        {pads.map((pad, index) => {
          const color = colors[Math.floor(index / 4)];
          return (
            <button type="button" key={index} onClick={() => void play(index)}
              aria-pressed={index === selected} title={pad.name}
              className="grid min-w-0 cursor-pointer grid-cols-[1fr_auto] items-center gap-1 rounded border px-2 text-left font-medium hover:brightness-125"
              style={{
                background: active === index ? color : 'linear-gradient(' + color + '38, ' + color + '12)',
                borderColor: selected === index ? color : color + '55',
                color: active === index ? "#12152a" : color,
              }}>
              <span className="truncate">{pad.name}</span>
              <kbd className="rounded bg-black/20 px-1">{keys[index]}</kbd>
            </button>
          );
        })}
      </div>
      <section className="flex min-w-0 flex-col gap-2 rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] p-3 md:w-2/5">
        <div className="flex items-center justify-between gap-2">
          <strong className="truncate">Pad {selected+1} · {current.name}</strong>
          <input type="file" className="hidden" ref={fileInput} accept="audio/*" onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void importPad(file);
          }} />
          <button type="button" className="wl-bevel shrink-0 cursor-pointer px-3 py-1" disabled={loading} onClick={() => fileInput.current?.click()}>
            {loading ? "Importing…" : "Import sample"}
          </button>
        </div>
        <button type="button" className="flex min-h-12 flex-1 cursor-pointer items-center justify-center gap-px rounded bg-[var(--wl-bg)] px-3 text-[var(--wl-accent)]" onClick={() => void play(selected)} aria-label="Audition sample">
          {current.peaks?.map((peak,index) => <span key={index} className="flex-1 bg-current" style={{ height: Math.max(2, peak*100) + "%" }} />) ?? "▶  Play " + current.name}
        </button>
        <label className="flex items-center justify-between gap-2">Volume
          <input className="wl-slider flex-1" type="range" min={0} max={1} step={0.01} value={current.gain} onChange={event => update(selected, {gain: Number(event.target.value)})} />
          {Math.round(current.gain * 100)}%
        </label>
        {(selected >= 6 || current.blobKey) && <label className="flex items-center justify-between gap-2">Pitch
          <input className="wl-slider flex-1" type="range" min={-24} max={24} value={current.pitch} onChange={event => update(selected, {pitch: Number(event.target.value)})} />
          {current.pitch} st
        </label>}
        {current.blobKey && <button type="button" className="wl-bevel cursor-pointer py-1" onClick={() => update(selected, { ...defaults[selected], blobKey: undefined, peaks: undefined })}>Reset pad</button>}
        {status && <p role="alert">{status}</p>}
      </section>
    </div>
  );
}

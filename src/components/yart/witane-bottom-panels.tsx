"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Headphones,
  Plus,
  X,
} from "lucide-react";
import { instrumentVoice, type PatternBank } from "@/lib/sequence";
import { detectPitchFromSamples, yartAudio } from "@/lib/audio-engine";
import {
  DEFAULT_AUTOPITCH,
  getAllFxPlugins,
  createModuleInstance,
  type FxModuleInstance,
} from "@/lib/plugins-and-presets";
import type { DawTrack, DrumRows, MidiNote, TimelineClip } from "@/lib/projects-store";
import { WitaneKnob } from "@/components/yart/witane-knob";

const KEYS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const WHITE_KEYS = ["C", "D", "E", "F", "G", "A", "B"];
const BLACK_KEY_OFFSETS: Array<{ note: string; leftPct: number }> = [
  { note: "C#", leftPct: 9.5 },
  { note: "D#", leftPct: 24 },
  { note: "F#", leftPct: 52.5 },
  { note: "G#", leftPct: 66.8 },
  { note: "A#", leftPct: 81.2 },
];

const SCALES = ["Minor", "Major", "Chromatic", "Custom"];

const INSTRUMENT_PATCHES: Array<{
  id: string;
  label: string;
  voice: "piano" | "synth" | "bass" | "guitar" | "pad";
}> = [
  { id: "piano", label: "Studio Piano", voice: "piano" },
  { id: "synth", label: "Analog Synth", voice: "synth" },
  { id: "bass", label: "808 Sub Bass", voice: "bass" },
  { id: "guitar", label: "Electric Guitar", voice: "guitar" },
  { id: "pad", label: "Warm Pad", voice: "pad" },
];

const FX_PRESETS: Array<{ name: string; pluginIds: string[] }> = [
  { name: "Clean Pop Vocal", pluginIds: ["noise-gate", "fb-comp", "graphic-eq", "studio-reverb"] },
  { name: "Rap Lead Punch", pluginIds: ["fb-comp", "de-esser", "tube-sat", "delay-echo"] },
  { name: "Dreamy Reverb Vox", pluginIds: ["fb-comp", "chorus-ens", "studio-reverb", "delay-echo"] },
  { name: "808 Heavy Bus", pluginIds: ["tube-sat", "graphic-eq", "fb-comp"] },
];

export const MASTERING_CARDS = [
  { id: "even", engineId: "universal", name: "Even", desc: "Balanced and transparent. A safe start for anything." },
  { id: "blaze", engineId: "fire", name: "Blaze", desc: "Loud and forward with a hot top end." },
  { id: "glass", engineId: "clarity", name: "Glass", desc: "Clear, airy and detailed." },
  { id: "reel", engineId: "tape", name: "Reel", desc: "Tape warmth with rounded peaks." },
  { id: "natural", engineId: "universal", name: "Natural", desc: "Barely there. Keeps your dynamics." },
  { id: "screen", engineId: "clarity", name: "Screen", desc: "Deep, wide and dramatic." },
  { id: "orbit", engineId: "tape", name: "Orbit", desc: "Extra stereo space." },
  { id: "knuckle", engineId: "fire", name: "Knuckle", desc: "Hard-hitting lows and snappy drums." },
] as const;

export const DRUM_LANES: Array<{
  key: keyof DrumRows;
  label: string;
  kbd: string;
  inst: keyof DrumRows;
}> = [
  { key: "cymbal", label: "Cymbal", kbd: "O", inst: "cymbal" },
  { key: "openhat", label: "Open hat", kbd: "K", inst: "openhat" },
  { key: "hihat", label: "Closed hat", kbd: "J", inst: "hihat" },
  { key: "perc", label: "Cowbell", kbd: "E", inst: "perc" },
  { key: "clap", label: "Clap", kbd: "I", inst: "clap" },
  { key: "snare", label: "Snare", kbd: "F", inst: "snare" },
  { key: "tom", label: "Mid tom", kbd: "D", inst: "tom" },
  { key: "kick", label: "Kick", kbd: "A", inst: "kick" },
];

export function emptyDrumPattern(): DrumRows {
  return {
    kick: Array(16).fill(false),
    snare: Array(16).fill(false),
    hihat: Array(16).fill(false),
    openhat: Array(16).fill(false),
    clap: Array(16).fill(false),
    perc: Array(16).fill(false),
    tom: Array(16).fill(false),
    cymbal: Array(16).fill(false),
  };
}

export function starterDrumPattern(style: "trap" | "boombap" | "house"): DrumRows {
  const p = emptyDrumPattern();
  if (style === "trap") {
    [0, 6, 10].forEach((i) => (p.kick[i] = true));
    [4, 12].forEach((i) => (p.clap[i] = true));
    [0, 2, 4, 6, 8, 9, 10, 12, 14, 15].forEach((i) => (p.hihat[i] = true));
    p.openhat[14] = true;
  } else if (style === "boombap") {
    [0, 7, 10].forEach((i) => (p.kick[i] = true));
    [4, 12].forEach((i) => (p.snare[i] = true));
    [0, 2, 4, 6, 8, 10, 12, 14].forEach((i) => (p.hihat[i] = true));
  } else {
    [0, 4, 8, 12].forEach((i) => (p.kick[i] = true));
    [4, 12].forEach((i) => (p.clap[i] = true));
    [2, 6, 10, 14].forEach((i) => (p.openhat[i] = true));
  }
  return p;
}

function gainToDb(vol: number): string {
  if (vol <= 0.001) return "-inf";
  const db = 20 * Math.log10(vol / 0.85);
  return `${db >= 0 ? "+" : ""}${db.toFixed(0)} dB`;
}

function WitaneVerticalFader({
  value,
  max = 1.2,
  height = 84,
  stripeColor = "var(--wl-accent)",
  onChange,
}: {
  value: number;
  max?: number;
  height?: number;
  stripeColor?: string;
  onChange: (next: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const norm = Math.max(0, Math.min(1, value / max));

  const updateFromY = (clientY: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const frac = 1 - Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    onChange(Number((frac * max).toFixed(3)));
  };

  return (
    <div
      ref={trackRef}
      style={{ height }}
      onMouseDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        updateFromY(e.clientY);
        const onMove = (me: MouseEvent) => updateFromY(me.clientY);
        const onUp = () => {
          window.removeEventListener("mousemove", onMove);
          window.removeEventListener("mouseup", onUp);
        };
        window.addEventListener("mousemove", onMove);
        window.addEventListener("mouseup", onUp);
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        onChange(0.85);
      }}
      title="Drag vertically to adjust volume · Double-click for 0 dB"
      className="relative w-7 flex items-center justify-center cursor-ns-resize select-none"
    >
      {/* Center slot */}
      <div className="h-full w-1 rounded-full bg-[var(--wl-bg)] border border-[var(--wl-border)]/60" />
      {/* Cyan fill from bottom */}
      <div
        className="pointer-events-none absolute bottom-0 w-1 rounded-full"
        style={{ height: `${norm * 100}%`, backgroundColor: stripeColor }}
      />
      {/* White hardware fader cap */}
      <div
        className="pointer-events-none absolute left-1/2 -translate-x-1/2 flex h-3.5 w-6 items-center justify-center rounded-[2px] border border-[#041232] bg-[#EEF4FF] shadow"
        style={{ bottom: `calc(${norm * 100}% - 7px)` }}
      >
        <div className="h-[2px] w-4 rounded-full" style={{ backgroundColor: stripeColor }} />
      </div>
    </div>
  );
}

// =========================================================================
// 1. IN TUNE PANEL
// =========================================================================
export function InTunePanel({
  input,
  onInputChange,
  track,
  metronomeOn,
  onToggleMetronome,
  onUpdateTrack,
  onFlash,
}: {
  track: DawTrack;
  input: MediaTrackConstraints;
  onInputChange: (constraints: MediaTrackConstraints) => void;
  metronomeOn: boolean;
  onToggleMetronome: () => void;
  onUpdateTrack: (patch: Partial<DawTrack>) => void;
  onFlash: (msg: string) => void;
}) {
  const ap = track.autoPitch ?? DEFAULT_AUTOPITCH;
  const [hearMe, setHearMe] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!media?.enumerateDevices) return;
    const refresh = () => void media.enumerateDevices().then((items) => {
      setDevices(items.filter((item) => item.kind === "audioinput" && item.deviceId && item.deviceId !== "default"));
    }).catch(() => setDevices([]));
    refresh();
    media.addEventListener("devicechange", refresh);
    return () => media.removeEventListener("devicechange", refresh);
  }, [hearMe]);

  const [pending, setPending] = useState(false);
  const [level, setLevel] = useState(0);
  const [pitch, setPitch] = useState<ReturnType<typeof detectPitchFromSamples>>(null);
  const [trace, setTrace] = useState<number[]>([]);
  const monitorSession = useRef(0);
  const flex = ap.flex ?? 0;
  const natural = ap.natural ?? 0;
  const formant = ap.formant ?? 0;
  const transpose = ap.transpose ?? 0;
  const { getMix, setMix } = effectMixControls(track, onUpdateTrack);

  useEffect(() => () => {
    monitorSession.current += 1;
    yartAudio.stopLiveMonitoring();
  }, []);

  useEffect(() => {
    if (!hearMe) return;
    yartAudio.updateMonitorMix(track.volume, track.pan, track.fxChain);
  }, [hearMe, track.volume, track.pan, track.fxChain]);

  useEffect(() => {
    if (!hearMe) return;
    const analyser = yartAudio.getMonitorAnalyser();
    if (!analyser) return;
    const samples = new Float32Array(analyser.fftSize);
    const timer = window.setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      const current = detectPitchFromSamples(samples, analyser.context.sampleRate);
      setPitch(current);
      setLevel(yartAudio.getMonitorLevel());
      setTrace((history) => [...history.slice(-63), current ? current.cents : 0]);
    }, 75);
    return () => window.clearInterval(timer);
  }, [hearMe]);

  const toggleHearMe = async () => {
    if (hearMe) {
      yartAudio.stopLiveMonitoring();
      setHearMe(false);
      setTrace([]);
      setPitch(null);
      setLevel(0);
      return;
    }
    const session = ++monitorSession.current;
    setPending(true);
    const started = await yartAudio.startLiveMonitoring(track.fxChain, input);
    if (session !== monitorSession.current) return;
    setPending(false);
    setHearMe(started);
    if (!started) onFlash("Allow microphone access to monitor your voice.");
  };

  const setAp = (patch: Partial<NonNullable<DawTrack["autoPitch"]>>) => {
    onUpdateTrack({ autoPitch: { ...ap, ...patch } });
  };

  const strength = ap.strength ?? 85;
  const intervals = ap.scale === "Major" ? [0, 2, 4, 5, 7, 9, 11] : [0, 2, 3, 5, 7, 8, 10];
  const notes = ap.scale === "Custom" ? ap.customScaleNotes ?? []
    : ap.scale === "Chromatic" ? KEYS.map((_, i) => i)
    : intervals.map((n) => (n + KEYS.indexOf(ap.key)) % 12);
  const toggleNote = (note: string) => {
    const index = KEYS.indexOf(note);
    const next = notes.includes(index) ? notes.filter((n) => n !== index) : [...notes, index];
    if (next.length) setAp({ enabled: true, scale: "Custom", customScaleNotes: next });
  };
  const arcR = 46;
  const arcCirc = 2 * Math.PI * arcR;
  const arcTotal = arcCirc * 0.78;
  const arcOffset = arcTotal * (1 - strength / 100);

  return (
    <div className="studio-tuning flex h-full items-stretch justify-between gap-3 overflow-x-auto snap-x">
      {/* Left column: Input level, Hear me, Count in, Track gain */}
      <div className="flex w-[244px] snap-start shrink-0 flex-col gap-3 border-r border-[var(--wl-border)]/70 px-1 pr-3 text-xs">
        <div className="space-y-1.5">
          <label className="block font-semibold" htmlFor="studio-input">Input</label>
          <select id="studio-input" disabled={hearMe || pending} className="wl-bevel h-7 w-full px-2"
            value={String(input.deviceId ?? "")}
            onChange={(event) => onInputChange({ ...input, deviceId: event.target.value || undefined })}>
            <option value="">This device</option>
            {devices.map((device, index) => <option key={device.deviceId} value={device.deviceId}>{device.label || `Microphone ${index + 1}`}</option>)}
          </select>
          <select aria-label="Input channels" disabled={hearMe || pending} className="wl-bevel h-7 w-full px-2"
            value={Number(input.channelCount)} onChange={(event) => onInputChange({ ...input, channelCount: Number(event.target.value) })}>
            <option value={2}>Stereo in</option>
            <option value={1}>Mono in</option>
          </select>
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-[var(--wl-text-muted)]">Input level</span>
            <span className="text-[var(--wl-text-dim)]">{hearMe ? "Live" : "Ready"}</span>
          </div>
          <div className="flex gap-[2px] h-2">
            {Array.from({ length: 18 }, (_, i) => (
              <div
                key={i}
                className="flex-1 rounded-[1px]"
                style={{
                  backgroundColor:
                    hearMe && i < level * 18
                      ? i > 13
                        ? "#ef4444"
                        : "var(--wl-accent)"
                      : "var(--wl-panel-alt)",
                }}
              />
            ))}
          </div>
          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <button
              type="button"
              disabled={pending}
              aria-pressed={hearMe}
              onClick={() => void toggleHearMe()}
              className={`inline-flex items-center justify-center gap-1 rounded border py-1 text-[10px] font-semibold cursor-pointer ${
                hearMe
                  ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                  : "border-[var(--wl-border)] bg-[var(--wl-panel)]"
              }`}
            >
              <Headphones className="h-3 w-3" /> Hear me
            </button>
            <button
              type="button"
              onClick={onToggleMetronome}
              className={`rounded border py-1 text-[10px] font-semibold cursor-pointer ${
                metronomeOn
                  ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                  : "border-[var(--wl-border)] bg-[var(--wl-panel)]"
              }`}
            >
              Count in
            </button>
          </div>
        </div>
        <div className="space-y-1">
          <div className="flex justify-between text-[10px]">
            <span className="text-[var(--wl-text-muted)]">Track gain</span>
            <span className="font-mono">{gainToDb(track.volume)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={1.2}
            step={0.01}
            value={track.volume}
            onChange={(e) => {
              const v = Number(e.target.value);
              onUpdateTrack({ volume: v });
              yartAudio.updateTrackMix(track.id, v, track.pan, !track.muted);
            }}
            aria-label="Track gain"
            className="wl-slider w-full"
          />
        </div>
      </div>

      {/* Center-Left: Top toggles + Pitch Visualizer */}
      <div className="flex min-w-56 snap-start flex-1 flex-col gap-2 py-1">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAp({ enabled: !ap.enabled })}
            className={`rounded border px-2 py-0.5 text-[10px] font-bold cursor-pointer ${
              ap.enabled
                ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                : "border-[var(--wl-border)] bg-[var(--wl-panel)] text-[var(--wl-text-muted)]"
            }`}
          >
            {ap.enabled ? "In Tune ON" : "In Tune OFF"}
          </button>
          <button
            type="button"
            onClick={() => setAp({ enabled: true, algorithm: ap.algorithm === "Low-Latency" ? "Original" : "Low-Latency" })}
            className={`rounded border px-2 py-0.5 text-[10px] font-semibold cursor-pointer ${
              ap.algorithm === "Low-Latency"
                ? "border-[var(--wl-accent)] bg-[var(--wl-panel-alt)] text-[var(--wl-accent)]"
                : "border-[var(--wl-border)] bg-[var(--wl-panel)] text-[var(--wl-text-muted)]"
            }`}
          >
            Fast lock
          </button>
        </div>
        <select
          aria-label="Correction style"
          value={ap.effectName ?? "Classic"}
          onChange={(e) =>
            setAp({
              enabled: true,
              effectName: e.target.value as NonNullable<DawTrack["autoPitch"]>["effectName"],
            })
          }
          className="rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2 py-1 text-[11px] outline-none"
        >
          {["Classic", "Modern Rap", "Natural", "Robot", "Duet", "Big Harmony", "Telephone", "Chip", "Gorgon"].map(
            (st) => (
              <option key={st} value={st}>
                Style: {st}
              </option>
            ),
          )}
        </select>
        <div className="relative flex flex-1 items-center justify-center rounded border border-[var(--wl-border)]/70 bg-[var(--wl-bg)]/80 pl-10 pr-2 text-center">
          <div className="absolute inset-y-0 left-0 flex w-8 flex-col">
            {["F#4","F4","E4","D#4","D4","C#4","C4","B3","A#3","A3","G#3","G3","F#3","F3"].map((key) => (
              <span key={key} className={`flex flex-1 items-center justify-center border-b border-indigo-950 text-[9px] leading-none ${key.includes("#") ? "bg-sky-800 text-white" : "bg-blue-50 text-blue-950"}`}>{key}</span>
            ))}
          </div>
          {hearMe ? (
            <div className="w-full">
              <div className="font-mono text-sm text-[var(--wl-accent)]">
                {pitch ? `${pitch.note} · ${pitch.cents > 0 ? "+" : ""}${pitch.cents} ct` : "Listening…"}
              </div>
              <svg viewBox="0 0 252 100" preserveAspectRatio="none" className="h-16 w-full">
                <path d="M0 50 H252" stroke="var(--wl-border)" strokeDasharray="4 3" />
                <polyline points={trace.map((cents, i) => `${i * 4},${50 - cents}`).join(" ")}
                  stroke="var(--wl-accent)" strokeWidth="2" fill="none" />
              </svg>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-1">

            <div className="text-[11px] font-bold">
              {ap.enabled ? `Locked to ${ap.key} ${ap.scale}` : "Switch In Tune on"}
            </div>
            <div className="text-[9px] text-[var(--wl-text-dim)]">
              {ap.enabled ? `${ap.effectName ?? "Classic"} · ${strength}%` : "Use Hear me to see your pitch"}
            </div>
          </div>
          )}
        </div>
      </div>

      {/* Center: Big 85% Hard Circular Dial */}
      <div className="tune-dial flex w-44 xl:w-52 shrink-0 flex-col items-center justify-evenly gap-1">
        <span className="text-[11px] font-bold tracking-widest text-[var(--wl-text-muted)]">IN TUNE</span>
        <div
          className="relative flex h-28 w-28 touch-none items-center justify-center cursor-ns-resize rounded-full focus-visible:outline-2 focus-visible:outline-[var(--wl-accent)]"
          role="slider"
          tabIndex={0}
          aria-label="Pitch correction intensity"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={strength}
          onKeyDown={(event) => {
            const steps: Record<string, number> = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 };
            const delta = steps[event.key];
            if (!delta) return;
            event.preventDefault();
            event.stopPropagation();
            setAp({ enabled: true, strength: Math.max(0, Math.min(100, strength + delta)) });
          }}
          onPointerDown={(event) => {
            const dial = event.currentTarget;
            dial.setPointerCapture(event.pointerId);
            const start = event.clientY;
            const drag = (move: PointerEvent) => {
              const next = Math.round(strength + (start - move.clientY) * 0.7);
              setAp({ enabled: true, strength: Math.max(0, Math.min(100, next)) });
            };
            dial.addEventListener("pointermove", drag);
            dial.addEventListener("lostpointercapture", () => dial.removeEventListener("pointermove", drag), { once: true });
          }}
        >
          <svg width={112} height={112} viewBox="0 0 112 112">
            <circle
              cx={56}
              cy={56}
              r={arcR}
              fill="var(--wl-panel)"
              stroke="var(--wl-border)"
              strokeWidth={7}
              strokeDasharray={`${arcTotal} ${arcCirc}`}
              transform="rotate(130 56 56)"
              strokeLinecap="round"
            />
            <circle
              cx={56}
              cy={56}
              r={arcR}
              fill="none"
              stroke="var(--wl-accent)"
              strokeWidth={7}
              strokeDasharray={`${arcTotal} ${arcCirc}`}
              strokeDashoffset={arcOffset}
              transform="rotate(130 56 56)"
              strokeLinecap="round"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-mono text-lg font-bold text-[var(--wl-accent)]">{strength}%</span>
          </div>
        </div>
        <span className="text-[11px] font-bold">
          {strength >= 75 ? "Hard" : strength >= 40 ? "Medium" : "Soft"}
        </span>
      </div>

      {/* Right: Scale dropdown + Piano-shaped 12-note selector + 5 rotary knobs */}
      <div className="flex flex-1 min-w-[270px] flex-col justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-[var(--wl-text-muted)]">Scale</span>
          <select
            aria-label="Root note"
            value={ap.key}
            onChange={(e) => setAp({ enabled: true, key: e.target.value })}
            className="rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2 py-0.5 text-[11px]"
          >
            {KEYS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
          <select
            aria-label="Scale"
            value={ap.scale}
            onChange={(e) =>
              setAp({ enabled: true, scale: e.target.value as NonNullable<DawTrack["autoPitch"]>["scale"] })
            }
            className="flex-1 rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2 py-0.5 text-[11px]"
          >
            {SCALES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              if (!pitch) return onFlash("Enable Hear me and sing the root note first.");
              setAp({ enabled: true, key: pitch.note.replace(/-?\d+$/, "") });
            }}
            className="rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2.5 py-0.5 text-[10px] font-semibold hover:border-[var(--wl-accent)] cursor-pointer"
          >
            Use mic note
          </button>
        </div>

        {/* Piano-shaped 12-note selector (exact WitAnE layout) */}
        <div className="relative h-14 w-full max-w-xs mx-auto">
          <div className="grid grid-cols-7 gap-1 h-full pt-6">
            {WHITE_KEYS.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={notes.includes(KEYS.indexOf(n))}
                onClick={() => toggleNote(n)}
                className={`rounded border text-[10px] font-bold cursor-pointer ${
                  notes.includes(KEYS.indexOf(n))
                    ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                    : "border-[var(--wl-border)] bg-[var(--wl-panel)] hover:border-[var(--wl-accent)]"
                }`}
              >
                {n}
              </button>
            ))}
          </div>
          {BLACK_KEY_OFFSETS.map((bk) => (
            <button
              key={bk.note}
              type="button"
              aria-pressed={notes.includes(KEYS.indexOf(bk.note))}
                onClick={() => toggleNote(bk.note)}
              style={{ left: `${bk.leftPct}%` }}
              className={`absolute top-0 h-6 w-8 rounded border text-[9px] font-bold cursor-pointer ${
                notes.includes(KEYS.indexOf(bk.note))
                  ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                  : "border-[var(--wl-border)] bg-[var(--wl-bar)] hover:border-[var(--wl-accent)]"
              }`}
            >
              {bk.note}
            </button>
          ))}
        </div>

        {/* 5 Rotary Knobs: Amount, Flex, Natural, Formant, Transpose */}
        <div className="flex items-center justify-around gap-2">
          <WitaneKnob label="Amount" value={strength} min={0} max={100} defaultValue={85} valueLabel={`${strength}%`} onChange={(v) => setAp({ enabled: true, strength: Math.round(v) })} />
          <WitaneKnob label="Flex" value={flex} min={0} max={100} defaultValue={0} valueLabel={`${Math.round(flex)}%`} onChange={(v) => setAp({ enabled: true, flex: Math.round(v) })} />
          <WitaneKnob label="Natural" value={natural} min={0} max={100} defaultValue={0} valueLabel={`${Math.round(natural)}%`} onChange={(v) => setAp({ enabled: true, natural: Math.round(v) })} />
          <WitaneKnob label="Formant" value={formant} min={-12} max={12} defaultValue={0} valueLabel={`${Math.round(formant)} st`} onChange={(v) => setAp({ enabled: true, formant: Math.round(v) })} />
          <WitaneKnob label="Transpose" value={transpose} min={-12} max={12} defaultValue={0} valueLabel={`${Math.round(transpose)} st`} onChange={(v) => setAp({ enabled: true, transpose: Math.round(v) })} />
        </div>
      </div>

      {/* Far-Right Channel Strip: Volume + Pan/Reverb/Delay */}
      <div className="flex w-36 shrink-0 flex-col items-center justify-between border-l border-[var(--wl-border)]/50 pl-3">
        <div className="flex items-center gap-2 flex-1">
          <WitaneVerticalFader
            value={track.volume}
            height={116}
            onChange={(v) => {
              onUpdateTrack({ volume: v });
              yartAudio.updateTrackMix(track.id, v, track.pan, !track.muted);
            }}
          />
        </div>
        <div className="text-[10px] font-mono text-[var(--wl-text-muted)]">Vol {gainToDb(track.volume)}</div>
        <div className="flex items-center gap-2 pt-1">
          <WitaneKnob size={26} label="Pan" value={track.pan} min={-1} max={1} defaultValue={0} onChange={(p) => { onUpdateTrack({ pan: p }); yartAudio.updateTrackMix(track.id, track.volume, p, !track.muted); }} />
          <WitaneKnob size={26} label="Rev" value={getMix("studio-reverb")} min={0} max={100} defaultValue={0} onChange={(v) => setMix("studio-reverb", Math.round(v))} />
          <WitaneKnob size={26} label="Del" value={getMix("filter-echo")} min={0} max={100} defaultValue={0} onChange={(v) => setMix("filter-echo", Math.round(v))} />
        </div>
      </div>
    </div>
  );
}

// =========================================================================
// 2. INSTRUMENT PANEL
// =========================================================================
export function InstrumentPanel({
  track, octaveOffset, onChangeOctave, typingOn, onToggleTyping,
  onChangePatch, onNotePlay, bpm = 120,
}: {
  track: DawTrack | null;
  octaveOffset: number;
  onChangeOctave: (next: number) => void;
  typingOn: boolean;
  onToggleTyping: () => void;
  onChangePatch: (patchId: string) => void;
  onNotePlay: (midi: number, velocity: number, chords: boolean, durationSec?: number, when?: number) => void;
  bpm?: number;
}) {
  const [chords, setChords] = useState(false);
  const [sustain, setSustain] = useState(false);
  const [velocity, setVelocity] = useState(100);
  const [detune, setDetune] = useState(0);
  const [smart, setSmart] = useState(false);
  const [root, setRoot] = useState(0);
  const [minor, setMinor] = useState(true);
  const [arp, setArp] = useState(false);
  const [rate, setRate] = useState(8);
  const [fl, setFl] = useState(false);
  const [active, setActive] = useState<number[]>([]);
  const panel = useRef<HTMLDivElement>(null);
  const timers = useRef(new Set<number>());
  const releases = useRef(new Map<number, number>());
  useEffect(() => {
    const pending = timers.current;
    return () => {
      pending.forEach(id => window.clearTimeout(id));
      pending.clear();
    };
  }, []);

  const patchId = track?.instrumentPatchId ?? "piano";
  const octave = 1 + octaveOffset;
  const first = (octave + 1) * 12;
  const keyboard = fl ? "ZSXDCVGBHNJMQ2W3ER5T6Y7UI9O0P" : "AWSEDFTGYHUJKOLP;'";
  const scale = minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
  const inKey = (midi: number) => scale.includes((midi - root + 12) % 12);
  function light(midi: number, ms: number) {
    const previous = releases.current.get(midi);
    if (previous !== undefined) {
      window.clearTimeout(previous);
      timers.current.delete(previous);
    }
    setActive(notes => notes.includes(midi) ? notes : [...notes, midi]);
    const id = window.setTimeout(() => {
      releases.current.delete(midi);
      timers.current.delete(id);
      setActive(notes => notes.filter(n => n !== midi));
    }, ms);
    releases.current.set(midi, id);
    timers.current.add(id);
  }

  function trigger(key: number) {
    if (track?.muted || !track) return;
    let midi = key;
    if (smart && !inKey(key)) midi += inKey(key + 1) ? 1 : -1;
    const voices = [midi];
    if (chords || arp) {
      if (smart) {
        let pitch = midi;
        for (let degree = 1; degree <= 4; degree++) {
          do { pitch++; } while (!inKey(pitch));
          if (degree % 2 === 0) voices.push(pitch);
        }
      } else {
        voices.push(midi + (minor ? 3 : 4), midi + 7);
      }
    }
    if (arp) voices.push(midi + 12);
    const step = 240 / Math.max(40, bpm) / rate;
    const ctx = yartAudio.ensureContext();
    if (!ctx) return;
    if (ctx.state === "suspended") void ctx.resume();
    const now = ctx.currentTime;
    voices.forEach((note, i) => {
      const delay = arp ? step * i : 0;
      const duration = sustain ? 1.6 : arp ? step * .9 : undefined;
      const gain = velocity / 127 * track.volume * (i && !arp ? 0.8 : 1);
      const pitch = note + detune / 100;
      if (delay && onNotePlay.length < 5) {
        yartAudio.triggerInstrumentNote(pitch, instrumentVoice(patchId), gain, track.pan, track.fxChain, track.autoPitch, duration, now + delay);
      } else {
        onNotePlay(pitch, gain, false, duration, now + delay);
      }
      const show = () => light(note, sustain ? 900 : arp ? step * 900 : 220);
      if (!delay) show();
      else {
        const id = window.setTimeout(() => { timers.current.delete(id); show(); }, delay * 1000);
        timers.current.add(id);
      }
    });
  }

  useEffect(() => {
    if (!typingOn) return;
    function playKey(event: KeyboardEvent) {
      if (!panel.current?.getClientRects().length || document.querySelector("dialog[open], [aria-modal=true]")) return;
      if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      if (event.target instanceof Element && event.target.closest('input:not([type=range]), textarea, select, [contenteditable=true]')) return;
      const key = event.key.toUpperCase();
      if (key.length !== 1) return;
      const index = keyboard.indexOf(key);
      if (index < 0 && !(fl && "AWSEDFTGYHUJKOLP;".includes(key))) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat && index >= 0) trigger(first + 24 + index);
    }
    window.addEventListener("keydown", playKey, true);
    return () => window.removeEventListener("keydown", playKey, true);
  });

  function toggle(label: string, enabled: boolean, change: () => void) {
    return <button type="button" aria-pressed={enabled} onClick={change}
      className={`${enabled ? "wl-bevel-cyan" : "wl-bevel"} h-7 cursor-pointer whitespace-nowrap px-2 font-semibold`}>
      {label}
    </button>;
  }

  function pianoKey(midi: number, left?: number) {
    const black = left !== undefined;
    const name = KEYS[midi % 12] + (Math.floor(midi / 12) - 1);
    const pressed = active.includes(midi);
    const hint = typingOn && keyboard[midi - first - 24];
    return (
      <button key={midi} type="button" aria-label={name}
        onPointerDown={e => { if (e.button === 0) trigger(midi); }}
        onPointerEnter={e => { if (e.pointerType === "mouse" && e.buttons === 1) trigger(midi); }}
        onClick={e => { if (!e.detail) trigger(midi); }}
        style={black ? {left: left + "%"} : undefined}
        className={`flex cursor-pointer flex-col items-center justify-end gap-1 pb-2 text-[10px] font-bold transition-colors
          ${black ? "absolute top-0 z-10 h-[62%] w-[10.5%] rounded-b border border-[#020B1F] shadow-md" : "flex-1 border-r border-[#08205A] shadow-[inset_0_-4px_#0002]"}
          ${pressed ? "bg-[var(--wl-accent)] text-[#02122B]" : black ? "bg-[#05102E] hover:bg-[#0B286D] text-[#CFE0FF]" : "bg-[#E6EEFF] hover:bg-[#CFF7FF] text-[#041232]"}`}>
        {smart && inKey(midi) && <span className="size-1.5 rounded-full bg-cyan-500" />}
        {hint && <span>{hint}</span>}
        {!black && <span className="h-3 font-mono text-[9px]">{midi % 12 ? "" : name}</span>}
      </button>
    );
  }

  return (
    <div ref={panel} className="flex h-full flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
        <select aria-label="Instrument voice" value={patchId} onChange={e => onChangePatch(e.target.value)} className="wl-bevel h-7 px-2 font-bold">
          {INSTRUMENT_PATCHES.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
        <div className="wl-bevel flex h-7 items-center gap-1 pl-2">
          Octave
          <button type="button" aria-label="Octave down" disabled={octaveOffset <= -2} onClick={() => onChangeOctave(octaveOffset - 1)} className="w-5 disabled:opacity-40">−</button>
          <span className="font-mono font-bold">{3 + octaveOffset}</span>
          <button type="button" aria-label="Octave up" disabled={octaveOffset >= 2} onClick={() => onChangeOctave(octaveOffset + 1)} className="w-5 disabled:opacity-40">+</button>
        </div>
        {toggle("Sustain", sustain, () => setSustain(!sustain))}
        {toggle("Smart keys", smart, () => setSmart(!smart))}
        {smart && <select aria-label="Scale root" value={root} onChange={e => setRoot(Number(e.target.value))} className="wl-bevel h-7">
          {KEYS.map((key, i) => <option key={key} value={i}>{key}</option>)}
        </select>}
        {(smart || chords || arp) && <select aria-label="Scale mode" value={minor ? "Minor" : "Major"} onChange={e => setMinor(e.target.value === "Minor")} className="wl-bevel h-7">
          <option>Minor</option><option>Major</option>
        </select>}
        {toggle("Chords", chords, () => {setChords(!chords); setArp(false);})}
        {toggle("Arpeggio", arp, () => {setArp(!arp); setChords(false);})}
        {arp && <select aria-label="Arpeggio rate" value={rate} onChange={e => setRate(Number(e.target.value))} className="wl-bevel h-7">
          {[4,8,16,32].map(n => <option key={n} value={n}>1/{n}</option>)}
        </select>}
        <label className="flex items-center gap-1 px-1">Detune
          <input aria-label="Detune" type="range" min={-100} max={100} value={detune} onDoubleClick={() => setDetune(0)} onChange={e => setDetune(Number(e.target.value))} className="wl-slider w-16"/>
          <span className="w-9 font-mono">{detune}¢</span>
        </label>
        <label className="flex items-center gap-1 px-1">Velocity
          <input aria-label="Velocity" type="range" min={1} max={127} value={velocity} onDoubleClick={() => setVelocity(100)} onChange={e => setVelocity(Number(e.target.value))} className="wl-slider w-16" />
          <span className="w-5 font-mono">{velocity}</span>
        </label>
        {toggle("FL-style", fl, () => {setFl(!fl); if (!typingOn) onToggleTyping();})}
        {toggle("Play by typing", typingOn, onToggleTyping)}
      </div>
      <div className="flex min-h-[128px] flex-1 overflow-x-auto rounded border border-[var(--wl-border)] bg-[#010716]">
        {Array.from({length:5}, (_, i) => (
          <div key={i} className="relative flex h-full min-w-[178px] flex-1">
            {WHITE_KEYS.map(key => pianoKey(first + i * 12 + KEYS.indexOf(key)))}
            {BLACK_KEY_OFFSETS.map(key => pianoKey(first + i * 12 + KEYS.indexOf(key.note), key.leftPct))}
          </div>
        ))}
        <div className="flex min-w-[26px] w-[2.78%]">{pianoKey(first+60)}</div>
      </div>
    </div>
  );
}

// =========================================================================
// 3. DRUM MACHINE PANEL (8-lane + Patterns A-H + Add A to song — step_51_shot_1.png)
// =========================================================================
export function DrumMachinePanel({
  drumTrack,
  currentStepInBar,
  isPlaying,
  onUpdatePattern,
  onAddPatternToSong,
}: {
  drumTrack: DawTrack | null;
  currentStepInBar: number;
  isPlaying: boolean;
  onUpdatePattern: (next: DrumRows) => void;
  onAddPatternToSong: (patternLetter: string) => void;
}) {
  const drumPanel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    function playDrum(event: KeyboardEvent) {
      if (!drumPanel.current?.getClientRects().length) return;
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if ((event.target as HTMLElement)?.closest("input,textarea,select,[contenteditable=true]")) return;
      const lane = DRUM_LANES.find(item => item.kbd === event.key.toUpperCase());
      if (!lane) return;
      event.stopImmediatePropagation();
      event.preventDefault();
      yartAudio.triggerVoice(lane.inst, 0, 0.85, false, 0);
    }
    window.addEventListener("keydown", playDrum, true);
    return () => window.removeEventListener("keydown", playDrum, true);
  }, []);
  const pat: PatternBank = drumTrack?.drumPattern ?? starterDrumPattern("trap");
  const activeLetter = pat.activeLetter ?? "A";
  const swing = Math.round((pat.swing ?? 0) * 100);
  function selectPattern(letter: string) {
    if (letter === activeLetter) return;
    const { kick, snare, hihat, openhat, clap, perc, tom, cymbal } = pat;
    const patterns = { ...pat.patterns, [activeLetter]: { kick, snare, hihat, openhat, clap, perc, tom, cymbal } };
    const next: PatternBank = {
      ...(patterns[letter] ?? emptyDrumPattern()),
      activeLetter: letter,
      swing: pat.swing,
      patterns,
    };
    onUpdatePattern(next);
  }
  function setSwing(value: number) {
    const next: PatternBank = { ...pat, swing: value / 100 };
    onUpdatePattern(next);
  }

  return (
    <div ref={drumPanel} className="flex h-full flex-col gap-3 overflow-auto md:flex-row">
      <div className="flex min-h-56 flex-1 flex-col gap-1.5 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-1.5">
            <span className="rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2 py-0.5 font-bold text-[var(--wl-accent)]">
              Kit: Eight-O
            </span>
            {(["trap", "boombap", "house"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => onUpdatePattern({ ...pat, ...starterDrumPattern(st) })}
                className="rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2 py-0.5 capitalize hover:border-[var(--wl-accent)] cursor-pointer"
              >
                {st}
              </button>
            ))}
            <button
              type="button"
              onClick={() => onUpdatePattern({ ...pat, ...emptyDrumPattern() })}
              className="rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2 py-0.5 text-rose-300 hover:border-rose-400 cursor-pointer"
            >
              Clear
            </button>
          </div>
          <div className="hidden sm:flex items-center gap-1.5">
            <span className="text-[var(--wl-text-muted)]">Swing</span>
            <input type="range" min={0} max={50} value={swing} onChange={(e) => setSwing(Number(e.target.value))} className="wl-slider w-16" />
            <span className="font-mono text-[10px] w-7">{swing}%</span>
          </div>
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto">
          {DRUM_LANES.map((lane) => (
            <div key={lane.key} className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => yartAudio.triggerVoice(lane.inst, 0, 0.85, false, 0)}
                className="flex w-24 shrink-0 items-center justify-between rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2 py-1 text-[11px] font-semibold hover:border-[var(--wl-accent)] cursor-pointer"
              >
                <span>{lane.label}</span>
                <span className="font-mono text-[9px] text-[var(--wl-text-dim)]">{lane.kbd}</span>
              </button>
              <div className="grid flex-1 grid-cols-16 gap-1">
                {Array.from({ length: 16 }, (_, step) => {
                  const row = pat[lane.key] ?? Array<boolean>(16).fill(false);
                  const on = row[step];
                  const isNow = isPlaying && currentStepInBar === step;
                  const beatTint = Math.floor(step / 4) % 2 === 0;
                  return (
                    <button
                      key={step}
                      aria-label={lane.label + ", step " + (step + 1)}
                      aria-pressed={on}
                      type="button"
                      onClick={() => {
                        const nextPat: DrumRows = {
                          ...pat,
                          [lane.key]: row.map((v, idx) => (idx === step ? !v : v)),
                        };
                        onUpdatePattern(nextPat);
                        if (!on) yartAudio.triggerVoice(lane.inst, step, 0.85, false, 0);
                      }}
                      className={`h-6 rounded-sm border transition cursor-pointer ${
                        on
                          ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] shadow-[0_0_8px_rgba(31,216,238,0.5)]"
                          : isNow
                            ? "border-white/70 bg-[var(--wl-panel-alt)]"
                            : beatTint
                              ? "border-[var(--wl-border)]/70 bg-[var(--wl-panel)]"
                              : "border-[var(--wl-border)]/40 bg-[var(--wl-bar)]"
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Right Pattern Selector A-H + Add to Song */}
      <div className="flex shrink-0 items-center justify-between gap-2 md:w-40 md:flex-col md:items-stretch md:border-l md:border-[var(--wl-border)]/50 md:pl-3">
        <div>
          <div className="text-[11px] font-semibold text-[var(--wl-text-muted)] mb-1.5">Patterns</div>
          <div className="grid min-w-32 grid-cols-4 gap-1">
            {["A", "B", "C", "D", "E", "F", "G", "H"].map((letter) => (
              <button
                key={letter}
                type="button"
                onClick={() => selectPattern(letter)}
                className={`h-8 rounded border text-xs font-bold cursor-pointer ${
                  activeLetter === letter
                    ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                    : "border-[var(--wl-border)] bg-[var(--wl-panel)] hover:border-[var(--wl-accent)]"
                }`}
              >
                {letter}
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={() => onAddPatternToSong(activeLetter)}
          className="h-9 w-full rounded-md bg-[var(--wl-accent)] text-[11px] font-bold text-[var(--wl-accent-ink)] hover:brightness-110 cursor-pointer"
        >
          Add {activeLetter} to the song
        </button>
      </div>
    </div>
  );
}

// =========================================================================
// 4. NOTE EDITOR (PIANO ROLL) + CLIP EDITOR
// =========================================================================
export function NoteEditorPanel({
  track,
  selectedClip,
  onUpdateTrack,
  onDuplicateClip,
}: {
  track: DawTrack | null;
  selectedClip: TimelineClip | null;
  onUpdateTrack: (patch: Partial<DawTrack>) => void;
  onDuplicateClip: () => void;
}) {
  if (!track) return null;

  if (track.kind === "audio") {
    return (
      <div className="flex h-full flex-wrap items-center gap-6 text-[12px]">
        {!selectedClip ? (
          <div className="text-[var(--wl-text-muted)]">Select an audio clip on the timeline to edit gain, pitch, speed, fades, or reverse.</div>
        ) : (
          <>
            <div>
              <div className="font-bold text-[var(--wl-accent)]">{selectedClip.name}</div>
              <div className="text-[11px] font-mono text-[var(--wl-text-dim)]">
                Bar {selectedClip.startBar.toFixed(2)} · Len {selectedClip.lengthBars.toFixed(2)} bars
              </div>
            </div>
            <WitaneKnob
              label="Gain"
              value={selectedClip.gainDb ?? 0}
              min={-18}
              max={12}
              defaultValue={0}
              valueLabel={`${(selectedClip.gainDb ?? 0).toFixed(1)} dB`}
              onChange={(gainDb) =>
                onUpdateTrack({
                  clips: track.clips.map((c) => (c.id === selectedClip.id ? { ...c, gainDb } : c)),
                })
              }
            />
            <WitaneKnob
              label="Pitch"
              value={selectedClip.pitchShift ?? 0}
              min={-12}
              max={12}
              defaultValue={0}
              valueLabel={`${Math.round(selectedClip.pitchShift ?? 0)} st`}
              onChange={(pitchShift) =>
                onUpdateTrack({
                  clips: track.clips.map((c) => (c.id === selectedClip.id ? { ...c, pitchShift: Math.round(pitchShift) } : c)),
                })
              }
            />
            <WitaneKnob
              label="Fade In"
              value={selectedClip.fadeInSec ?? 0}
              min={0}
              max={3}
              defaultValue={0}
              valueLabel={`${(selectedClip.fadeInSec ?? 0).toFixed(1)}s`}
              onChange={(fadeInSec) =>
                onUpdateTrack({
                  clips: track.clips.map((c) => (c.id === selectedClip.id ? { ...c, fadeInSec } : c)),
                })
              }
            />
            <WitaneKnob
              label="Fade Out"
              value={selectedClip.fadeOutSec ?? 0}
              min={0}
              max={3}
              defaultValue={0}
              valueLabel={`${(selectedClip.fadeOutSec ?? 0).toFixed(1)}s`}
              onChange={(fadeOutSec) =>
                onUpdateTrack({
                  clips: track.clips.map((c) => (c.id === selectedClip.id ? { ...c, fadeOutSec } : c)),
                })
              }
            />
            <button
              type="button"
              onClick={() =>
                onUpdateTrack({
                  clips: track.clips.map((c) => (c.id === selectedClip.id ? { ...c, reversed: !c.reversed } : c)),
                })
              }
              className={`rounded border px-3 py-1.5 text-[11px] font-bold cursor-pointer ${
                selectedClip.reversed
                  ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                  : "border-[var(--wl-border)] bg-[var(--wl-panel)]"
              }`}
            >
              Reverse
            </button>
            <button
              type="button"
              onClick={onDuplicateClip}
              className="inline-flex items-center gap-1 rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-3 py-1.5 text-[11px] font-semibold hover:border-[var(--wl-accent)] cursor-pointer"
            >
              <Copy className="h-3.5 w-3.5" /> Duplicate
            </button>
          </>
        )}
      </div>
    );
  }

  return <PianoRoll key={track.id} track={track} onChange={(midiNotes) => onUpdateTrack({ midiNotes })} />;
}

function PianoRoll({ track, onChange }: { track: DawTrack; onChange: (notes: MidiNote[]) => void }) {
  const notes = track.midiNotes ?? [];
  const steps = track.linearMidi ? Math.max(16, Math.ceil(track.clips[0]?.lengthBars ?? 1)*16,
    notes.reduce((end,n)=>Math.max(end,n.step+(n.durationSteps??1)),0)) : 16;
  const [fold, setFold] = useState(false);
  const [grid, setGrid] = useState(1);
  const [velocity, setVelocity] = useState(100);
  const [mode, setMode] = useState<"Pencil" | "Pointer">("Pencil");
  const [selection, setSelection] = useState<MidiNote | null>(null);
  const [draft, setDraft] = useState<MidiNote | null>(null);
  const selected = notes.find((note) => note.step === selection?.step && note.midi === selection.midi);
  const used = new Set(notes.map((note) => note.midi));
  const rows = fold && used.size ? [...used].sort((a,b) => b-a) : Array.from({ length: 128 }, (_, i) => 127 - i);
  const gridRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (gridRef.current && !fold) gridRef.current.scrollTop = (127 - 64) * 20;
  }, [fold]);

  function audition(note: MidiNote) {
    yartAudio.triggerInstrumentNote(note.midi, instrumentVoice(track.instrumentPatchId),
      (note.velocity ?? 1) * track.volume, track.pan, track.fxChain, track.autoPitch);
  }

  function commit(note: MidiNote, original?: MidiNote) {
    const remaining = notes.filter((n) => n !== original && !(n.step === note.step && n.midi === note.midi));
    onChange([...remaining, note]);
    setSelection(note);
    audition(note);
  }

  function beginEdit(event: React.PointerEvent<HTMLDivElement>, midi: number, note?: MidiNote) {
    if (event.button !== 0) return;
    if (!note && mode === "Pointer") {
      setSelection(null);
      return;
    }
    const lane = event.currentTarget;
    const bounds = lane.getBoundingClientRect();
    const stepWidth = bounds.width / steps;
    const start = Math.max(0, Math.min(steps - grid, Math.floor((event.clientX - bounds.left) / (stepWidth * grid)) * grid));
    const first = note ?? { midi, step: start, durationSteps: grid, velocity: velocity / 127 };
    const resizing = !note || (event.target as HTMLElement).hasAttribute("data-resize");
    const pointerId = event.pointerId;
    const originX = event.clientX;
    const originY = event.clientY;
    let candidate = first;
    lane.setPointerCapture(pointerId);
    setSelection(first);
    setDraft(first);
    function move(e: PointerEvent) {
      const dx = Math.round((e.clientX - originX) / stepWidth / grid) * grid;
      const dy = Math.round((e.clientY - originY) / 20);
      if (dx === 0 && dy === 0) {
        candidate = first;
      } else if (resizing) {
        const durationSteps = Math.max(1, Math.min(steps - first.step, (first.durationSteps ?? 1) + dx));
        candidate = { ...first, durationSteps };
      } else {
        const step = Math.max(0, Math.min(steps - (first.durationSteps ?? 1), first.step + dx));
        candidate = { ...first, step, midi: rows[rows.indexOf(midi) + dy] ?? midi };
      }
      setDraft(candidate);
    }
    function finish(e: PointerEvent) {
      lane.removeEventListener("pointermove", move);
      lane.removeEventListener("pointerup", finish);
      lane.removeEventListener("pointercancel", finish);
      setDraft(null);
      if (e.type === "pointercancel") return;
      if (note && candidate === note) audition(note);
      else commit(candidate, note);
    }
    lane.addEventListener("pointermove", move);
    lane.addEventListener("pointerup", finish);
    lane.addEventListener("pointercancel", finish);
  }

  const button = "wl-bevel shrink-0 cursor-pointer rounded px-2 py-1 disabled:opacity-40 disabled:cursor-default aria-pressed:text-[var(--wl-accent)]";
  const visible = draft ? [...notes.filter(n => n !== selected), draft] : notes;
  return (
    <div className="flex h-full min-h-0 flex-col gap-1.5 text-[11px]">
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto whitespace-nowrap">
        {(["Pointer","Pencil"] as const).map(tool => (
          <button key={tool} type="button" className={button} aria-pressed={mode === tool} onClick={() => setMode(tool)}>{tool}</button>
        ))}
        <select aria-label="Note grid" value={grid} onChange={e => setGrid(Number(e.target.value))} className="rounded bg-[var(--wl-panel)] p-1">
          {[1,2,4].map(step => <option key={step} value={step}>1/{16 / step}</option>)}
        </select>
        <button type="button" className={button} disabled={!notes.length} onClick={() => {
          const snapped = new Map<string, MidiNote>();
          for (const note of notes) {
            const step = Math.min(steps-grid, Math.round(note.step/grid)*grid);
            snapped.set(note.midi + "-" + step, { ...note, step, durationSteps: Math.min(note.durationSteps ?? 1, steps-step) });
          }
          onChange([...snapped.values()]);
          setSelection(null);
        }}>Quantize</button>
        <label className="mx-2 flex items-center gap-1">
          Velocity
          <input className="wl-slider w-20" type="range" min={1} max={127} value={selected ? Math.round((selected.velocity ?? 1)*127) : velocity}
            onChange={e => {
              const next = Number(e.target.value);
              setVelocity(next);
              if (selected) onChange(notes.map(n => n === selected ? { ...n, velocity: next / 127 } : n));
            }} />
          <span className="w-6 font-mono">{selected ? Math.round((selected.velocity ?? 1)*127) : velocity}</span>
        </label>
        {[-12,-1,1,12].map(offset => (
          <button key={offset} type="button" className={button} title="Transpose all notes" disabled={!notes.length || notes.some(n => n.midi + offset < 0 || n.midi + offset > 127)}
            onClick={() => {
              onChange(notes.map(n => ({ ...n, midi: n.midi + offset })));
              if (selected) setSelection({ ...selected, midi: selected.midi + offset });
              if (gridRef.current && !fold) gridRef.current.scrollTop -= offset * 20;
            }}>{offset > 0 ? "+" : ""}{offset}</button>
        ))}
        <button type="button" className={button} aria-pressed={fold} onClick={() => setFold(!fold)}>Fold</button>
        <button type="button" className={button} disabled={!selected} onClick={() => onChange(notes.filter(n => n !== selected))}>Delete</button>
        <button type="button" className={button} disabled={!notes.length} onClick={() => onChange([])}>Clear notes</button>
      </div>
      <div ref={gridRef} className="min-h-0 flex-1 overflow-auto rounded border border-[var(--wl-border)]">
        {rows.map(midi => {
          const name = KEYS[midi % 12] + (Math.floor(midi / 12)-1);
          const black = name.includes("#");
          return (
            <div key={midi} className="flex h-5" style={{minWidth:48+steps*23}}>
              <button type="button" className={`sticky left-0 z-10 w-12 shrink-0 border-b border-black/60 pr-1 text-right font-mono text-[10px] active:bg-cyan-400 ${black ? "bg-slate-950 text-slate-200" : "bg-slate-200 text-slate-900"}`}
                onClick={() => audition({midi, step:0, velocity:velocity/127})}>{name}</button>
              <div className={`relative flex flex-1 touch-none border-b border-[var(--wl-border)]/30 ${black ? "bg-black/25" : "bg-[var(--wl-panel)]/50"}`}
                onPointerDown={event => {
                  const target = (event.target as HTMLElement).closest<HTMLElement>("[data-note]");
                  beginEdit(event, midi, target ? notes[Number(target.dataset.note)] : undefined);
                }}>
                <div className="absolute inset-0 pointer-events-none" style={{backgroundImage:"linear-gradient(to right,var(--wl-border) 1px,transparent 1px),linear-gradient(to right,#709bd633 1px,transparent 1px)",backgroundSize:(400/steps)+"% 100%,"+(100*grid/steps)+"% 100%"}}/>
                {visible.filter(n => n.midi === midi).map(n => (
                  <button type="button" key={n.step} data-note={notes.indexOf(n)} aria-label={name + ", step " + (n.step+1)}
                    title="Drag to move, drag right edge to resize, right-click to delete"
                    onContextMenu={e => { e.preventDefault(); onChange(notes.filter(note => note !== n)); }}
                    onClick={e => { if (e.detail === 0) { setSelection(n); audition(n); } }}
                    className={`absolute inset-y-px cursor-grab rounded-sm border text-left text-[9px] text-slate-950 ${n === selected || n === draft ? "border-white bg-amber-300" : "border-cyan-100/60 bg-[var(--wl-accent)]"}`}
                    style={{ left: n.step * 100 / steps + "%", width: (n.durationSteps ?? 1) * 100 / steps + "%" }}>
                    <span className="pl-1">{name}</span>
                    <span data-resize className="absolute inset-y-0 right-0 w-2 cursor-ew-resize border-l border-black/30" />
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// =========================================================================
// 5. FX EFFECTS RACK (Exact WitAnE step_40_shot_1.png)
// =========================================================================
export function FxEffectsPanel({
  track,
  onOpenPicker,
  onUpdateTrack,
  onFlash,
}: {
  track: DawTrack;
  onOpenPicker: () => void;
  onUpdateTrack: (patch: Partial<DawTrack>) => void;
  onFlash: (msg: string) => void;
}) {
  const allPlugins = useMemo(() => getAllFxPlugins(), []);
  const [presetIdx, setPresetIdx] = useState(0);
  const { getMix, setMix } = effectMixControls(track, onUpdateTrack);
  const revSend = getMix("studio-reverb");
  const delSend = getMix("filter-echo");
  const setRevSend = (value: number) => setMix("studio-reverb", Math.round(value));
  const setDelSend = (value: number) => setMix("filter-echo", Math.round(value));

  const applyPreset = (idx: number) => {
    const safeIdx = ((idx % FX_PRESETS.length) + FX_PRESETS.length) % FX_PRESETS.length;
    setPresetIdx(safeIdx);
    const preset = FX_PRESETS[safeIdx];
    const mods: FxModuleInstance[] = [];
    preset.pluginIds.forEach((pid, i) => {
      const def = allPlugins.find((p) => p.id === pid);
      if (def) mods.push(createModuleInstance(def, `fx-pre-${safeIdx}-${i}`));
    });
    onUpdateTrack({ fxChain: mods, activePresetName: preset.name });
    onFlash(`Loaded FX preset: ${preset.name}`);
  };

  return (
    <div className="flex h-full gap-3 overflow-x-auto">
      {/* Presets, gain and effect mix */}
      <div className="flex w-48 shrink-0 flex-col justify-between rounded-md border border-[var(--wl-border)]/70 bg-[var(--wl-bar)]/70 p-2 text-[11px]">
        <div className="space-y-1.5">
          <div className="font-bold truncate text-[var(--wl-text)]">{track.name}</div>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => applyPreset(presetIdx - 1)} className="rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] p-1 hover:border-[var(--wl-accent)] cursor-pointer"><ChevronLeft className="h-3 w-3" /></button>
            <button type="button" onClick={() => applyPreset(presetIdx)} className="flex-1 truncate rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2 py-0.5 text-[10px] font-semibold hover:border-[var(--wl-accent)] cursor-pointer">
              {track.activePresetName || "Choose a preset"}
            </button>
            <button type="button" onClick={() => applyPreset(presetIdx + 1)} className="rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] p-1 hover:border-[var(--wl-accent)] cursor-pointer"><ChevronRight className="h-3 w-3" /></button>
          </div>
          <div className="space-y-0.5">
            <div className="flex justify-between text-[10px]">
              <span className="text-[var(--wl-text-muted)]">Track gain</span>
              <span className="font-mono">{gainToDb(track.volume)}</span>
            </div>
            <input
              type="range"
              min={0}
              max={1.2}
              step={0.01}
              value={track.volume}
              onChange={(e) => {
                const v = Number(e.target.value);
                onUpdateTrack({ volume: v });
                yartAudio.updateTrackMix(track.id, v, track.pan, !track.muted);
              }}
              className="wl-slider w-full"
            />
          </div>
        </div>
        <div className="flex items-center justify-around pt-1 border-t border-[var(--wl-border)]/40">
          <WitaneKnob size={26} label="Reverb" value={revSend} min={0} max={100} defaultValue={0} valueLabel={revSend === 0 ? "-inf" : `${Math.round(revSend)}%`} onChange={setRevSend} />
          <WitaneKnob size={26} label="Delay" value={delSend} min={0} max={100} defaultValue={0} valueLabel={delSend === 0 ? "-inf" : `${Math.round(delSend)}%`} onChange={setDelSend} />
        </div>
      </div>

      {/* Add effect */}
      <div className="flex w-28 shrink-0 flex-col gap-1.5">
        <button
          type="button"
          onClick={onOpenPicker}
          className="flex flex-1 flex-col items-center justify-center gap-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-panel)] hover:border-[var(--wl-accent)] hover:bg-[var(--wl-panel-alt)] cursor-pointer"
        >
          <Plus className="h-5 w-5 text-[var(--wl-accent)]" />
          <span className="text-[11px] font-bold">Add effect</span>
        </button>
      </div>

      {/* Loaded FX Cards */}
      {(track.fxChain ?? []).length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center text-center text-[var(--wl-text-muted)]">
          <div className="text-[13px] font-bold text-[var(--wl-text)]">Nothing on this track yet</div>
          <div className="text-[11px]">Add an effect, or start from a preset.</div>
        </div>
      ) : (
        (track.fxChain ?? []).map((mod) => (
          <div
            key={mod.instanceId}
            className="flex w-52 shrink-0 flex-col justify-between rounded-md border border-[var(--wl-border)] bg-[var(--wl-panel)] p-2.5 text-[11px]"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="font-bold truncate text-[var(--wl-accent)]">
                {allPlugins.find((p) => p.id === mod.pluginId)?.name ?? mod.pluginId}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTrack({
                      fxChain: (track.fxChain ?? []).map((m) =>
                        m.instanceId === mod.instanceId ? { ...m, enabled: !m.enabled } : m,
                      ),
                    })
                  }
                  className={`rounded px-1.5 py-0.5 text-[9px] font-bold cursor-pointer ${
                    mod.enabled ? "bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]" : "bg-[var(--wl-surface)] text-[var(--wl-text-dim)]"
                  }`}
                >
                  {mod.enabled ? "ON" : "OFF"}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateTrack({
                      fxChain: (track.fxChain ?? []).filter((m) => m.instanceId !== mod.instanceId),
                    })
                  }
                  className="text-[var(--wl-text-dim)] hover:text-rose-400 cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-around gap-2 pt-2">
              {Object.entries(mod.params)
                .slice(0, 4)
                .map(([pKey, pVal]) => (
                  <WitaneKnob
                    key={pKey}
                    size={30}
                    label={pKey.slice(0, 6)}
                    value={pVal}
                    min={0}
                    max={100}
                    defaultValue={50}
                    valueLabel={`${Math.round(pVal)}`}
                    onChange={(nextVal) =>
                      onUpdateTrack({
                        fxChain: (track.fxChain ?? []).map((m) =>
                          m.instanceId === mod.instanceId
                            ? { ...m, params: { ...m.params, [pKey]: nextVal } }
                            : m,
                        ),
                      })
                    }
                  />
                ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}

// =========================================================================
// 6. MIXER CONSOLE (Vertical Hardware Faders + Reverb/Delay/Master — step_40_shot_3.png)
// =========================================================================
export function MixerConsolePanel({
  tracks,
  masterVol,
  masteringOn,
  isPlaying,
  onChangeMasterVol,
  onUpdateTrack,
  onOpenFxForTrack,
}: {
  tracks: DawTrack[];
  masterVol: number;
  masteringOn: boolean;
  isPlaying: boolean;
  onChangeMasterVol: (v: number) => void;
  onUpdateTrack: (trackId: string, patch: Partial<DawTrack>) => void;
  onOpenFxForTrack: (trackId: string) => void;
}) {
  return (
    <div className="flex h-full items-stretch justify-between gap-2 overflow-x-auto">
      <div className="flex items-stretch gap-1.5">
        {tracks.map((t) => (
          <div
            key={t.id}
            className="flex w-24 shrink-0 flex-col justify-between rounded-md border border-[var(--wl-border)] bg-[var(--wl-panel)] p-1.5 text-[10px]"
          >
            <div className="rounded px-1.5 py-0.5 font-bold truncate text-black" style={{ backgroundColor: t.color }}>
              {t.name}
            </div>
            {/* FX Insert slots */}
            <button
              type="button"
              onClick={() => onOpenFxForTrack(t.id)}
              className="rounded border border-[var(--wl-border)]/60 bg-[var(--wl-surface)] py-0.5 text-[9px] text-[var(--wl-text-muted)] hover:border-[var(--wl-accent)] cursor-pointer truncate px-1"
            >
              {(t.fxChain?.length ?? 0) > 0 ? `${t.fxChain!.length} FX` : "+ FX"}
            </button>
            <div className="flex items-center justify-between px-0.5">
              <WitaneKnob
                size={24}
                value={t.pan}
                min={-1}
                max={1}
                defaultValue={0}
                onChange={(pan) => {
                  onUpdateTrack(t.id, { pan });
                  yartAudio.updateTrackMix(t.id, t.volume, pan, !t.muted);
                }}
              />
              <div className="flex gap-0.5">
                <button
                  type="button"
                  onClick={() => onUpdateTrack(t.id, { muted: !t.muted })}
                  className={`h-5 w-5 rounded border font-bold cursor-pointer ${t.muted ? "bg-amber-500 text-black border-amber-400" : "border-[var(--wl-border)] bg-[var(--wl-surface)]"}`}
                >
                  M
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateTrack(t.id, { solo: !t.solo })}
                  className={`h-5 w-5 rounded border font-bold cursor-pointer ${t.solo ? "bg-[var(--wl-accent)] text-black border-[var(--wl-accent)]" : "border-[var(--wl-border)] bg-[var(--wl-surface)]"}`}
                >
                  S
                </button>
              </div>
            </div>
            {/* Vertical Fader + LED Meter */}
            <div className="flex flex-1 items-center justify-center gap-2 py-1 min-h-[80px]">
              <WitaneVerticalFader
                value={t.volume}
                height={76}
                stripeColor={t.color}
                onChange={(v) => {
                  onUpdateTrack(t.id, { volume: v });
                  yartAudio.updateTrackMix(t.id, v, t.pan, !t.muted);
                }}
              />
              <div className="h-[76px] w-2 rounded-sm bg-[var(--wl-bg)] overflow-hidden flex flex-col justify-end border border-[var(--wl-border)]/40">
                <div
                  className="w-full transition-all duration-150"
                  style={{
                    height: isPlaying && !t.muted ? `${Math.min(100, Math.round(t.volume * 75))}%` : "4%",
                    background: "linear-gradient(to top, #22c55e, #1FD8EE, #f59e0b)",
                  }}
                />
              </div>
            </div>
            <div className="text-center font-mono text-[9px] text-[var(--wl-text-muted)]">{gainToDb(t.volume)}</div>
          </div>
        ))}
      </div>

      {/* Pinned Right Buses: Reverb (Green) · Delay (Pink) · Master (Magenta) */}
      <div className="flex items-stretch gap-1.5 shrink-0">
        {[
          { name: "Reverb", color: "#84CC16", fx: "All-Round Rev" },
          { name: "Delay", color: "#F472B6", fx: "Echo" },
          { name: "Master", color: "#EC4899", fx: masteringOn ? "Mastered" : "Stereo Out" },
        ].map((bus) => (
          <div
            key={bus.name}
            className="flex w-24 shrink-0 flex-col justify-between rounded-md border border-[var(--wl-border)] bg-[var(--wl-panel)] p-1.5 text-[10px]"
          >
            <div className="rounded px-1.5 py-0.5 font-bold text-black" style={{ backgroundColor: bus.color }}>
              {bus.name}
            </div>
            <div className="rounded bg-[var(--wl-surface)] px-1.5 py-0.5 text-[9px] text-[var(--wl-text-muted)] truncate">
              {bus.fx}
            </div>
            <div className="flex flex-1 items-center justify-center gap-2 py-1 min-h-[80px]">
              <WitaneVerticalFader
                value={bus.name === "Master" ? masterVol : 0.85}
                height={76}
                stripeColor={bus.color}
                onChange={(v) => {
                  if (bus.name === "Master") onChangeMasterVol(v);
                }}
              />
              <div className="h-[76px] w-2 rounded-sm bg-[var(--wl-bg)] overflow-hidden flex flex-col justify-end border border-[var(--wl-border)]/40">
                <div
                  className="w-full transition-all duration-150"
                  style={{
                    height: isPlaying ? `${Math.min(100, Math.round((bus.name === "Master" ? masterVol : 0.6) * 75))}%` : "4%",
                    backgroundColor: bus.color,
                  }}
                />
              </div>
            </div>
            <div className="text-center font-mono text-[9px] text-[var(--wl-text-muted)]">
              {bus.name === "Master" ? gainToDb(masterVol) : "0 dB"}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// =========================================================================
// 7. MASTERING PANEL (Exact WitAnE step_40_shot_4.png)
// =========================================================================
export function MasteringPanel({
  masteringOn,
  cardId,
  intensity,
  isPlaying,
  onToggle,
  onSelectCard,
  onChangeIntensity,
}: {
  masteringOn: boolean;
  cardId: string;
  intensity: number;
  isPlaying: boolean;
  onToggle: () => void;
  onSelectCard: (id: string) => void;
  onChangeIntensity: (v: number) => void;
}) {
  const [lows, setLows] = useState(0);
  const [mids, setMids] = useState(0);
  const [highs, setHighs] = useState(0);
  const [width, setWidth] = useState(0);
  const [loudness, setLoudness] = useState(0);

  return (
    <div className="flex flex-wrap lg:flex-nowrap h-full gap-4 overflow-x-auto">
      <div className="flex-1 min-w-[290px] space-y-2">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggle}
            className={`rounded border px-3 py-1 text-[11px] font-bold cursor-pointer ${
              masteringOn
                ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                : "border-[var(--wl-border)] bg-[var(--wl-panel)]"
            }`}
          >
            {masteringOn ? "Mastering on" : "Mastering off"}
          </button>
          <span className="text-[11px] text-[var(--wl-text-dim)]">Runs last, after the master fader effects.</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {MASTERING_CARDS.map((card) => {
            const active = cardId === card.id;
            return (
              <button
                key={card.id}
                type="button"
                onClick={() => onSelectCard(card.id)}
                className={`rounded-md border p-2 text-left transition cursor-pointer ${
                  active
                    ? "border-[var(--wl-accent)] bg-[var(--wl-panel-alt)]"
                    : "border-[var(--wl-border)]/70 bg-[var(--wl-panel)] hover:border-[var(--wl-accent)]/70"
                }`}
              >
                <div className={`text-[12px] font-bold ${active ? "text-amber-300" : "text-[var(--wl-text)]"}`}>
                  {card.name}
                </div>
                <div className="mt-0.5 text-[10px] text-[var(--wl-text-muted)] leading-snug line-clamp-2">
                  {card.desc}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Center: Intensity Dial + 5 Knobs (Lows, Mids, Highs, Width, Loudness) */}
      <div className="flex items-center gap-4 border-l border-[var(--wl-border)]/50 pl-4 shrink-0">
        <WitaneKnob
          size={64}
          label="Intensity"
          value={intensity}
          min={0}
          max={100}
          defaultValue={60}
          valueLabel={`${Math.round(intensity)}%`}
          onChange={onChangeIntensity}
        />
        <div className="grid grid-cols-3 gap-x-3 gap-y-2">
          <WitaneKnob size={30} label="Lows" value={lows} min={-6} max={6} defaultValue={0} valueLabel={`${lows.toFixed(0)} dB`} onChange={setLows} />
          <WitaneKnob size={30} label="Mids" value={mids} min={-6} max={6} defaultValue={0} valueLabel={`${mids.toFixed(0)} dB`} onChange={setMids} />
          <WitaneKnob size={30} label="Highs" value={highs} min={-6} max={6} defaultValue={0} valueLabel={`${highs.toFixed(0)} dB`} onChange={setHighs} />
          <WitaneKnob size={30} label="Width" value={width} min={-50} max={50} defaultValue={0} valueLabel={`${Math.round(width)}%`} onChange={setWidth} />
          <WitaneKnob size={30} label="Loudness" value={loudness} min={-6} max={6} defaultValue={0} valueLabel={`${loudness.toFixed(0)} dB`} onChange={setLoudness} />
        </div>
      </div>

      {/* Right: LUFS / Peak / Spectrum Readout */}
      <div className="hidden xl:flex w-64 shrink-0 flex-col justify-between rounded-md border border-[var(--wl-border)]/60 bg-[var(--wl-bg)]/80 p-2.5 text-[10px]">
        <div className="grid grid-cols-3 gap-2">
          <div>
            <div className="text-[var(--wl-text-dim)]">Loudness now</div>
            <div className="font-mono font-bold text-[var(--wl-accent)]">
              {isPlaying ? `${(-14 + (intensity - 60) * 0.06).toFixed(1)} LUFS` : "— LUFS"}
            </div>
          </div>
          <div>
            <div className="text-[var(--wl-text-dim)]">Whole song</div>
            <div className="font-mono font-bold text-amber-300">{isPlaying ? "-13.8 LUFS" : "— LUFS"}</div>
          </div>
          <div>
            <div className="text-[var(--wl-text-dim)]">Highest peak</div>
            <div className="font-mono font-bold">{isPlaying ? "-0.8 dB" : "— dB"}</div>
          </div>
        </div>
        <div className="flex items-end gap-1 h-20 pt-2">
          {Array.from({ length: 24 }, (_, i) => {
            const h = isPlaying ? 20 + ((i * 29 + Math.round(intensity)) % 75) : 6;
            return (
              <div
                key={i}
                className="flex-1 rounded-t-sm transition-all duration-150"
                style={{ height: `${h}%`, backgroundColor: "var(--wl-accent)", opacity: isPlaying ? 0.85 : 0.25 }}
              />
            );
          })}
        </div>
        <div className="flex justify-between font-mono text-[9px] text-[var(--wl-text-dim)]">
          <span>100</span>
          <span>1k</span>
          <span>10k</span>
        </div>
      </div>
    </div>
  );
}

function effectMixControls(track: DawTrack, onUpdateTrack: (patch: Partial<DawTrack>) => void) {
  const chain = track.fxChain ?? [];
  const getMix = (id: string) => chain.find((fx) => fx.pluginId === id && fx.enabled)?.params.mix ?? 0;
  const setMix = (id: string, mix: number) => {
    const effect = chain.find((fx) => fx.pluginId === id);
    if (effect) {
      onUpdateTrack({
        fxChain: chain.map((fx) => fx === effect
          ? { ...fx, enabled: mix > 0, params: { ...fx.params, mix } }
          : fx),
      });
    } else if (mix > 0) {
      const plugin = getAllFxPlugins().find((entry) => entry.id === id);
      if (plugin) onUpdateTrack({ fxChain: [...chain, createModuleInstance(plugin, crypto.randomUUID(), { mix })] });
    }
  };
  return { getMix, setMix };
}

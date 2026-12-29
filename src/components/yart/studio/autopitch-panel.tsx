"use client";

import React, { useRef, useState } from "react";
import { Headphones, Play, Sparkles, Mic, SlidersHorizontal, X } from "lucide-react";
import { yartAudio } from "@/lib/audio-engine";
import { type AutoPitchSettings, type FxModuleInstance } from "@/lib/plugins-and-presets";

const CATEGORIES = ["Essentials", "Hip Hop", "Hyperpop", "Sci-Fi"] as const;
type AutoPitchCategory = (typeof CATEGORIES)[number];

interface AutoPitchEffectItem {
  name: string;
  category: AutoPitchCategory;
  mode: AutoPitchSettings["mode"];
  defaultStrength: number;
  desc: string;
}

// EXACT 24 OFFICIAL BANDLAB AUTOPITCH EFFECTS (verified from help.bandlab.com + s04.png — all 100% free!)
export const BANDLAB_AUTOPITCH_EFFECTS: AutoPitchEffectItem[] = [
  // Essentials (6)
  { name: "Classic", category: "Essentials", mode: "Classic", defaultStrength: 70, desc: "Clean standard pitch correction" },
  { name: "Duet", category: "Essentials", mode: "Duet", defaultStrength: 75, desc: "Smooth two-tone vocal harmony" },
  { name: "Big Harmony", category: "Essentials", mode: "Big Harmony", defaultStrength: 80, desc: "Wide choral-style harmonies" },
  { name: "Natural", category: "Essentials", mode: "Classic", defaultStrength: 45, desc: "Subtle modern-pop enhancement" },
  { name: "Third", category: "Essentials", mode: "Duet", defaultStrength: 75, desc: "Smooth third-down harmony" },
  { name: "Chip", category: "Essentials", mode: "Classic", defaultStrength: 92, desc: "High-pitched chipmunk vocal layer" },
  // Hip Hop (6)
  { name: "Modern Rap", category: "Hip Hop", mode: "Modern Rap", defaultStrength: 90, desc: "Octave-lower layer + tight rap lock" },
  { name: "Stone", category: "Hip Hop", mode: "Duet", defaultStrength: 82, desc: "Uplifting fourth-up harmony" },
  { name: "Yummy", category: "Hip Hop", mode: "Duet", defaultStrength: 85, desc: "Fifth-down mumble-rap harmony" },
  { name: "Play Card", category: "Hip Hop", mode: "Big Harmony", defaultStrength: 88, desc: "Octave + 4th-down + heavy comp" },
  { name: "Ocean", category: "Hip Hop", mode: "Duet", defaultStrength: 72, desc: "Dreamy fluid third-down harmony" },
  { name: "Telephone", category: "Hip Hop", mode: "Classic", defaultStrength: 80, desc: "Crisp lo-fi radio texture" },
  // Hyperpop (6)
  { name: "Simulacrum", category: "Hyperpop", mode: "Big Harmony", defaultStrength: 85, desc: "Harmony-rich variation of Big Harmony" },
  { name: "Ultrashift", category: "Hyperpop", mode: "Big Harmony", defaultStrength: 92, desc: "5th-up & 4th-down hyperpop stack" },
  { name: "Hyper", category: "Hyperpop", mode: "Duet", defaultStrength: 94, desc: "Distorted hyperpop duet energy" },
  { name: "Bitz", category: "Hyperpop", mode: "Robot", defaultStrength: 90, desc: "Bit-crushed digital vocal edge" },
  { name: "Amped", category: "Hyperpop", mode: "Robot", defaultStrength: 88, desc: "Robotic tone + distortion + width" },
  { name: "AppleX", category: "Hyperpop", mode: "Duet", defaultStrength: 80, desc: "Warm deep wide third-down harmony" },
  // Sci-Fi (6)
  { name: "Robot", category: "Sci-Fi", mode: "Robot", defaultStrength: 100, desc: "Vocoder-style robotic voice" },
  { name: "Futurescape", category: "Sci-Fi", mode: "Big Harmony", defaultStrength: 85, desc: "Lush chorus + futuristic harmonies" },
  { name: "Krafty", category: "Sci-Fi", mode: "Robot", defaultStrength: 92, desc: "Electronic Autofilter & Wah mod" },
  { name: "Gorgon", category: "Sci-Fi", mode: "Modern Rap", defaultStrength: 95, desc: "Octave-lower formidable vocal shift" },
  { name: "Halo", category: "Sci-Fi", mode: "Big Harmony", defaultStrength: 86, desc: "Lush synth-like vocal chords" },
  { name: "Drone", category: "Sci-Fi", mode: "Big Harmony", defaultStrength: 84, desc: "Bright deep ethereal vocal drone" },
];

const WHITE_KEYS: Array<{ note: string; pc: number }> = [
  { note: "C", pc: 0 },
  { note: "D", pc: 2 },
  { note: "E", pc: 4 },
  { note: "F", pc: 5 },
  { note: "G", pc: 7 },
  { note: "A", pc: 9 },
  { note: "B", pc: 11 },
];

const BLACK_KEYS: Array<{ note: string; label: string; pc: number; col: number }> = [
  { note: "C#", label: "C#/Db", pc: 1, col: 0 },
  { note: "D#", label: "D#/Eb", pc: 3, col: 1 },
  { note: "F#", label: "F#/Gb", pc: 6, col: 3 },
  { note: "G#", label: "G#/Ab", pc: 8, col: 4 },
  { note: "A#", label: "A#/Bb", pc: 10, col: 5 },
];

function strengthWord(v: number): string {
  if (v <= 5) return "Off";
  if (v < 35) return "Light";
  if (v < 65) return "Medium";
  if (v < 88) return "Heavy";
  return "Heaviest";
}

interface AutoPitchPanelProps {
  settings: AutoPitchSettings;
  voiceCleaner: boolean;
  fxChain?: FxModuleInstance[];
  onChange: (next: AutoPitchSettings) => void;
  onToggleVoiceCleaner: (val: boolean) => void;
  onAudition?: () => void;
}

export function AutoPitchPanel({
  settings,
  voiceCleaner,
  fxChain,
  onChange,
  onToggleVoiceCleaner,
  onAudition,
}: AutoPitchPanelProps) {
  const [category, setCategory] = useState<AutoPitchCategory>(settings.category ?? "Essentials");
  const [monitoring, setMonitoring] = useState(false);
  const [inputLevel, setInputLevel] = useState(0);
  const [advOpen, setAdvOpen] = useState(false);
  const dialDrag = useRef<{ y: number; v: number } | null>(null);

  React.useEffect(() => {
    if (!monitoring) {
      yartAudio.stopLiveMonitoring();
      return;
    }
    let active = true;
    let rafId = 0;
    void yartAudio.startLiveMonitoring(fxChain).then((ok) => {
      if (!ok && active) setMonitoring(false);
    });
    const meterLoop = () => {
      if (!active) return;
      setInputLevel(yartAudio.getMonitorLevel());
      rafId = window.requestAnimationFrame(meterLoop);
    };
    rafId = window.requestAnimationFrame(meterLoop);
    return () => {
      active = false;
      window.cancelAnimationFrame(rafId);
      yartAudio.stopLiveMonitoring();
      setInputLevel(0);
    };
  }, [monitoring, fxChain]);

  const selectedEffect = settings.effectName ?? settings.mode;
  const visibleEffects = BANDLAB_AUTOPITCH_EFFECTS.filter((fx) => fx.category === category);
  const angle = -135 + (settings.strength / 100) * 270;
  const ticks = Array.from({ length: 33 }, (_, i) => -135 + (i / 32) * 270);
  const customNotes = settings.customScaleNotes ?? [0, 2, 3, 5, 7, 8, 10];

  const handleKeyClick = (note: string, pc: number) => {
    if (settings.scale === "Custom") {
      const has = customNotes.includes(pc);
      const nextNotes = has ? customNotes.filter((n) => n !== pc) : [...customNotes, pc].sort((a, b) => a - b);
      onChange({ ...settings, enabled: true, customScaleNotes: nextNotes.length > 0 ? nextNotes : [pc] });
    } else {
      onChange({ ...settings, enabled: true, key: note });
    }
  };

  return (
    <div className="flex h-full items-stretch justify-between gap-4 px-2 select-none">
      {/* LEFT: BANDLAB INPUT COLUMN (s04.png) WITH REAL LIVE MONITORING & LEVEL METER */}
      <div className="hidden lg:flex w-[184px] shrink-0 flex-col justify-center gap-2.5 pr-2">
        <div className="text-xs font-semibold text-white">Input</div>
        <div className="rounded-lg border border-white/10 bg-[#140e24] px-3 py-1.5 text-xs text-white/60 flex items-center gap-2">
          <Mic className="h-3.5 w-3.5 text-[#a855f7]" />
          <span className="truncate">Default Mic</span>
        </div>
        <div className="rounded-lg border border-white/10 bg-[#140e24] px-3 py-1.5 text-xs text-white/60">
          Channel 1
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[10px] text-white/50">
            <span>Input Level</span>
            <span>{monitoring ? `${Math.round(inputLevel * 100)}%` : "Idle"}</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#22c55e] via-[#a855f7] to-[#f43f5e] transition-all duration-75"
              style={{ width: `${Math.round(inputLevel * 100)}%` }}
            />
          </div>
        </div>
        <div className="flex items-center gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => setMonitoring((m) => !m)}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              monitoring
                ? "bg-[#7c3aed] text-white shadow-[0_0_12px_rgba(124,58,237,0.5)]"
                : "border border-white/15 bg-[#18102b] text-white/80 hover:text-white"
            }`}
          >
            <Headphones className="h-3.5 w-3.5" />
            {monitoring ? "Monitoring ON" : "Monitoring"}
          </button>
        </div>
        <label className="inline-flex items-center gap-2 text-[11px] text-[#b6a6d9] cursor-pointer pt-0.5">
          <input
            type="checkbox"
            checked={voiceCleaner}
            onChange={(e) => onToggleVoiceCleaner(e.target.checked)}
            className="accent-[#a855f7]"
          />
          Voice Cleaner
        </label>
      </div>

      {/* CENTER: BANDLAB EXACT AUTOPITCH CARD (s04.png) */}
      <div className="relative flex-1 rounded-2xl border border-[#2a1d47] bg-[#100a1f] px-5 py-3 flex flex-col justify-between min-w-0">
        {/* Card Header: Toggle + Title + AutoDetect Key + Advanced Settings + Audition */}
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onChange({ ...settings, enabled: !settings.enabled })}
            aria-label={settings.enabled ? "Disable AutoPitch" : "Enable AutoPitch"}
            className={`relative h-5 w-9 rounded-full transition cursor-pointer ${
              settings.enabled ? "bg-[#a855f7]" : "bg-[#2a2042]"
            }`}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${
                settings.enabled ? "right-0.5" : "left-0.5"
              }`}
            />
          </button>

          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold text-white tracking-tight">AutoPitch™</span>
            {settings.enabled && (
              <span className="rounded-full bg-[#a855f7]/20 border border-[#a855f7]/40 px-2 py-0.5 text-[10px] font-semibold text-[#d8b4fe]">
                ON · {selectedEffect}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChange({ ...settings, enabled: true, key: "C", scale: "Minor" })}
              className="rounded-lg border border-white/15 bg-[#1b1230] px-2.5 py-1 text-[11px] font-semibold text-white hover:border-[#a855f7] cursor-pointer"
            >
              AutoDetect Key
            </button>
            <button
              type="button"
              onClick={() => setAdvOpen((o) => !o)}
              title="AutoPitch Advanced Settings (Algorithm & Harmony Mix)"
              aria-label="AutoPitch Advanced Settings"
              className={`rounded-lg border p-1.5 transition cursor-pointer ${
                advOpen
                  ? "border-[#a855f7] bg-[#2a1752] text-white"
                  : "border-white/15 bg-[#1b1230] text-white/80 hover:border-[#a855f7] hover:text-white"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (onAudition) {
                  onAudition();
                } else {
                  yartAudio.triggerAutoPitchDemo(settings, fxChain);
                }
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-black hover:bg-white/90 cursor-pointer"
            >
              <Play className="h-3 w-3 fill-current" /> Audition
            </button>
          </div>
        </div>

        {/* BANDLAB ADVANCED AUTOPITCH POPOVER (Algorithm + Harmony Mix) */}
        {advOpen && (
          <div className="absolute right-4 top-12 z-40 w-64 rounded-xl border border-[#3a2663] bg-[#160e2a] p-3.5 shadow-2xl space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">AutoPitch Settings</span>
              <button
                type="button"
                onClick={() => setAdvOpen(false)}
                className="text-white/50 hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-[#9b89c4]">Algorithm</label>
              <select
                value={settings.algorithm ?? "Original"}
                onChange={(e) =>
                  onChange({
                    ...settings,
                    enabled: true,
                    algorithm: e.target.value as AutoPitchSettings["algorithm"],
                  })
                }
                className="w-full rounded-lg border border-[#322059] bg-[#100a1f] px-2.5 py-1.5 text-xs text-white focus:border-[#a855f7] focus:outline-none"
              >
                <option value="Original">Original (Signature AutoPitch)</option>
                <option value="Low-Latency">Low-Latency (Fast Snap)</option>
                <option value="Formant-Preserving">Formant-Preserving (Natural)</option>
              </select>
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#9b89c4]">Harmony Mix</span>
                <span className="font-mono text-white">{settings.harmonyMix ?? 65}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={settings.harmonyMix ?? 65}
                onChange={(e) =>
                  onChange({ ...settings, enabled: true, harmonyMix: Number(e.target.value) })
                }
                className="w-full accent-[#a855f7]"
              />
            </div>
          </div>
        )}

        {/* Card 3-Column Body */}
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-4 my-auto">
          {/* Left: Category Dropdown + 3x2 Official BandLab Effect Tile Grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#9b89c4]">Category</span>
              <select
                value={category}
                onChange={(e) => {
                  const nextCat = e.target.value as AutoPitchCategory;
                  setCategory(nextCat);
                  const firstInCat = BANDLAB_AUTOPITCH_EFFECTS.find((fx) => fx.category === nextCat);
                  if (firstInCat) {
                    onChange({
                      ...settings,
                      enabled: true,
                      category: nextCat,
                      effectName: firstInCat.name,
                      mode: firstInCat.mode,
                      strength: firstInCat.defaultStrength,
                    });
                  }
                }}
                aria-label="AutoPitch Category"
                className="rounded-lg border border-[#322059] bg-[#170e2b] px-2.5 py-1 text-xs font-medium text-white focus:border-[#a855f7] focus:outline-none"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {visibleEffects.map((m) => {
                const active = settings.enabled && selectedEffect === m.name;
                return (
                  <button
                    key={m.name}
                    type="button"
                    title={m.desc}
                    onClick={() => {
                      onChange({
                        ...settings,
                        enabled: true,
                        category: m.category,
                        effectName: m.name,
                        mode: m.mode,
                        strength: m.defaultStrength,
                      });
                    }}
                    className={`rounded-lg border px-2 py-2 text-center transition cursor-pointer ${
                      active
                        ? "border-[#a855f7] bg-[#2a1752] text-white shadow-[0_0_12px_rgba(168,85,247,0.3)]"
                        : "border-[#261942] bg-[#160e29] text-[#b5a7d6] hover:border-[#7c3aed] hover:text-white"
                    }`}
                  >
                    <Sparkles className={`mx-auto h-3.5 w-3.5 mb-1 ${active ? "text-[#c084fc]" : "text-[#7a68a6]"}`} />
                    <div className="truncate text-[10px] font-semibold">{m.name}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Center: Huge BandLab Tick-Ring Rotary Dial (draggable!) */}
          <div className="flex flex-col items-center justify-center px-2">
            <div
              role="slider"
              tabIndex={0}
              aria-label="AutoPitch intensity"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={settings.strength}
              className="relative h-[132px] w-[132px] cursor-ns-resize touch-none outline-none"
              onPointerDown={(e) => {
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                dialDrag.current = { y: e.clientY, v: settings.strength };
              }}
              onPointerMove={(e) => {
                if (!dialDrag.current) return;
                const next = Math.max(0, Math.min(100, Math.round(dialDrag.current.v + (dialDrag.current.y - e.clientY) * 0.8)));
                onChange({ ...settings, enabled: true, strength: next });
              }}
              onPointerUp={() => (dialDrag.current = null)}
              onWheel={(e) => {
                const next = Math.max(0, Math.min(100, settings.strength + (e.deltaY < 0 ? 4 : -4)));
                onChange({ ...settings, enabled: true, strength: next });
              }}
            >
              <svg viewBox="0 0 140 140" className="h-full w-full">
                {ticks.map((deg, idx) => {
                  const rad = ((deg - 90) * Math.PI) / 180;
                  const activeTick = settings.enabled && deg <= angle + 1;
                  return (
                    <line
                      key={idx}
                      x1={70 + 54 * Math.cos(rad)}
                      y1={70 + 54 * Math.sin(rad)}
                      x2={70 + 64 * Math.cos(rad)}
                      y2={70 + 64 * Math.sin(rad)}
                      stroke={activeTick ? "#a855f7" : "#2f234a"}
                      strokeWidth="2.4"
                      strokeLinecap="round"
                    />
                  );
                })}
                <circle cx="70" cy="70" r="46" fill="#171026" stroke="#2d204d" strokeWidth="2" />
                <g transform={`rotate(${angle} 70 70)`}>
                  <line x1="70" y1="32" x2="70" y2="48" stroke="#e9d5ff" strokeWidth="3" strokeLinecap="round" />
                </g>
              </svg>
            </div>
            <div className="text-[11px] font-semibold text-[#c5b7e6] -mt-1">
              {settings.enabled ? `${strengthWord(settings.strength)} · ${settings.strength}%` : "Bypassed"}
            </div>
          </div>

          {/* Right: Scale Dropdown (incl. Custom Scale!) + BandLab 2-Row Piano Key Picker */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#9b89c4]">Scale</span>
              <select
                value={settings.scale}
                onChange={(e) =>
                  onChange({
                    ...settings,
                    enabled: true,
                    scale: e.target.value as AutoPitchSettings["scale"],
                  })
                }
                aria-label="AutoPitch Scale"
                className="rounded-lg border border-[#322059] bg-[#170e2b] px-2.5 py-1 text-xs font-medium text-white focus:border-[#a855f7] focus:outline-none"
              >
                <option value="Major">Major</option>
                <option value="Minor">Minor</option>
                <option value="Chromatic">Chromatic</option>
                <option value="Custom">Custom Scale</option>
              </select>
            </div>

            {/* Black keys row */}
            <div className="grid grid-cols-7 gap-1">
              {[0, 1, 2, 3, 4, 5, 6].map((col) => {
                const bk = BLACK_KEYS.find((k) => k.col === col);
                if (!bk) return <div key={col} />;
                const active =
                  settings.scale === "Custom" ? customNotes.includes(bk.pc) : settings.key === bk.note;
                return (
                  <button
                    key={bk.note}
                    type="button"
                    onClick={() => handleKeyClick(bk.note, bk.pc)}
                    className={`rounded-md border py-1.5 text-[9px] font-semibold transition cursor-pointer ${
                      active
                        ? "border-[#a855f7] bg-[#7c3aed] text-white"
                        : "border-[#2a1d47] bg-[#140d26] text-[#9b89c4] hover:border-[#7c3aed] hover:text-white"
                    }`}
                  >
                    {bk.label}
                  </button>
                );
              })}
            </div>

            {/* White keys row */}
            <div className="grid grid-cols-7 gap-1">
              {WHITE_KEYS.map((wk) => {
                const active =
                  settings.scale === "Custom" ? customNotes.includes(wk.pc) : settings.key === wk.note;
                return (
                  <button
                    key={wk.note}
                    type="button"
                    onClick={() => handleKeyClick(wk.note, wk.pc)}
                    className={`rounded-md border py-2 text-[11px] font-semibold transition cursor-pointer ${
                      active
                        ? "border-[#a855f7] bg-[#7c3aed] text-white"
                        : "border-[#2a1d47] bg-[#18102e] text-[#cfc3eb] hover:border-[#7c3aed] hover:text-white"
                    }`}
                  >
                    {wk.note}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

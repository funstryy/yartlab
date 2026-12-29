"use client";

import React, { useRef } from "react";
import { Headphones, Play, Sparkles, Mic } from "lucide-react";
import { yartAudio } from "@/lib/audio-engine";
import { type AutoPitchSettings, type FxModuleInstance } from "@/lib/plugins-and-presets";

const CATEGORIES = ["Essentials", "Hip Hop", "Hyperpop", "Sci-Fi"] as const;
type AutoPitchCategory = (typeof CATEGORIES)[number];

interface AutoPitchEffectItem {
  name: string;
  category: AutoPitchCategory;
  mode: AutoPitchSettings["mode"];
  defaultStrength: number;
}

const AUTOPITCH_EFFECTS: AutoPitchEffectItem[] = [
  // Essentials (6)
  { name: "Classic", category: "Essentials", mode: "Classic", defaultStrength: 65 },
  { name: "Duet", category: "Essentials", mode: "Duet", defaultStrength: 70 },
  { name: "Big Harmony", category: "Essentials", mode: "Big Harmony", defaultStrength: 75 },
  { name: "Modern Rap", category: "Essentials", mode: "Modern Rap", defaultStrength: 88 },
  { name: "Robot", category: "Essentials", mode: "Robot", defaultStrength: 100 },
  { name: "Simulacrum", category: "Essentials", mode: "Duet", defaultStrength: 82 },
  // Hip Hop (6)
  { name: "Trap Snap", category: "Hip Hop", mode: "Modern Rap", defaultStrength: 94 },
  { name: "Drill Lead", category: "Hip Hop", mode: "Modern Rap", defaultStrength: 85 },
  { name: "Melodic Flow", category: "Hip Hop", mode: "Classic", defaultStrength: 78 },
  { name: "Cloud Stack", category: "Hip Hop", mode: "Big Harmony", defaultStrength: 72 },
  { name: "Sub Doubler", category: "Hip Hop", mode: "Duet", defaultStrength: 68 },
  { name: "Atlanta Glass", category: "Hip Hop", mode: "Modern Rap", defaultStrength: 98 },
  // Hyperpop (6)
  { name: "Glitch Candy", category: "Hyperpop", mode: "Robot", defaultStrength: 100 },
  { name: "Chipmunk Pop", category: "Hyperpop", mode: "Duet", defaultStrength: 96 },
  { name: "Neon Choir", category: "Hyperpop", mode: "Big Harmony", defaultStrength: 90 },
  { name: "Bit Vox", category: "Hyperpop", mode: "Robot", defaultStrength: 92 },
  { name: "Starlight", category: "Hyperpop", mode: "Classic", defaultStrength: 95 },
  { name: "Pixel Hook", category: "Hyperpop", mode: "Modern Rap", defaultStrength: 100 },
  // Sci-Fi (6)
  { name: "Android", category: "Sci-Fi", mode: "Robot", defaultStrength: 100 },
  { name: "Cyber Twin", category: "Sci-Fi", mode: "Duet", defaultStrength: 88 },
  { name: "Void Choir", category: "Sci-Fi", mode: "Big Harmony", defaultStrength: 84 },
  { name: "Alien Lead", category: "Sci-Fi", mode: "Robot", defaultStrength: 95 },
  { name: "Hologram", category: "Sci-Fi", mode: "Duet", defaultStrength: 76 },
  { name: "Synth Mind", category: "Sci-Fi", mode: "Robot", defaultStrength: 100 },
];

const WHITE_KEYS = ["C", "D", "E", "F", "G", "A", "B"];
const BLACK_KEYS: Array<{ note: string; label: string; col: number }> = [
  { note: "C#", label: "C#/Db", col: 0 },
  { note: "D#", label: "D#/Eb", col: 1 },
  { note: "F#", label: "F#/Gb", col: 3 },
  { note: "G#", label: "G#/Ab", col: 4 },
  { note: "A#", label: "A#/Bb", col: 5 },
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
  const [category, setCategory] = React.useState<AutoPitchCategory>(settings.category ?? "Essentials");
  const [monitoring, setMonitoring] = React.useState(false);
  const dialDrag = useRef<{ y: number; v: number } | null>(null);

  const selectedEffect = settings.effectName ?? settings.mode;
  const visibleEffects = AUTOPITCH_EFFECTS.filter((fx) => fx.category === category);
  const angle = -135 + (settings.strength / 100) * 270;
  const ticks = Array.from({ length: 33 }, (_, i) => -135 + (i / 32) * 270);

  return (
    <div className="flex h-full items-stretch justify-between gap-4 px-2 select-none">
      {/* LEFT: BANDLAB INPUT COLUMN (s04.png) */}
      <div className="hidden lg:flex w-[188px] shrink-0 flex-col justify-center gap-2.5 pr-2">
        <div className="text-xs font-semibold text-white">Input</div>
        <div className="rounded-lg border border-white/10 bg-[#140e24] px-3 py-1.5 text-xs text-white/60 flex items-center gap-2">
          <Mic className="h-3.5 w-3.5 text-[#a855f7]" />
          <span className="truncate">Default Mic</span>
        </div>
        <div className="rounded-lg border border-white/10 bg-[#140e24] px-3 py-1.5 text-xs text-white/60">
          Channel 1
        </div>
        <div className="flex items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setMonitoring((m) => !m)}
            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
              monitoring
                ? "bg-[#7c3aed] text-white"
                : "border border-white/15 bg-[#18102b] text-white/80 hover:text-white"
            }`}
          >
            <Headphones className="h-3.5 w-3.5" />
            Monitoring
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

      {/* CENTER: BANDLAB AUTOPITCH CARD (s04.png) */}
      <div className="flex-1 rounded-2xl border border-[#2a1d47] bg-[#100a1f] px-5 py-3 flex flex-col justify-between min-w-0">
        {/* Card Header: Toggle + Title + AutoDetect Key / Audition */}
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
            <span className="text-sm font-semibold text-white tracking-tight">AutoPitch</span>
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

        {/* Card 3-Column Body */}
        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-4 my-auto">
          {/* Left: Category Dropdown + 3x2 Effect Tile Grid */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#9b89c4]">Category</span>
              <select
                value={category}
                onChange={(e) => {
                  const nextCat = e.target.value as AutoPitchCategory;
                  setCategory(nextCat);
                  const firstInCat = AUTOPITCH_EFFECTS.find((fx) => fx.category === nextCat);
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
                        ? "border-[#a855f7] bg-[#2a1752] text-white"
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
                <line
                  x1={70 + 20 * Math.cos(((angle - 90) * Math.PI) / 180)}
                  y1={70 + 20 * Math.sin(((angle - 90) * Math.PI) / 180)}
                  x2={70 + 38 * Math.cos(((angle - 90) * Math.PI) / 180)}
                  y2={70 + 38 * Math.sin(((angle - 90) * Math.PI) / 180)}
                  stroke="#ffffff"
                  strokeWidth="3"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <div className="text-xs font-medium text-[#b6a6d9] -mt-1">
              {strengthWord(settings.strength)} ({settings.strength}%)
            </div>
          </div>

          {/* Right: Scale Dropdown + BandLab 2-Row Piano Key Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#9b89c4]">Scale</span>
              <select
                value={settings.scale}
                onChange={(e) => onChange({ ...settings, scale: e.target.value as AutoPitchSettings["scale"] })}
                aria-label="AutoPitch Scale"
                className="rounded-lg border border-[#322059] bg-[#170e2b] px-2.5 py-1 text-xs font-medium text-white focus:border-[#a855f7] focus:outline-none"
              >
                <option value="Major">Major</option>
                <option value="Minor">Minor</option>
                <option value="Chromatic">Chromatic</option>
              </select>
            </div>

            {/* Black keys row */}
            <div className="grid grid-cols-7 gap-1 pl-3">
              {Array.from({ length: 7 }, (_, col) => {
                const bk = BLACK_KEYS.find((k) => k.col === col);
                if (!bk) return <div key={col} />;
                const active = settings.key === bk.note;
                return (
                  <button
                    key={bk.note}
                    type="button"
                    onClick={() => onChange({ ...settings, enabled: true, key: bk.note })}
                    className={`h-8 rounded border text-[9px] font-semibold leading-tight transition cursor-pointer ${
                      active
                        ? "border-[#a855f7] bg-[#7c3aed] text-white"
                        : "border-[#2a1d47] bg-[#140d24] text-[#9b89c4] hover:border-[#7c3aed] hover:text-white"
                    }`}
                  >
                    {bk.note}
                  </button>
                );
              })}
            </div>

            {/* White keys row */}
            <div className="grid grid-cols-7 gap-1">
              {WHITE_KEYS.map((note) => {
                const active = settings.key === note;
                return (
                  <button
                    key={note}
                    type="button"
                    onClick={() => onChange({ ...settings, enabled: true, key: note })}
                    className={`h-8 rounded border text-xs font-semibold transition cursor-pointer ${
                      active
                        ? "border-[#a855f7] bg-[#7c3aed] text-white"
                        : "border-[#2a1d47] bg-[#18102b] text-[#d6c9f7] hover:border-[#7c3aed] hover:text-white"
                    }`}
                  >
                    {note}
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

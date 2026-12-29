"use client";

import React from "react";
import { Play, Sparkles, ShieldCheck } from "lucide-react";
import { yartAudio } from "@/lib/audio-engine";
import { type AutoPitchSettings, type FxModuleInstance } from "@/lib/plugins-and-presets";

const KEYS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const CATEGORIES = ["Essentials", "Hip Hop", "Hyperpop", "Sci-Fi"] as const;
type AutoPitchCategory = (typeof CATEGORIES)[number];

interface AutoPitchEffectItem {
  name: string;
  desc: string;
  category: AutoPitchCategory;
  mode: AutoPitchSettings["mode"];
  defaultStrength: number;
}

const AUTOPITCH_EFFECTS: AutoPitchEffectItem[] = [
  // Essentials (6 free classics)
  { name: "Classic", desc: "Natural studio pitch lock", category: "Essentials", mode: "Classic", defaultStrength: 65 },
  { name: "Modern Rap", desc: "Tight trap vocal snap", category: "Essentials", mode: "Modern Rap", defaultStrength: 88 },
  { name: "Big Harmony", desc: "Lush 3-voice chord stack", category: "Essentials", mode: "Big Harmony", defaultStrength: 75 },
  { name: "Duet", desc: "Octave-up vocal double", category: "Essentials", mode: "Duet", defaultStrength: 70 },
  { name: "Robot", desc: "Hard quantized vocoder edge", category: "Essentials", mode: "Robot", defaultStrength: 100 },
  { name: "Simulacrum", desc: "Wide stereo formant shift", category: "Essentials", mode: "Duet", defaultStrength: 82 },
  // Hip Hop (6)
  { name: "Trap Snap", desc: "Fast retune for 808 hooks", category: "Hip Hop", mode: "Modern Rap", defaultStrength: 94 },
  { name: "Drill Lead", desc: "Dark crisp vocal edge", category: "Hip Hop", mode: "Modern Rap", defaultStrength: 85 },
  { name: "Melodic Flow", desc: "Smooth sing-rap glide", category: "Hip Hop", mode: "Classic", defaultStrength: 78 },
  { name: "Cloud Stack", desc: "Airy layered ad-libs", category: "Hip Hop", mode: "Big Harmony", defaultStrength: 72 },
  { name: "Sub Doubler", desc: "Low-octave hook thicken", category: "Hip Hop", mode: "Duet", defaultStrength: 68 },
  { name: "Atlanta Glass", desc: "Bright hard-tuned lead", category: "Hip Hop", mode: "Modern Rap", defaultStrength: 98 },
  // Hyperpop (6)
  { name: "Glitch Candy", desc: "Instant stepped pitch jump", category: "Hyperpop", mode: "Robot", defaultStrength: 100 },
  { name: "Chipmunk Pop", desc: "High-energy bright formant", category: "Hyperpop", mode: "Duet", defaultStrength: 96 },
  { name: "Neon Choir", desc: "Wide detuned pop stack", category: "Hyperpop", mode: "Big Harmony", defaultStrength: 90 },
  { name: "Bit Vox", desc: "Crisp digital vocal snap", category: "Hyperpop", mode: "Robot", defaultStrength: 92 },
  { name: "Starlight", desc: "Glossy hyper-tuned top", category: "Hyperpop", mode: "Classic", defaultStrength: 95 },
  { name: "Pixel Hook", desc: "Ultra-tight synth vocal", category: "Hyperpop", mode: "Modern Rap", defaultStrength: 100 },
  // Sci-Fi (6)
  { name: "Android", desc: "Metallic stepped vocoder", category: "Sci-Fi", mode: "Robot", defaultStrength: 100 },
  { name: "Cyber Twin", desc: "Phase-locked stereo clone", category: "Sci-Fi", mode: "Duet", defaultStrength: 88 },
  { name: "Void Choir", desc: "Deep spectral harmony", category: "Sci-Fi", mode: "Big Harmony", defaultStrength: 84 },
  { name: "Alien Lead", desc: "Unusual quantized glide", category: "Sci-Fi", mode: "Robot", defaultStrength: 95 },
  { name: "Hologram", desc: "Ghostly shifted double", category: "Sci-Fi", mode: "Duet", defaultStrength: 76 },
  { name: "Synth Mind", desc: "Pure robotic pitch grid", category: "Sci-Fi", mode: "Robot", defaultStrength: 100 },
];

interface AutoPitchPanelProps {
  settings: AutoPitchSettings;
  voiceCleaner: boolean;
  fxChain?: FxModuleInstance[];
  onChange: (next: AutoPitchSettings) => void;
  onToggleVoiceCleaner: (val: boolean) => void;
}

export function AutoPitchPanel({
  settings,
  voiceCleaner,
  fxChain,
  onChange,
  onToggleVoiceCleaner,
}: AutoPitchPanelProps) {
  const [category, setCategory] = React.useState<AutoPitchCategory>("Essentials");
  const [selectedEffect, setSelectedEffect] = React.useState<string>(settings.mode);
  const angle = -135 + (settings.strength / 100) * 270;
  const visibleEffects = AUTOPITCH_EFFECTS.filter((fx) => fx.category === category);

  return (
    <div className="flex h-full flex-col lg:flex-row items-center justify-between gap-5 px-2">
      {/* LEFT: BANDLAB-STYLE AUTOPITCH STRENGTH DIAL */}
      <div className="flex items-center gap-5">
        <div className="relative flex flex-col items-center">
          <div className="relative h-32 w-32 rounded-full border-4 border-[#322059] bg-gradient-to-b from-[#1a0d38] to-[#0c0717] flex items-center justify-center shadow-inner">
            <svg viewBox="0 0 120 120" className="absolute inset-0 h-full w-full -rotate-90">
              <circle cx="60" cy="60" r="52" fill="none" stroke="#28184d" strokeWidth="7" />
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke={settings.enabled ? "#a855f7" : "#4b3b6b"}
                strokeWidth="7"
                strokeLinecap="round"
                strokeDasharray={`${(settings.strength / 100) * 245} 327`}
              />
            </svg>
            <div
              className="absolute h-10 w-1 bg-white rounded-full origin-bottom"
              style={{ transform: `translateY(-18px) rotate(${angle}deg)` }}
            />
            <div className="text-center z-10">
              <div className="font-mono text-2xl font-bold text-white">{settings.strength}%</div>
              <div className="text-[10px] uppercase tracking-wider text-[#b6a6d9]">AutoPitch</div>
            </div>
          </div>

          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={settings.strength}
            onChange={(e) => onChange({ ...settings, enabled: true, strength: Number(e.target.value) })}
            className="mt-2 w-32 h-1 accent-[#a855f7]"
            aria-label="AutoPitch strength"
          />
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onChange({ ...settings, enabled: !settings.enabled })}
              className={`rounded-full px-3.5 py-1 text-xs font-semibold cursor-pointer ${
                settings.enabled
                  ? "bg-gradient-to-r from-[#7c3aed] to-[#a855f7] text-white shadow-[0_0_16px_rgba(168,85,247,0.35)]"
                  : "border border-[#36245e] bg-[#170c2e] text-[#a493c9]"
              }`}
            >
              {settings.enabled ? "AutoPitch ON" : "AutoPitch OFF"}
            </button>
            <button
              type="button"
              onClick={() => yartAudio.triggerAutoPitchDemo(settings, fxChain)}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#111214] hover:bg-[#e4e7ec] cursor-pointer"
            >
              <Play className="h-3 w-3 fill-current" /> Audition
            </button>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={settings.key}
              onChange={(e) => onChange({ ...settings, key: e.target.value })}
              aria-label="AutoPitch Key"
              className="rounded-md border border-[#322059] bg-[#140b28] px-2.5 py-1.5 text-xs font-semibold text-white"
            >
              {KEYS.map((k) => (
                <option key={k} value={k}>
                  Key: {k}
                </option>
              ))}
            </select>
            <select
              value={settings.scale}
              onChange={(e) => onChange({ ...settings, scale: e.target.value as AutoPitchSettings["scale"] })}
              aria-label="AutoPitch Scale"
              className="rounded-md border border-[#322059] bg-[#140b28] px-2.5 py-1.5 text-xs font-semibold text-white"
            >
              <option value="Minor">Minor</option>
              <option value="Major">Major</option>
              <option value="Chromatic">Chromatic</option>
            </select>
          </div>

          <label className="inline-flex items-center gap-2 rounded-lg border border-[#322059] bg-[#140b28] px-3 py-1.5 text-xs text-[#ddd2f4] cursor-pointer">
            <input
              type="checkbox"
              checked={voiceCleaner}
              onChange={(e) => onToggleVoiceCleaner(e.target.checked)}
              className="accent-[#a855f7]"
            />
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Voice Cleaner (De-Noise &amp; Room Cut)
          </label>
        </div>
      </div>

      {/* RIGHT: 24 BANDLAB-STYLE AUTOPITCH EFFECTS ACROSS 4 CATEGORIES */}
      <div className="flex-1 max-w-2xl space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#b6a6d9]">
            <Sparkles className="h-3.5 w-3.5 text-[#a855f7]" /> 24 Pitch Effects
          </div>
          <div className="flex items-center gap-1 rounded-full border border-[#322059] bg-[#0e081c] p-0.5">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition cursor-pointer ${
                  category === cat
                    ? "bg-gradient-to-r from-[#7c3aed] to-[#a855f7] text-white"
                    : "text-[#9b89c4] hover:text-white"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {visibleEffects.map((m) => {
            const active = selectedEffect === m.name;
            return (
              <button
                key={m.name}
                type="button"
                onClick={() => {
                  setSelectedEffect(m.name);
                  onChange({ ...settings, enabled: true, mode: m.mode, strength: m.defaultStrength });
                }}
                className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                  active
                    ? "border-[#a855f7] bg-gradient-to-br from-[#7c3aed]/30 to-[#a855f7]/15 text-white shadow-[0_0_14px_rgba(168,85,247,0.2)]"
                    : "border-[#2a1c47] bg-gradient-to-b from-[#160d2b] to-[#0d0818] text-[#d5c9ee] hover:border-[#a855f7]/60"
                }`}
              >
                <div className="text-xs font-semibold text-white">{m.name}</div>
                <div className="mt-0.5 text-[10px] leading-snug text-[#9b89c4]">{m.desc}</div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

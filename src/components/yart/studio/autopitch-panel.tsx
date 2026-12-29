"use client";

import React from "react";
import { Play, Sparkles, ShieldCheck } from "lucide-react";
import { yartAudio } from "@/lib/audio-engine";
import { type AutoPitchSettings, type FxModuleInstance } from "@/lib/plugins-and-presets";

const KEYS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const MODES: Array<{ id: AutoPitchSettings["mode"]; desc: string }> = [
  { id: "Classic", desc: "Natural studio pitch lock" },
  { id: "Modern Rap", desc: "Tight trap vocal snap" },
  { id: "Duet", desc: "Octave-up vocal double" },
  { id: "Big Harmony", desc: "Lush 3-voice chord stack" },
  { id: "Robot", desc: "Hard quantized vocoder edge" },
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
  const angle = -135 + (settings.strength / 100) * 270;

  return (
    <div className="flex h-full flex-col lg:flex-row items-center justify-between gap-5 px-2">
      {/* LEFT: BANDLAB-STYLE AUTOPITCH STRENGTH DIAL */}
      <div className="flex items-center gap-5">
        <div className="relative flex flex-col items-center">
          <div className="relative h-32 w-32 rounded-full border-4 border-[#322059] bg-[#140a2b] flex items-center justify-center shadow-inner">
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
                  ? "bg-gradient-to-r from-[#7c3aed] to-[#a855f7] text-white"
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
              className="rounded-md border border-[#2c303d] bg-[#161820] px-2.5 py-1.5 text-xs font-semibold text-white"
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
              className="rounded-md border border-[#2c303d] bg-[#161820] px-2.5 py-1.5 text-xs font-semibold text-white"
            >
              <option value="Minor">Minor</option>
              <option value="Major">Major</option>
              <option value="Chromatic">Chromatic</option>
            </select>
          </div>

          <label className="inline-flex items-center gap-2 rounded-lg border border-[#272b37] bg-[#161820] px-3 py-1.5 text-xs text-[#d1d5db] cursor-pointer">
            <input
              type="checkbox"
              checked={voiceCleaner}
              onChange={(e) => onToggleVoiceCleaner(e.target.checked)}
              className="accent-[#3b5bff]"
            />
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Voice Cleaner (De-Noise &amp; Room Cut)
          </label>
        </div>
      </div>

      {/* RIGHT: 5 SIGNATURE BANDLAB AUTOPITCH MODES */}
      <div className="flex-1 max-w-2xl space-y-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#8e95a3]">
          <Sparkles className="h-3.5 w-3.5 text-[#3b5bff]" /> Pitch Correction Modes (All Free)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {MODES.map((m) => {
            const active = settings.mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onChange({ ...settings, enabled: true, mode: m.id })}
                className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                  active
                    ? "border-[#3b5bff] bg-[#3b5bff]/20 text-white"
                    : "border-[#252935] bg-[#14161e] text-[#c7cdd8] hover:border-[#3b5bff]/50"
                }`}
              >
                <div className="text-xs font-semibold text-white">{m.id}</div>
                <div className="mt-1 text-[10px] leading-snug text-[#8e95a3]">{m.desc}</div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

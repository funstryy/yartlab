"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Cpu, Sparkles, Search, ArrowRight, Play, CheckCircle2 } from "lucide-react";
import {
  BUILTIN_FX_PLUGINS,
  BUILTIN_FX_PRESETS,
  loadUserPlugins,
  loadUserPresets,
  type FxCategory,
  type FxPluginDef,
  type FxPreset,
} from "@/lib/plugins-and-presets";
import { PluginImporterPanel } from "@/components/yart/studio/plugin-importer-modal";
import { yartAudio } from "@/lib/audio-engine";

const CATEGORIES: Array<"All" | FxCategory> = [
  "All",
  "Dynamics",
  "EQ",
  "Reverb",
  "Delay",
  "Distortion & Amp",
  "Modulation",
  "Tone & Utility",
];

export default function PluginsHubPage() {
  const router = useRouter();
  const [userPlugins, setUserPlugins] = useState<FxPluginDef[]>([]);
  const [userPresets, setUserPresets] = useState<FxPreset[]>([]);
  const [cat, setCat] = useState<"All" | FxCategory>("All");
  const [query, setQuery] = useState("");
  const [banner, setBanner] = useState<string | null>(null);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setUserPlugins(loadUserPlugins());
      setUserPresets(loadUserPresets());
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const filteredBuiltins = useMemo(() => {
    const q = query.trim().toLowerCase();
    return BUILTIN_FX_PLUGINS.filter((p) => {
      if (cat !== "All" && p.category !== cat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.bandlabAliases.some((a) => a.includes(q))
      );
    });
  }, [cat, query]);

  return (
    <div className="bg-[#f4f6f8] min-h-screen text-[#222529] pb-24">
      {/* HEADER */}
      <section className="border-b border-[#e5e9ee] bg-[#0d0f14] text-white py-12">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2.5 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#3b5bff]/20 border border-[#3b5bff]/40 px-3 py-1 text-xs font-semibold text-[#9bb0ff]">
              <Cpu className="h-3.5 w-3.5" /> 100% Free Plugins, VSTs &amp; BandLab Preset Transfer
            </span>
            <h1 className="text-[32px] leading-[40px] sm:text-[42px] sm:leading-[50px] font-medium tracking-[-0.025em]">
              Every Studio Plugin — Plus Your Own VSTs &amp; BandLab Presets
            </h1>
            <p className="text-sm text-white/75">
              All {BUILTIN_FX_PLUGINS.length} built-in FX pedals, AutoPitch, 16-Pad Sampler, Chromatic Tuner, and 17 Virtual Instruments come unlocked for free. Bring your BandLab preset chains or upload VST3 / AU / DLL / FXP / JS plugins right below.
            </p>
          </div>
          <Link
            href="/studio"
            className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#3b5bff] px-6 text-sm font-semibold text-white hover:bg-[#2947e6]"
          >
            Open Studio DAW <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <div className="mx-auto max-w-[1280px] px-5 py-8 sm:px-8 space-y-10">
        {banner && (
          <div className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{banner}</span>
          </div>
        )}

        {/* INTERACTIVE BANDLAB PRESET TRANSFER & VST UPLOADER */}
        <PluginImporterPanel
          initialTab="bandlab"
          userPlugins={userPlugins}
          userPresets={userPresets}
          onPluginImported={(plugin) => {
            setUserPlugins((prev) => [plugin, ...prev.filter((p) => p.id !== plugin.id)]);
            setBanner(`Installed "${plugin.name}"! Open Studio → FX Pedalboard → Add Effect to insert it on any track.`);
          }}
          onPluginDeleted={(id) => setUserPlugins((prev) => prev.filter((p) => p.id !== id))}
          onPresetImported={(preset, applyImmediately) => {
            setUserPresets((prev) => [preset, ...prev.filter((p) => p.id !== preset.id)]);
            if (applyImmediately) {
              router.push(`/studio?preset=${encodeURIComponent(preset.id)}`);
            } else {
              setBanner(`Saved "${preset.name}" to your Presets!`);
            }
          }}
          onPresetDeleted={(id) => setUserPresets((prev) => prev.filter((p) => p.id !== id))}
        />

        {/* BUILT-IN CATEGORIZED FX PRESETS */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-semibold text-[#222529] flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[#3b5bff]" />
                Studio FX Presets ({BUILTIN_FX_PRESETS.length} Built-In + {userPresets.length} Yours)
              </h2>
              <p className="text-xs text-[#5d646e] mt-0.5">
                Click any preset to launch YartStudio with that exact stompbox chain loaded and ready to record.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[...userPresets, ...BUILTIN_FX_PRESETS].map((preset) => (
              <div
                key={preset.id}
                className="rounded-2xl border border-[#e2e7ec] bg-white p-4 flex flex-col justify-between gap-3 hover:border-[#3b5bff]/50 transition"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#222529]">{preset.name}</span>
                    <span className="rounded-full bg-[#f0f3f5] px-2.5 py-0.5 text-[10px] font-semibold text-[#3b5bff]">
                      {preset.category}
                    </span>
                  </div>
                  <p className="text-xs text-[#5d646e] leading-relaxed">{preset.description}</p>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-[#eef1f5]">
                  <span className="text-[11px] font-mono text-[#5d646e]">{preset.modules.length} FX pedals</span>
                  <Link
                    href={`/studio?preset=${encodeURIComponent(preset.id)}`}
                    className="inline-flex items-center gap-1 rounded-full bg-[#222529] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#3b5bff]"
                  >
                    Load in Studio <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* COMPLETE 42-PLUGIN CATALOG */}
        <section className="space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold text-[#222529]">
                Complete Built-In FX Plugin Suite ({BUILTIN_FX_PLUGINS.length} Effects)
              </h2>
              <p className="text-xs text-[#5d646e]">
                Every Dynamics, EQ, Reverb, Delay, Distortion/Amp, Modulation, and Tone plugin included free forever.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="h-4 w-4 text-[#8d96a5] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search 1176, EQ3-M, Reverb, OTT..."
                className="w-full h-9 rounded-full border border-[#e2e7ec] bg-white pl-9 pr-4 text-xs focus:border-[#3b5bff] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCat(c)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  cat === c ? "bg-[#222529] text-white" : "bg-white border border-[#e2e7ec] text-[#5d646e] hover:text-[#222529]"
                }`}
              >
                {c}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {filteredBuiltins.map((plugin) => (
              <div
                key={plugin.id}
                className="rounded-2xl border border-[#e2e7ec] bg-white p-4 flex flex-col justify-between gap-3"
                style={{ borderTopWidth: 3, borderTopColor: plugin.accent }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-[#222529]">{plugin.name}</span>
                    <span className="rounded bg-[#f0f3f5] px-1.5 py-0.5 text-[10px] font-medium text-[#5d646e]">
                      {plugin.category}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs text-[#5d646e] leading-snug">{plugin.description}</p>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[10px] font-mono text-[#8d96a5]">{plugin.params.length} controls</span>
                  <button
                    type="button"
                    onClick={() =>
                      yartAudio.triggerInstrumentNote(60, "rhodes", 0.78, 0, [
                        {
                          instanceId: "demo",
                          pluginId: plugin.id,
                          enabled: true,
                          params: Object.fromEntries(plugin.params.map((p) => [p.key, p.defaultValue])),
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-full bg-[#f0f3f5] px-3 py-1 text-[11px] font-semibold text-[#222529] hover:bg-[#3b5bff] hover:text-white cursor-pointer"
                  >
                    <Play className="h-3 w-3 fill-current" /> Audition
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}

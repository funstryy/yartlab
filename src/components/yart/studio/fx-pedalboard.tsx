"use client";

import { Knob } from "./knob";
import React, { useMemo, useRef, useState } from "react";
import {
  Plus,
  Power,
  Trash2,
  ChevronLeft,
  ChevronRight,
  Download,
  Save,
  Upload,
  Sparkles,
  Search,
  X,
  Sliders,
} from "lucide-react";
import {
  BUILTIN_FX_PLUGINS,
  BUILTIN_FX_PRESETS,
  createModuleInstance,
  saveUserPreset,
  type FxCategory,
  type FxModuleInstance,
  type FxPluginDef,
  type FxPreset,
} from "@/lib/plugins-and-presets";

const FX_CATEGORIES: Array<"All" | FxCategory> = [
  "All",
  "Custom / VST",
  "Dynamics",
  "EQ",
  "Reverb",
  "Delay",
  "Distortion & Amp",
  "Modulation",
  "Tone & Utility",
];

interface FxPedalboardProps {
  trackName: string;
  fxChain: FxModuleInstance[];
  activePresetName?: string;
  userPlugins: FxPluginDef[];
  userPresets: FxPreset[];
  onChangeChain: (next: FxModuleInstance[], presetName?: string) => void;
  onSaveUserPreset: (preset: FxPreset) => void;
  onOpenImporter: (initialTab?: "bandlab" | "vst" | "builder") => void;
}

export function FxPedalboard({
  trackName,
  fxChain,
  activePresetName,
  userPlugins,
  userPresets,
  onChangeChain,
  onSaveUserPreset,
  onOpenImporter,
}: FxPedalboardProps) {
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [presetPickerOpen, setPresetPickerOpen] = useState(false);
  const [saveModalOpen, setSaveModalOpen] = useState(false);
  const [newPresetName, setNewPresetName] = useState("");
  const [pluginSearch, setPluginSearch] = useState("");
  const [pluginCategory, setPluginCategory] = useState<"All" | FxCategory>("All");
  const [presetCategory, setPresetCategory] = useState<string>("All");
  const counterRef = useRef(500);

  const nextId = () => {
    counterRef.current += 1;
    return `fxm-${counterRef.current}`;
  };

  const allPlugins = useMemo(() => [...userPlugins, ...BUILTIN_FX_PLUGINS], [userPlugins]);
  const allPresets = useMemo(() => [...userPresets, ...BUILTIN_FX_PRESETS], [userPresets]);

  const filteredPlugins = useMemo(() => {
    const q = pluginSearch.trim().toLowerCase();
    return allPlugins.filter((p) => {
      if (pluginCategory !== "All" && p.category !== pluginCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.bandlabAliases.some((a) => a.includes(q))
      );
    });
  }, [allPlugins, pluginCategory, pluginSearch]);

  const presetCategories = ["All", "Imported", "Vocal", "Rap / Trap", "Pop", "Lo-Fi", "Guitar", "Bass", "Drums", "Mastering"];
  const filteredPresets = useMemo(
    () => (presetCategory === "All" ? allPresets : allPresets.filter((p) => p.category === presetCategory)),
    [allPresets, presetCategory],
  );

  const handleApplyPreset = (preset: FxPreset) => {
    const instances = preset.modules
      .map((m) => {
        const def = allPlugins.find((p) => p.id === m.pluginId);
        if (!def) return null;
        return {
          ...createModuleInstance(def, nextId(), m.params),
          enabled: m.enabled,
        };
      })
      .filter((x): x is FxModuleInstance => x !== null);
    onChangeChain(instances, preset.name);
    setPresetPickerOpen(false);
  };

  const handleAddPlugin = (def: FxPluginDef) => {
    const inst = createModuleInstance(def, nextId());
    onChangeChain([...fxChain, inst], "Custom Chain");
    setAddModalOpen(false);
  };

  const handleMove = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= fxChain.length) return;
    const copy = [...fxChain];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    onChangeChain(copy, activePresetName);
  };

  const handleExportPresetJson = () => {
    const payload = {
      format: "yartstudio-preset-v1",
      name: activePresetName || `${trackName} FX Chain`,
      effects: fxChain.map((m) => ({
        pluginId: m.pluginId,
        enabled: m.enabled,
        params: m.params,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(activePresetName || trackName).toLowerCase().replace(/[^a-z0-9]+/g, "-")}.yartpreset.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSavePreset = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newPresetName.trim();
    if (!title) return;
    const preset: FxPreset = {
      id: `user-preset-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${counterRef.current++}`,
      name: title,
      category: "Imported",
      author: "You",
      description: `Custom FX chain with ${fxChain.length} modules.`,
      source: "user-created",
      modules: fxChain.map((m) => ({ pluginId: m.pluginId, enabled: m.enabled, params: { ...m.params } })),
    };
    saveUserPreset(preset);
    onSaveUserPreset(preset);
    onChangeChain(fxChain, title);
    setNewPresetName("");
    setSaveModalOpen(false);
  };

  return (
    <div className="flex h-full flex-col gap-2.5">
      {/* BANDLAB FX TOP BAR */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <button
              type="button"
              onClick={() => setPresetPickerOpen((o) => !o)}
              className="inline-flex h-7 items-center gap-2 rounded-md border border-[#3a2663] bg-[#160c2e] px-3 text-xs font-medium text-white hover:border-[#a855f7] cursor-pointer"
            >
              <Sparkles className="h-3.5 w-3.5 text-[#c084fc]" />
              <span>Preset: {activePresetName || "None (Clean)"}</span>
            </button>

            {presetPickerOpen && (
              <div
                className="fixed inset-0 z-[130] flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
                onClick={() => setPresetPickerOpen(false)}
              >
                <div
                  className="w-full max-w-2xl max-h-[80vh] rounded-2xl border border-[#322059] bg-[#120b22] text-white shadow-2xl flex flex-col overflow-hidden"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between border-b border-[#2a1c47] px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-[#a855f7]" />
                      <span className="text-sm font-bold text-white">Presets ({allPresets.length})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPresetPickerOpen(false)}
                      aria-label="Close presets"
                      className="rounded-lg p-1 text-[#9b89c4] hover:bg-[#241645] hover:text-white cursor-pointer"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex flex-1 min-h-0 overflow-hidden">
                    {/* Left Category Sidebar (BandLab s05.png) */}
                    <div className="w-40 shrink-0 border-r border-[#2a1c47] bg-[#0e081c] p-2 overflow-y-auto space-y-0.5">
                      {presetCategories.map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setPresetCategory(cat)}
                          className={`w-full rounded-lg px-3 py-2 text-left text-xs font-medium transition cursor-pointer ${
                            presetCategory === cat
                              ? "bg-[#26164a] text-white font-semibold"
                              : "text-[#a493c9] hover:bg-[#190f30] hover:text-white"
                          }`}
                        >
                          {cat}
                        </button>
                      ))}
                    </div>

                    {/* Right Preset List */}
                    <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
                      {filteredPresets.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => handleApplyPreset(preset)}
                          className="w-full flex items-center justify-between rounded-xl border border-[#2a1c47] bg-[#180f2e] px-3.5 py-2.5 text-left hover:border-[#a855f7] hover:bg-[#221440] transition cursor-pointer"
                        >
                          <div className="min-w-0 pr-3">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-semibold text-white truncate">{preset.name}</span>
                              {preset.source === "bandlab-import" && (
                                <span className="rounded bg-[#a855f7]/25 px-1.5 py-0.5 text-[9px] font-semibold text-[#e9d5ff]">
                                  Transferred
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#9b89c4] truncate mt-0.5">
                              {preset.category} · {preset.modules.length} effects · {preset.description}
                            </div>
                          </div>
                          <span className="rounded-full bg-[#7c3aed] px-3 py-1 text-[10px] font-semibold text-white shrink-0">
                            Apply
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setAddModalOpen(true)}
            className="inline-flex h-7 items-center gap-1.5 rounded-md bg-gradient-to-r from-[#7c3aed] to-[#a855f7] px-3 text-xs font-semibold text-white hover:brightness-110 cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" /> Add Effect ({allPlugins.length})
          </button>

          <button
            type="button"
            onClick={() => onOpenImporter("bandlab")}
            className="inline-flex h-7 items-center gap-1.5 rounded-md border border-purple-500/45 bg-purple-500/15 px-3 text-xs font-semibold text-[#e9d5ff] hover:bg-purple-500/25 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" /> Transfer BandLab Preset / VST
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSaveModalOpen(true)}
            className="inline-flex h-7 items-center gap-1 rounded border border-[#35235c] bg-[#160c2e] px-2.5 text-[11px] text-[#d8c7ff] hover:text-white cursor-pointer"
          >
            <Save className="h-3 w-3" /> Save Preset
          </button>
          <button
            type="button"
            onClick={handleExportPresetJson}
            className="inline-flex h-7 items-center gap-1 rounded border border-[#35235c] bg-[#160c2e] px-2.5 text-[11px] text-[#d8c7ff] hover:text-white cursor-pointer"
          >
            <Download className="h-3 w-3" /> Export JSON
          </button>
          {fxChain.length > 0 && (
            <button
              type="button"
              onClick={() => onChangeChain([], "Clean (Bypassed)")}
              className="inline-flex h-7 items-center gap-1 rounded border border-[#35235c] bg-[#160c2e] px-2.5 text-[11px] text-[#a493c9] hover:text-rose-400 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* HORIZONTAL STOMPBOX PEDALBOARD (EXACT BANDLAB WORKFLOW — PURPLE-BLACK OMBRE) */}
      <div className="flex-1 min-h-0 flex items-stretch gap-2.5 overflow-x-auto pb-1">
        {fxChain.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-[#342259] bg-[#100821] text-center p-4 space-y-2">
            <Sliders className="h-5 w-5 text-[#9b89c4]" />
            <div className="text-xs font-medium text-white">No FX pedals on {trackName}</div>
            <p className="text-[11px] text-[#9b89c4]">
              Click &ldquo;Add Effect&rdquo; for 44+ studio plugins, pick a Preset, or transfer a BandLab Preset / VST.
            </p>
          </div>
        ) : (
          fxChain.map((mod, idx) => {
            const def = allPlugins.find((p) => p.id === mod.pluginId);
            if (!def) return null;
            const updateParam = (key: string, num: number) =>
              onChangeChain(
                fxChain.map((item) =>
                  item.instanceId === mod.instanceId ? { ...item, params: { ...item.params, [key]: num } } : item,
                ),
                activePresetName,
              );

            const isGraphicEq = def.id === "graphic-eq";
            const isReverb = def.dspKind === "reverb";
            const isGate = def.id === "noise-gate";
            const isDeEsser = def.id === "de-esser";

            return (
              <div
                key={mod.instanceId}
                className={`${isGraphicEq ? "w-[292px]" : "w-[236px]"} shrink-0 rounded-2xl border flex flex-col justify-between p-3 transition ${
                  isGraphicEq
                    ? mod.enabled
                      ? "border-[#a69e94] bg-gradient-to-b from-[#c7c0b6] to-[#b5ada2] text-[#18181b]"
                      : "border-[#7d766e] bg-[#9c958c] text-[#18181b] opacity-60"
                    : mod.enabled
                      ? "border-white/[0.1] bg-[linear-gradient(180deg,#161124_0%,#0c0a13_100%)] text-white"
                      : "border-white/[0.06] bg-[#0a0812] text-white opacity-55"
                }`}
              >
                {/* Pedal Header: Toggle + Name + Reorder/Remove */}
                <div
                  className={`flex items-center justify-between gap-1.5 pb-2 border-b ${
                    isGraphicEq ? "border-black/10" : "border-white/[0.08]"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() =>
                        onChangeChain(
                          fxChain.map((item) =>
                            item.instanceId === mod.instanceId ? { ...item, enabled: !item.enabled } : item,
                          ),
                          activePresetName,
                        )
                      }
                      aria-label={mod.enabled ? `Bypass ${def.name}` : `Enable ${def.name}`}
                      className={`relative h-4 w-7 rounded-full transition shrink-0 cursor-pointer ${
                        mod.enabled ? (isGraphicEq ? "bg-[#18181b]" : "bg-white") : "bg-black/35"
                      }`}
                    >
                      <span
                        className={`absolute top-0.5 h-3 w-3 rounded-full transition-all ${
                          mod.enabled
                            ? isGraphicEq
                              ? "right-0.5 bg-white"
                              : "right-0.5 bg-[#120b22]"
                            : "left-0.5 bg-white/50"
                        }`}
                      />
                    </button>
                    <div className="truncate text-xs font-semibold">{def.name}</div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMove(idx, -1)}
                      disabled={idx === 0}
                      className={`p-0.5 disabled:opacity-25 cursor-pointer ${
                        isGraphicEq ? "text-black/60 hover:text-black" : "text-white/50 hover:text-white"
                      }`}
                      title="Move left"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(idx, 1)}
                      disabled={idx === fxChain.length - 1}
                      className={`p-0.5 disabled:opacity-25 cursor-pointer ${
                        isGraphicEq ? "text-black/60 hover:text-black" : "text-white/50 hover:text-white"
                      }`}
                      title="Move right"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeChain(
                          fxChain.filter((item) => item.instanceId !== mod.instanceId),
                          activePresetName,
                        )
                      }
                      className={`p-0.5 cursor-pointer ${
                        isGraphicEq ? "text-black/60 hover:text-rose-700" : "text-white/50 hover:text-rose-400"
                      }`}
                      title="Remove effect"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* BANDLAB 7-BAND TAN GRAPHIC EQ (fx1.png) */}
                {isGraphicEq ? (
                  <div className="flex-1 flex flex-col justify-between pt-2 gap-1.5">
                    <div className="flex items-end justify-between gap-1 px-1 flex-1">
                      {def.params
                        .filter((p) => p.key !== "level")
                        .map((band) => {
                          const val = mod.params[band.key] ?? band.defaultValue;
                          const pct = ((val - band.min) / (band.max - band.min)) * 100;
                          return (
                            <div key={band.key} className="flex flex-col items-center gap-1 flex-1">
                              <div className="relative h-24 w-4 flex items-center justify-center">
                                <div className="h-full w-1.5 rounded-full bg-black/20" />
                                <input
                                  type="range"
                                  min={band.min}
                                  max={band.max}
                                  step={band.step}
                                  value={val}
                                  aria-label={band.label}
                                  onChange={(e) => updateParam(band.key, Number(e.target.value))}
                                  className="absolute inset-0 h-full w-full opacity-0 cursor-ns-resize"
                                  style={{ writingMode: "vertical-lr", direction: "rtl" }}
                                />
                                <div
                                  className="pointer-events-none absolute left-1/2 -translate-x-1/2 h-3.5 w-4 rounded bg-white shadow border border-black/20"
                                  style={{ bottom: `calc(${pct}% - 7px)` }}
                                />
                              </div>
                              <span className="text-[9px] font-semibold text-black/70">{band.label}</span>
                            </div>
                          );
                        })}
                    </div>
                    <div className="flex items-center justify-center gap-2 pt-1 border-t border-black/10">
                      <span className="text-[10px] font-semibold text-black/70">Level</span>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={0.5}
                        value={mod.params.level ?? 0}
                        onChange={(e) => updateParam("level", Number(e.target.value))}
                        className="w-24 accent-[#18181b]"
                      />
                      <span className="font-mono text-[10px] font-semibold text-black/80">
                        {(mod.params.level ?? 0) > 0 ? `+${mod.params.level}` : mod.params.level ?? 0}dB
                      </span>
                    </div>
                  </div>
                ) : isReverb ? (
                  /* BANDLAB GLOWING RADIAL REVERB CARD (fx3.png) */
                  <div className="flex-1 flex flex-col justify-between pt-2">
                    {(() => {
                      const mix = mod.params.mix ?? 24;
                      const size = mod.params.size ?? 1.6;
                      const tone = mod.params.tone ?? 5800;
                      const sizeParam = def.params.find((p) => p.key === "size");
                      const toneParam = def.params.find((p) => p.key === "tone");
                      return (
                        <>
                          <div className="relative flex-1 flex flex-col items-center justify-center py-2">
                            <div
                              className="rounded-full transition-all duration-150"
                              style={{
                                width: `${46 + mix * 0.65}px`,
                                height: `${46 + mix * 0.65}px`,
                                background:
                                  "radial-gradient(circle, rgba(168,85,247,0.45) 0%, rgba(168,85,247,0.12) 55%, transparent 75%)",
                                border: "1px solid rgba(192,132,252,0.45)",
                              }}
                            />
                            <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 flex items-center justify-between px-1">
                              <span className="font-mono text-[10px] text-white/75">{Math.round(mix)}%</span>
                              <span className="rounded-full border border-white/25 bg-[#120d21] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                                Mix ↕
                              </span>
                              <span className="w-7" />
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={100}
                              step={1}
                              value={mix}
                              aria-label="Reverb Mix"
                              onChange={(e) => updateParam("mix", Number(e.target.value))}
                              className="mt-2 w-full accent-[#a855f7]"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2 pt-1.5 border-t border-white/[0.08]">
                            <div>
                              <div className="flex justify-between text-[10px] text-white/60">
                                <span>{sizeParam?.label ?? "Size"}</span>
                                <span className="font-mono text-white">{size}s</span>
                              </div>
                              <input
                                type="range"
                                min={sizeParam?.min ?? 0.2}
                                max={sizeParam?.max ?? 6}
                                step={sizeParam?.step ?? 0.1}
                                value={size}
                                onChange={(e) => updateParam("size", Number(e.target.value))}
                                className="w-full accent-[#a855f7]"
                              />
                            </div>
                            <div>
                              <div className="flex justify-between text-[10px] text-white/60">
                                <span>{toneParam?.label ?? "Tone"}</span>
                                <span className="font-mono text-white">{Math.round(tone / 100) / 10}k</span>
                              </div>
                              <input
                                type="range"
                                min={toneParam?.min ?? 800}
                                max={toneParam?.max ?? 12000}
                                step={toneParam?.step ?? 200}
                                value={tone}
                                onChange={(e) => updateParam("tone", Number(e.target.value))}
                                className="w-full accent-[#a855f7]"
                              />
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                ) : isGate || isDeEsser ? (
                  /* BANDLAB WAVEFORM GATE / SIBILANCE DE-ESSER CARD (fx1.png, fx2.png) */
                  <div className="flex-1 flex flex-col justify-between pt-2">
                    <div className="relative flex-1 flex flex-col items-center justify-center rounded-xl bg-black/30 border border-white/[0.06] px-3 py-2 my-1">
                      <svg viewBox="0 0 180 44" className="w-full h-11 opacity-75">
                        <path
                          d={
                            isGate
                              ? "M0 22 Q 22 4, 45 22 T 90 22 T 135 22 T 180 22"
                              : "M0 22 L 30 22 L 50 10 L 62 34 L 78 6 L 94 36 L 112 18 L 180 22"
                          }
                          fill="none"
                          stroke="#a855f7"
                          strokeWidth="1.6"
                        />
                        <line x1="0" y1="22" x2="180" y2="22" stroke="rgba(255,255,255,0.35)" strokeDasharray="3 3" />
                      </svg>
                      <span className="rounded-full border border-white/25 bg-[#120d21] px-2.5 py-0.5 text-[10px] font-semibold text-white -mt-6">
                        {isGate ? `${mod.params.threshold ?? -44} dB` : `-${mod.params.reduction ?? 4.5} dB`}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      {def.params.map((param) => {
                        const val = mod.params[param.key] ?? param.defaultValue;
                        return (
                          <div key={param.key}>
                            <div className="flex justify-between text-[10px] text-white/60">
                              <span>{param.label}</span>
                              <span className="font-mono text-white">
                                {val}
                                {param.unit}
                              </span>
                            </div>
                            <input
                              type="range"
                              min={param.min}
                              max={param.max}
                              step={param.step}
                              value={val}
                              onChange={(e) => updateParam(param.key, Number(e.target.value))}
                              className="w-full accent-[#a855f7]"
                            />
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  /* BANDLAB ROTARY KNOB PEDAL CARD (FBK Comp, D-Delay, etc. — fx2.png) */
                  <div className="flex-1 flex flex-wrap content-center justify-center gap-x-2 gap-y-2 pt-2">
                    {def.params.map((param) => {
                      const val = mod.params[param.key] ?? param.defaultValue;
                      return (
                        <Knob
                          key={param.key}
                          label={param.label}
                          value={val}
                          min={param.min}
                          max={param.max}
                          step={param.step}
                          unit={param.unit}
                          onChange={(num) => updateParam(param.key, num)}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}

        <button
          type="button"
          onClick={() => setAddModalOpen(true)}
          className="w-[172px] shrink-0 rounded-lg border border-dashed border-[#2d323e] bg-[#12141a] flex flex-col items-center justify-center gap-1.5 text-[#8e95a3] hover:border-[#a855f7] hover:text-white cursor-pointer"
        >
          <Plus className="h-5 w-5" />
          <span className="text-[11px] font-medium">Add Effect</span>
        </button>
      </div>

      {/* ADD EFFECT CATALOG MODAL */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-3xl max-h-[84vh] flex flex-col rounded-2xl border border-[#2c303d] bg-[#15171e] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#242834] px-5 py-3.5">
              <div>
                <h3 className="text-sm font-semibold text-white">Add Effect Plugin</h3>
                <p className="text-[11px] text-[#8e95a3]">
                  All {BUILTIN_FX_PLUGINS.length} studio FX plugins + {userPlugins.length} uploaded VST / custom plugins (100% free)
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAddModalOpen(false);
                    onOpenImporter("vst");
                  }}
                  className="inline-flex h-7 items-center gap-1.5 rounded-full bg-[#a855f7]/20 px-3 text-xs font-semibold text-[#9bb0ff] hover:bg-[#a855f7]/30 cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" /> Upload VST / Plugin
                </button>
                <button
                  type="button"
                  onClick={() => setAddModalOpen(false)}
                  className="rounded p-1 text-[#8e95a3] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="border-b border-[#242834] px-5 py-3 space-y-2.5">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[#7c828f] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={pluginSearch}
                  onChange={(e) => setPluginSearch(e.target.value)}
                  placeholder="Search 1176, Reverb, EQ3-M, DeEsser, OTT, Valhalla, Bitcrusher..."
                  className="w-full rounded-lg border border-[#2c303d] bg-[#0e1015] pl-8 pr-3 py-1.5 text-xs text-white focus:border-[#a855f7] focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {FX_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setPluginCategory(cat)}
                    className={`rounded-full px-3 py-1 text-[11px] font-medium cursor-pointer ${
                      pluginCategory === cat
                        ? "bg-[#a855f7] text-white"
                        : "bg-[#20232d] text-[#9aa0ab] hover:text-white"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {filteredPlugins.map((plugin) => (
                <button
                  key={plugin.id}
                  type="button"
                  onClick={() => handleAddPlugin(plugin)}
                  className="flex flex-col justify-between rounded-xl border border-[#272b36] bg-[#101218] p-3 text-left hover:border-[#a855f7] transition cursor-pointer"
                  style={{ borderLeftWidth: 3, borderLeftColor: plugin.accent }}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white truncate">{plugin.name}</span>
                      <span className="rounded bg-white/8 px-1.5 py-0.5 text-[9px] text-[#b4bac4] shrink-0">
                        {plugin.isUserPlugin ? plugin.sourceFormat ?? "VST" : plugin.category}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] text-[#7c828f] leading-snug">{plugin.description}</p>
                  </div>
                  <div className="mt-2 text-[10px] font-medium text-[#7c94ff]">
                    + Insert into {trackName}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* SAVE PRESET MODAL */}
      {saveModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSavePreset}
            className="w-full max-w-sm rounded-xl border border-[#2c303d] bg-[#161820] p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Save Custom FX Preset</h3>
              <button type="button" onClick={() => setSaveModalOpen(false)} className="text-[#8e95a3] hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              value={newPresetName}
              onChange={(e) => setNewPresetName(e.target.value)}
              placeholder="e.g. My Crisp Vocal Chain"
              className="w-full rounded-lg border border-[#2c303d] bg-[#0e1015] px-3 py-2 text-xs text-white focus:border-[#a855f7] focus:outline-none"
              autoFocus
            />
            <button
              type="submit"
              className="w-full rounded-full bg-[#a855f7] py-2 text-xs font-semibold text-white hover:bg-[#7c3aed] cursor-pointer"
            >
              Save to My Presets
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

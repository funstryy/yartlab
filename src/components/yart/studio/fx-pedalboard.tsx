"use client";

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
              <div className="absolute left-0 bottom-full mb-2 z-40 w-[440px] max-w-[90vw] rounded-xl border border-[#2d313d] bg-[#16181f] p-3 shadow-2xl space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white">FX Presets ({allPresets.length})</span>
                  <button
                    type="button"
                    onClick={() => setPresetPickerOpen(false)}
                    className="text-[#8e95a3] hover:text-white cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1">
                  {presetCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setPresetCategory(cat)}
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-medium cursor-pointer ${
                        presetCategory === cat
                          ? "bg-[#3b5bff] text-white"
                          : "bg-[#22252f] text-[#9aa0ab] hover:text-white"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="max-h-56 overflow-y-auto grid grid-cols-1 gap-1.5 pr-1">
                  {filteredPresets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleApplyPreset(preset)}
                      className="flex items-center justify-between rounded-lg border border-[#262a35] bg-[#111319] px-3 py-2 text-left hover:border-[#3b5bff] cursor-pointer"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-white truncate">{preset.name}</span>
                          {preset.source === "bandlab-import" && (
                            <span className="rounded bg-[#3b5bff]/20 px-1.5 py-0.5 text-[9px] font-semibold text-[#8ca2ff]">
                              Transferred
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[#7c828f] truncate">
                          {preset.category} · {preset.modules.length} pedals · {preset.description}
                        </div>
                      </div>
                      <span className="text-[10px] font-semibold text-[#7c94ff] shrink-0">Apply</span>
                    </button>
                  ))}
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
            return (
              <div
                key={mod.instanceId}
                className={`w-[196px] shrink-0 rounded-lg border flex flex-col justify-between p-2.5 transition ${
                  mod.enabled
                    ? "border-[#382561] bg-[linear-gradient(180deg,#1a0f36_0%,#0d071c_100%)]"
                    : "border-[#251842] bg-[#0c0717] opacity-60"
                }`}
                style={{ borderTopWidth: 3, borderTopColor: mod.enabled ? def.accent : "#3d2e5c" }}
              >
                <div className="flex items-center justify-between gap-1 pb-1.5 border-b border-[#2c1d4c]">
                  <div className="flex items-center gap-1.5 min-w-0">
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
                      className={`h-5 w-5 rounded flex items-center justify-center shrink-0 cursor-pointer ${
                        mod.enabled ? "bg-[#8b5cf6] text-white" : "bg-[#241645] text-[#8e7ab8]"
                      }`}
                      title={mod.enabled ? "Bypass pedal" : "Enable pedal"}
                    >
                      <Power className="h-3 w-3" />
                    </button>
                    <div className="min-w-0">
                      <div className="truncate text-[11px] font-semibold text-white">{def.name}</div>
                      <div className="truncate text-[9px] text-[#7c828f]">
                        {def.isUserPlugin ? def.sourceFormat ?? "VST / Custom" : def.category}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMove(idx, -1)}
                      disabled={idx === 0}
                      className="p-0.5 text-[#7c828f] hover:text-white disabled:opacity-25 cursor-pointer"
                      title="Move left"
                    >
                      <ChevronLeft className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMove(idx, 1)}
                      disabled={idx === fxChain.length - 1}
                      className="p-0.5 text-[#7c828f] hover:text-white disabled:opacity-25 cursor-pointer"
                      title="Move right"
                    >
                      <ChevronRight className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChangeChain(
                          fxChain.filter((item) => item.instanceId !== mod.instanceId),
                          activePresetName,
                        )
                      }
                      className="p-0.5 text-[#7c828f] hover:text-red-400 cursor-pointer"
                      title="Remove effect"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <div className="flex-1 flex flex-col justify-center gap-1.5 pt-1.5">
                  {def.params.map((param) => {
                    const val = mod.params[param.key] ?? param.defaultValue;
                    return (
                      <label key={param.key} className="block">
                        <div className="flex justify-between text-[10px] mb-0.5">
                          <span className="text-[#9aa0ab]">{param.label}</span>
                          <span className="font-mono text-white">
                            {val}
                            {param.unit ?? ""}
                          </span>
                        </div>
                        <input
                          type="range"
                          min={param.min}
                          max={param.max}
                          step={param.step}
                          value={val}
                          onChange={(e) => {
                            const num = Number(e.target.value);
                            onChangeChain(
                              fxChain.map((item) =>
                                item.instanceId === mod.instanceId
                                  ? { ...item, params: { ...item.params, [param.key]: num } }
                                  : item,
                              ),
                              activePresetName,
                            );
                          }}
                          className="w-full h-1 accent-[#a855f7]"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            );
          })
        )}

        <button
          type="button"
          onClick={() => setAddModalOpen(true)}
          className="w-[124px] shrink-0 rounded-lg border border-dashed border-[#2d323e] bg-[#12141a] flex flex-col items-center justify-center gap-1.5 text-[#8e95a3] hover:border-[#3b5bff] hover:text-white cursor-pointer"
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
                  className="inline-flex h-7 items-center gap-1.5 rounded-full bg-[#3b5bff]/20 px-3 text-xs font-semibold text-[#9bb0ff] hover:bg-[#3b5bff]/30 cursor-pointer"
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
                  className="w-full rounded-lg border border-[#2c303d] bg-[#0e1015] pl-8 pr-3 py-1.5 text-xs text-white focus:border-[#3b5bff] focus:outline-none"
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
                        ? "bg-[#3b5bff] text-white"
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
                  className="flex flex-col justify-between rounded-xl border border-[#272b36] bg-[#101218] p-3 text-left hover:border-[#3b5bff] transition cursor-pointer"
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
              className="w-full rounded-lg border border-[#2c303d] bg-[#0e1015] px-3 py-2 text-xs text-white focus:border-[#3b5bff] focus:outline-none"
              autoFocus
            />
            <button
              type="submit"
              className="w-full rounded-full bg-[#3b5bff] py-2 text-xs font-semibold text-white hover:bg-[#2947e6] cursor-pointer"
            >
              Save to My Presets
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

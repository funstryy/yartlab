"use client";

import React, { useRef, useState } from "react";
import {
  Upload,
  Sparkles,
  CheckCircle2,
  Cpu,
  Code2,
  X,
  ArrowRight,
  FileJson,
  Trash2,
  Play,
} from "lucide-react";
import {
  inspectAndImportPluginFile,
  parseBandLabPresetInput,
  saveUserPlugin,
  saveUserPreset,
  deleteUserPlugin,
  deleteUserPreset,
  getAllFxPlugins,
  type FxPluginDef,
  type FxPreset,
} from "@/lib/plugins-and-presets";
import { yartAudio } from "@/lib/audio-engine";

const SAMPLE_BANDLAB_CHAINS = [
  {
    name: "Yeat / Rage Vocal (BandLab Transfer)",
    chain: "Noise Gate -42dB -> BL 1176 -> Graphic EQ -> Exciter -> DeEsser -> Ping Pong Delay 22% -> Studio Reverb 24%",
  },
  {
    name: "Clean Pop Vocal (BandLab Transfer)",
    chain: "Noise Gate -46dB -> TecLab BA-2A -> EQ3-M -> DeEsser -> Studio Reverb 20%",
  },
  {
    name: "Lo-Fi Radio Ad-Libs (BandLab Transfer)",
    chain: "Multi Filter 1800Hz -> Overdrive -> AutoPan -> Space Maker 40%",
  },
];

interface PluginImporterPanelProps {
  initialTab?: "bandlab" | "vst" | "builder";
  userPlugins: FxPluginDef[];
  userPresets: FxPreset[];
  onPluginImported: (plugin: FxPluginDef) => void;
  onPluginDeleted?: (pluginId: string) => void;
  onPresetImported: (preset: FxPreset, applyImmediately: boolean) => void;
  onPresetDeleted?: (presetId: string) => void;
  onClose?: () => void;
  isModal?: boolean;
}

export function PluginImporterPanel({
  initialTab = "bandlab",
  userPlugins,
  userPresets,
  onPluginImported,
  onPluginDeleted,
  onPresetImported,
  onPresetDeleted,
  onClose,
  isModal = false,
}: PluginImporterPanelProps) {
  const [tab, setTab] = useState<"bandlab" | "vst" | "builder">(initialTab);
  const idCounterRef = useRef(100);

  // Tab 1: BandLab Preset Transfer
  const [presetName, setPresetName] = useState("");
  const [bandlabInput, setBandlabInput] = useState(SAMPLE_BANDLAB_CHAINS[0].chain);
  const [transferReport, setTransferReport] = useState<string | null>(null);

  // Tab 2: VST / Plugin Upload
  const [vstReport, setVstReport] = useState<string | null>(null);
  const [vstBusy, setVstBusy] = useState(false);

  // Tab 3: Custom Plugin Builder
  const [customName, setCustomName] = useState("My Tape Saturation VST");
  const [customDsp, setCustomDsp] = useState<FxPluginDef["dspKind"]>("overdrive");
  const [customAccent, setCustomAccent] = useState("#a855f7");
  const [customDesc, setCustomDesc] = useState("Custom warm analog drive & tone shaper built in YartStudio.");
  const [customCode, setCustomCode] = useState(
    `// Custom Web Audio DSP Script\n// Params: drive (0-100), tone (Hz), mix (%)\nexport function process(ctx, input, output, params) {\n  // Routed through YartStudio WaveShaper + BiquadFilter graph\n}`,
  );
  const [builderReport, setBuilderReport] = useState<string | null>(null);

  const allPlugins = getAllFxPlugins();

  const [transferBusy, setTransferBusy] = useState(false);

  const handleTransferBandLab = async (applyNow: boolean) => {
    const raw = bandlabInput.trim();
    if (!raw) return;

    // If user pasted a BandLab preset URL, fetch its real metadata & effects server-side first!
    if (/^https?:\/\//i.test(raw)) {
      setTransferBusy(true);
      setTransferReport("Fetching BandLab preset link...");
      try {
        const resp = await fetch("/api/bandlab-import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: raw, mode: "preset" }),
        });
        const data = (await resp.json()) as {
          ok?: boolean;
          error?: string;
          title?: string;
          author?: string;
          description?: string;
          effects?: Array<{ slug: string; params?: Record<string, number>; bypass?: boolean }>;
        };
        if (!resp.ok || !data.ok) {
          setTransferReport(data.error || "Could not read BandLab preset link. Paste the effect list or JSON instead.");
          return;
        }
        const finalName = presetName.trim() || data.title || "BandLab Preset";
        let parseSource = raw;
        if (data.effects && data.effects.length > 0) {
          parseSource = JSON.stringify({
            name: finalName,
            effects: data.effects.map((e) => ({
              slug: e.slug,
              enabled: !e.bypass,
              params: e.params ?? {},
            })),
          });
        } else {
          // Combine real fetched BandLab title + description so our parser maps the exact style & effects
          parseSource = `${finalName} ${data.description ?? ""}`.trim();
        }
        const res = parseBandLabPresetInput(parseSource, finalName);
        res.preset.sourceUrl = raw;
        res.preset.author = data.author || "BandLab Creator";
        saveUserPreset(res.preset);
        onPresetImported(res.preset, applyNow);
        setTransferReport(`Imported "${res.preset.name}" from BandLab link (${res.preset.modules.length} effects)!`);
      } catch {
        const res = parseBandLabPresetInput(raw, presetName);
        saveUserPreset(res.preset);
        onPresetImported(res.preset, applyNow);
        setTransferReport(`${res.summary} Saved "${res.preset.name}" to your Presets.`);
      } finally {
        setTransferBusy(false);
      }
      return;
    }

    const res = parseBandLabPresetInput(raw, presetName);
    saveUserPreset(res.preset);
    onPresetImported(res.preset, applyNow);
    setTransferReport(`${res.summary} Saved "${res.preset.name}" to your Presets.`);
  };

  const handleUploadPresetFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const cleanName = file.name.replace(/\.(yartpreset|blpreset|json|txt)$/i, "");
    setPresetName(cleanName);
    setBandlabInput(text);
    const res = parseBandLabPresetInput(text, cleanName);
    saveUserPreset(res.preset);
    onPresetImported(res.preset, true);
    setTransferReport(`Imported file "${file.name}" — ${res.summary}`);
  };

  const handleUploadVstFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setVstBusy(true);
    try {
      const report = await inspectAndImportPluginFile(file);
      saveUserPlugin(report.plugin);
      onPluginImported(report.plugin);
      setVstReport(`${report.detectedFormat}: ${report.details}`);
    } catch {
      setVstReport("Could not parse file. Supported: .vst3, .vst, .dll, .component, .clap, .fxp, .fxb, .wasm, .js, .json");
    } finally {
      setVstBusy(false);
    }
  };

  const handleCreateQuickVst = (name: string, format: string, dspKind: FxPluginDef["dspKind"]) => {
    idCounterRef.current += 1;
    const id = `user-plugin-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${idCounterRef.current}`;
    const paramsByKind: Record<string, FxPluginDef["params"]> = {
      reverb: [
        { key: "mix", label: "Mix", min: 0, max: 100, step: 1, unit: "%", defaultValue: 32 },
        { key: "size", label: "Decay", min: 0.4, max: 6, step: 0.1, unit: "s", defaultValue: 2.6 },
        { key: "tone", label: "Color", min: 1000, max: 12000, step: 200, unit: "Hz", defaultValue: 5400 },
      ],
      eq3: [
        { key: "low", label: "Low", min: -12, max: 12, step: 0.5, unit: "dB", defaultValue: -1.5 },
        { key: "mid", label: "Mid", min: -12, max: 12, step: 0.5, unit: "dB", defaultValue: 1 },
        { key: "high", label: "Air", min: -12, max: 12, step: 0.5, unit: "dB", defaultValue: 3.5 },
      ],
      compressor: [
        { key: "threshold", label: "Thresh", min: -42, max: -4, step: 1, unit: "dB", defaultValue: -22 },
        { key: "ratio", label: "Ratio", min: 2, max: 18, step: 0.5, unit: ":1", defaultValue: 6 },
        { key: "makeup", label: "Makeup", min: 0, max: 12, step: 0.5, unit: "dB", defaultValue: 3.5 },
      ],
      overdrive: [
        { key: "drive", label: "Drive", min: 0, max: 100, step: 1, unit: "%", defaultValue: 45 },
        { key: "tone", label: "Tone", min: 600, max: 10000, step: 100, unit: "Hz", defaultValue: 4200 },
        { key: "mix", label: "Mix", min: 0, max: 100, step: 1, unit: "%", defaultValue: 65 },
      ],
    };
    const plugin: FxPluginDef = {
      id,
      name,
      category: "Custom / VST",
      accent: "#a855f7",
      description: `Mounted ${format} DSP plugin wrapper — ready to insert on any track in Studio.`,
      bandlabAliases: [name.toLowerCase()],
      dspKind,
      params: paramsByKind[dspKind] ?? paramsByKind.overdrive,
      isUserPlugin: true,
      sourceFormat: format,
      bridgeMode: "dsp-emulation",
      createdAt: "Just now",
    };
    saveUserPlugin(plugin);
    onPluginImported(plugin);
    setVstReport(`Mounted "${name}" (${format}) into your Custom / VST rack.`);
  };

  const handleBuildCustomPlugin = (e: React.FormEvent) => {
    e.preventDefault();
    const title = customName.trim();
    if (!title) return;
    idCounterRef.current += 1;
    const id = `custom-js-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${idCounterRef.current}`;
    const plugin: FxPluginDef = {
      id,
      name: title,
      category: "Custom / VST",
      accent: customAccent,
      description: customDesc.trim() || "Custom Web Audio DSP plugin created in YartStudio.",
      bandlabAliases: [title.toLowerCase()],
      dspKind: customDsp,
      params:
        customDsp === "reverb"
          ? [
              { key: "mix", label: "Mix", min: 0, max: 100, step: 1, unit: "%", defaultValue: 28 },
              { key: "size", label: "Decay", min: 0.4, max: 5, step: 0.1, unit: "s", defaultValue: 2.0 },
              { key: "tone", label: "Tone", min: 1000, max: 12000, step: 200, unit: "Hz", defaultValue: 6000 },
            ]
          : customDsp === "delay"
            ? [
                { key: "time", label: "Time", min: 50, max: 800, step: 10, unit: "ms", defaultValue: 260 },
                { key: "feedback", label: "Feedback", min: 0, max: 85, step: 1, unit: "%", defaultValue: 35 },
                { key: "mix", label: "Mix", min: 0, max: 100, step: 1, unit: "%", defaultValue: 25 },
              ]
            : [
                { key: "drive", label: "Amount", min: 0, max: 100, step: 1, unit: "%", defaultValue: 42 },
                { key: "tone", label: "Tone", min: 400, max: 10000, step: 100, unit: "Hz", defaultValue: 4500 },
                { key: "mix", label: "Mix", min: 0, max: 100, step: 1, unit: "%", defaultValue: 60 },
              ],
      isUserPlugin: true,
      sourceFormat: "Custom Web Audio",
      bridgeMode: "custom-js",
      customJsCode: customCode,
      createdAt: "Just now",
    };
    saveUserPlugin(plugin);
    onPluginImported(plugin);
    setBuilderReport(`Built & registered "${plugin.name}"! You can now insert it on any track.`);
  };

  return (
    <div
      className={
        isModal
          ? "w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl border border-[#2c303d] bg-[#15171e] text-[#e4e6eb] shadow-2xl overflow-hidden"
          : "rounded-2xl border border-[#e2e7ec] bg-white text-[#222529] shadow-sm overflow-hidden"
      }
    >
      {/* HEADER */}
      <div
        className={`flex items-center justify-between px-5 py-4 border-b ${
          isModal ? "border-[#242834] bg-[#12141a]" : "border-[#e5e9ee] bg-[#f8f9fb]"
        }`}
      >
        <div>
          <h2 className={`text-base font-semibold ${isModal ? "text-white" : "text-[#222529]"}`}>
            BandLab Preset Transfer &amp; VST / Custom Plugin Manager
          </h2>
          <p className={`text-xs mt-0.5 ${isModal ? "text-[#8e95a3]" : "text-[#5d646e]"}`}>
            Transfer your BandLab FX chains over to YartStudio, upload VST3 / AU / DLL / FXP / JS plugins, or build your own.
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#8e95a3] hover:text-white cursor-pointer"
            aria-label="Close"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* TABS */}
      <div
        className={`flex flex-wrap gap-1 px-5 pt-3 border-b ${
          isModal ? "border-[#242834] bg-[#14161d]" : "border-[#e5e9ee] bg-white"
        }`}
      >
        {(
          [
            { id: "bandlab", label: "Transfer BandLab Presets", icon: Sparkles },
            { id: "vst", label: "Upload VST / Audio Plugins", icon: Cpu },
            { id: "builder", label: "Custom Plugin Builder (JS)", icon: Code2 },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`inline-flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-xs font-semibold transition cursor-pointer ${
                active
                  ? "border-[#a855f7] text-[#a855f7]"
                  : isModal
                    ? "border-transparent text-[#8e95a3] hover:text-white"
                    : "border-transparent text-[#5d646e] hover:text-[#222529]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* BODY */}
      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {tab === "bandlab" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">Preset Name (optional)</label>
                <input
                  type="text"
                  value={presetName}
                  onChange={(e) => setPresetName(e.target.value)}
                  placeholder="e.g. My Main BandLab Vocal Preset"
                  className={`w-full rounded-lg border px-3 py-2 text-xs focus:border-[#a855f7] focus:outline-none ${
                    isModal
                      ? "border-[#2c303d] bg-[#0e1015] text-white"
                      : "border-[#d5dce3] bg-white text-[#222529]"
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Paste BandLab Preset Link, Pedal Chain, or JSON
                </label>
                <textarea
                  rows={4}
                  value={bandlabInput}
                  onChange={(e) => setBandlabInput(e.target.value)}
                  placeholder="Paste https://www.bandlab.com/effect-presets/... OR a chain like: Noise Gate -45dB -> BL 1176 -> EQ3-M -> DeEsser -> Studio Reverb 25%"
                  className={`w-full rounded-lg border p-3 font-mono text-xs focus:border-[#a855f7] focus:outline-none ${
                    isModal
                      ? "border-[#2c303d] bg-[#0e1015] text-white"
                      : "border-[#d5dce3] bg-[#f8f9fb] text-[#222529]"
                  }`}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleTransferBandLab(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#a855f7] px-5 text-xs font-semibold text-white hover:bg-[#7c3aed] cursor-pointer"
                >
                  Transfer &amp; Apply Now <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleTransferBandLab(false)}
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-4 text-xs font-semibold cursor-pointer ${
                    isModal
                      ? "border-[#313646] bg-[#1a1d26] text-white hover:border-[#a855f7]"
                      : "border-[#d5dce3] bg-white text-[#222529] hover:bg-[#f0f3f5]"
                  }`}
                >
                  Save to My Presets
                </button>
                <label
                  className={`inline-flex h-9 items-center gap-1.5 rounded-full border border-dashed px-4 text-xs font-semibold cursor-pointer ${
                    isModal
                      ? "border-[#a855f7]/50 text-[#9bb0ff] hover:bg-[#a855f7]/10"
                      : "border-[#a855f7] text-[#a855f7] hover:bg-[#a855f7]/5"
                  }`}
                >
                  <FileJson className="h-3.5 w-3.5" /> Upload .json / .blpreset
                  <input type="file" accept=".json,.blpreset,.txt" onChange={handleUploadPresetFile} className="sr-only" />
                </label>
              </div>

              {transferReport && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-500">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{transferReport}</span>
                </div>
              )}

              <div className="space-y-1.5 pt-1">
                <div className="text-[11px] font-semibold opacity-70">Quick-Test Popular BandLab Chains:</div>
                <div className="flex flex-wrap gap-1.5">
                  {SAMPLE_BANDLAB_CHAINS.map((sample) => (
                    <button
                      key={sample.name}
                      type="button"
                      onClick={() => {
                        setPresetName(sample.name);
                        setBandlabInput(sample.chain);
                      }}
                      className={`rounded-full px-3 py-1 text-[11px] font-medium cursor-pointer ${
                        isModal
                          ? "bg-[#20232e] text-[#c7cdd8] hover:text-white"
                          : "bg-[#f0f3f5] text-[#222529] hover:bg-[#e3e8ee]"
                      }`}
                    >
                      {sample.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* RIGHT: SAVED / TRANSFERRED PRESETS */}
            <div className="lg:col-span-5 space-y-2.5">
              <div className="text-xs font-semibold">
                Your Transferred &amp; Saved Presets ({userPresets.length})
              </div>
              {userPresets.length === 0 ? (
                <div
                  className={`rounded-xl border border-dashed p-5 text-center text-xs opacity-70 ${
                    isModal ? "border-[#2c303d]" : "border-[#d5dce3]"
                  }`}
                >
                  No transferred presets yet. Paste a BandLab chain or link on the left to convert it in 1 click.
                </div>
              ) : (
                <div className="space-y-2 max-h-[290px] overflow-y-auto pr-1">
                  {userPresets.map((preset) => (
                    <div
                      key={preset.id}
                      className={`rounded-xl border p-3 space-y-1.5 ${
                        isModal ? "border-[#262a36] bg-[#101218]" : "border-[#e2e7ec] bg-[#f8f9fb]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold truncate">{preset.name}</span>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => onPresetImported(preset, true)}
                            className="rounded-full bg-[#a855f7] px-2.5 py-0.5 text-[10px] font-semibold text-white hover:bg-[#7c3aed] cursor-pointer"
                          >
                            Apply
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              deleteUserPreset(preset.id);
                              onPresetDeleted?.(preset.id);
                            }}
                            className="p-1 opacity-60 hover:text-red-500 cursor-pointer"
                            aria-label={`Delete ${preset.name}`}
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {preset.modules.map((m, i) => {
                          const pName = allPlugins.find((p) => p.id === m.pluginId)?.name ?? m.pluginId;
                          return (
                            <span
                              key={`${preset.id}-${i}`}
                              className={`rounded px-1.5 py-0.5 text-[10px] ${
                                isModal ? "bg-white/8 text-[#c7cdd8]" : "bg-white border border-[#e2e7ec] text-[#5d646e]"
                              }`}
                            >
                              {pName}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "vst" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 space-y-4">
              <label
                className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-7 text-center transition cursor-pointer ${
                  isModal
                    ? "border-[#a855f7]/50 bg-[#101219] hover:border-[#a855f7]"
                    : "border-[#a855f7]/40 bg-[#f5f7ff] hover:border-[#a855f7]"
                }`}
              >
                <Upload className="h-8 w-8 text-[#a855f7] mb-2" />
                <div className="text-sm font-semibold">
                  {vstBusy ? "Inspecting plugin binary..." : "Drop VST3, AU, DLL, CLAP, FXP, FXB, WASM, or JS Plugin"}
                </div>
                <p className="text-xs opacity-70 mt-1 max-w-md">
                  Parses binary <code>.fxp</code> / <code>.fxb</code> presets &amp; native VST headers, executes Web Audio <code>.js</code> / <code>.wasm</code> modules natively, and mounts desktop VSTs via live Web Audio DSP wrappers.
                </p>
                <span className="mt-3 rounded-full bg-[#a855f7] px-4 py-1.5 text-xs font-semibold text-white">
                  Choose Plugin File
                </span>
                <input
                  type="file"
                  accept=".vst3,.vst,.dll,.component,.clap,.fxp,.fxb,.wasm,.js,.mjs,.json"
                  onChange={handleUploadVstFile}
                  className="sr-only"
                />
              </label>

              {vstReport && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-500">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{vstReport}</span>
                </div>
              )}

              <div className="space-y-2">
                <div className="text-xs font-semibold">
                  Or Mount Popular VST-Style DSP Wrappers Instantly (Free):
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { name: "Valhalla-Style VintageVerb", format: "VST3 Wrapper", dsp: "reverb" as const },
                    { name: "Pro-Q Surgical Mastering EQ", format: "VST3 Wrapper", dsp: "eq3" as const },
                    { name: "CLA-76 Blue Stripe FET", format: "VST3 Wrapper", dsp: "compressor" as const },
                    { name: "Decapitator Analog Saturator", format: "VST3 Wrapper", dsp: "overdrive" as const },
                  ].map((item) => (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => handleCreateQuickVst(item.name, item.format, item.dsp)}
                      className={`rounded-xl border p-2.5 text-left transition cursor-pointer ${
                        isModal
                          ? "border-[#272b38] bg-[#101218] hover:border-[#a855f7]"
                          : "border-[#e2e7ec] bg-white hover:border-[#a855f7]"
                      }`}
                    >
                      <div className="text-xs font-semibold">{item.name}</div>
                      <div className="text-[10px] opacity-65">+ Add to Custom / VST Rack</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-2.5">
              <div className="text-xs font-semibold">
                Your Uploaded VSTs &amp; Custom Plugins ({userPlugins.length})
              </div>
              {userPlugins.length === 0 ? (
                <div
                  className={`rounded-xl border border-dashed p-5 text-center text-xs opacity-70 ${
                    isModal ? "border-[#2c303d]" : "border-[#d5dce3]"
                  }`}
                >
                  Upload any plugin file on the left to mount it in your Studio FX Pedalboard.
                </div>
              ) : (
                <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
                  {userPlugins.map((pl) => (
                    <div
                      key={pl.id}
                      className={`rounded-xl border p-3 space-y-1.5 ${
                        isModal ? "border-[#262a36] bg-[#101218]" : "border-[#e2e7ec] bg-[#f8f9fb]"
                      }`}
                      style={{ borderLeftWidth: 3, borderLeftColor: pl.accent }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold">{pl.name}</div>
                          <div className="text-[10px] opacity-70">
                            {pl.sourceFormat ?? "VST"} · {pl.params.length} knobs · Live Web Audio
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              yartAudio.triggerInstrumentNote(60, "rhodes", 0.75, 0, [
                                {
                                  instanceId: "aud",
                                  pluginId: pl.id,
                                  enabled: true,
                                  params: Object.fromEntries(pl.params.map((p) => [p.key, p.defaultValue])),
                                },
                              ])
                            }
                            className="rounded-full bg-[#a855f7] p-1.5 text-white hover:bg-[#7c3aed] cursor-pointer"
                            title="Audition plugin"
                          >
                            <Play className="h-3 w-3 fill-current" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              deleteUserPlugin(pl.id);
                              onPluginDeleted?.(pl.id);
                            }}
                            className="p-1 opacity-60 hover:text-red-500 cursor-pointer"
                            aria-label={`Delete ${pl.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === "builder" && (
          <form onSubmit={handleBuildCustomPlugin} className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Plugin Name</label>
                <input
                  type="text"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  className={`w-full rounded-lg border px-3 py-2 text-xs focus:border-[#a855f7] focus:outline-none ${
                    isModal ? "border-[#2c303d] bg-[#0e1015] text-white" : "border-[#d5dce3] bg-white text-[#222529]"
                  }`}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1">DSP Engine Type</label>
                  <select
                    value={customDsp}
                    onChange={(e) => setCustomDsp(e.target.value as FxPluginDef["dspKind"])}
                    className={`w-full rounded-lg border px-3 py-2 text-xs ${
                      isModal ? "border-[#2c303d] bg-[#0e1015] text-white" : "border-[#d5dce3] bg-white text-[#222529]"
                    }`}
                  >
                    <option value="overdrive">Analog Drive / Saturation</option>
                    <option value="reverb">Convolution Space Reverb</option>
                    <option value="delay">Stereo Echo / Delay</option>
                    <option value="eq3">3-Band Musical EQ</option>
                    <option value="compressor">FET Dynamics Compressor</option>
                    <option value="chorus">Stereo Chorus / Mod</option>
                    <option value="bitcrusher">Lo-Fi Bitcrusher</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Pedal Accent Color</label>
                  <input
                    type="color"
                    value={customAccent}
                    onChange={(e) => setCustomAccent(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[#2c303d] bg-transparent p-1 cursor-pointer"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Description</label>
                <input
                  type="text"
                  value={customDesc}
                  onChange={(e) => setCustomDesc(e.target.value)}
                  className={`w-full rounded-lg border px-3 py-2 text-xs focus:border-[#a855f7] focus:outline-none ${
                    isModal ? "border-[#2c303d] bg-[#0e1015] text-white" : "border-[#d5dce3] bg-white text-[#222529]"
                  }`}
                />
              </div>
              <button
                type="submit"
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#a855f7] px-5 text-xs font-semibold text-white hover:bg-[#7c3aed] cursor-pointer"
              >
                Build &amp; Install Plugin
              </button>
              {builderReport && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-500">
                  {builderReport}
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-semibold">Web Audio DSP Script (.js)</label>
              <textarea
                rows={10}
                value={customCode}
                onChange={(e) => setCustomCode(e.target.value)}
                className={`w-full rounded-xl border p-3 font-mono text-[11px] leading-relaxed focus:border-[#a855f7] focus:outline-none ${
                  isModal ? "border-[#2c303d] bg-[#0d0f14] text-[#9bb0ff]" : "border-[#d5dce3] bg-[#0f1117] text-[#9bb0ff]"
                }`}
              />
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

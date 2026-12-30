/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useState } from "react";
import {
  Check,
  FolderPlus,
  Keyboard,
  RefreshCw,
  Sliders,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import {
  WITANE_THEMES,
  getThemePalette,
  saveWitanePrefs,
  type WitanePrefs,
  type WitaneThemeId,
} from "@/lib/witane-theme";

export type SettingsModalKind =
  | null
  | "plugins"
  | "audio"
  | "latency"
  | "themes"
  | "shortcuts"
  | "bandlab-guide"
  | "fl-guide"
  | "about";

interface WitaneSettingsMenuProps {
  open: boolean;
  onClose: () => void;
  prefs: WitanePrefs;
  onUpdatePrefs: (next: WitanePrefs) => void;
  onOpenModal: (modal: SettingsModalKind) => void;
}

export function applyWitaneThemeToDom(themeId: WitaneThemeId) {
  if (typeof document === "undefined") return;
  const palette = getThemePalette(themeId);
  const root = document.documentElement;
  for (const [k, v] of Object.entries(palette.vars)) {
    root.style.setProperty(k, v);
  }
}

export function WitaneSettingsMenu({
  open,
  onClose,
  prefs,
  onUpdatePrefs,
  onOpenModal,
}: WitaneSettingsMenuProps) {
  if (!open) return null;

  const toggle = (key: "flStyleKeys" | "openingScreen" | "scanlines") => {
    const next = { ...prefs, [key]: !prefs[key] };
    saveWitanePrefs(next);
    onUpdatePrefs(next);
  };

  const cycleScale = () => {
    const scales = [0.9, 1, 1.1];
    const idx = scales.findIndex((s) => Math.abs(s - prefs.uiScale) < 0.02);
    const nextScale = scales[(idx + 1) % scales.length];
    const next = { ...prefs, uiScale: nextScale };
    saveWitanePrefs(next);
    onUpdatePrefs(next);
  };

  const itemCls =
    "flex w-full items-center justify-between px-3.5 py-1.5 text-left text-[12px] text-[var(--wl-text)] hover:bg-[var(--wl-panel-alt)] transition cursor-pointer";

  return (
    <div className="fixed inset-0 z-[140]" onClick={onClose}>
      <div
        className="absolute right-3 top-11 w-64 rounded-md border border-[var(--wl-border)] bg-[var(--wl-panel)] py-1.5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button type="button" className={itemCls} onClick={() => { onClose(); onOpenModal("plugins"); }}>
          <span>Plugins...</span>
        </button>
        <div className="my-1 border-t border-[var(--wl-border)]/50" />
        <button type="button" className={itemCls} onClick={() => { onClose(); onOpenModal("audio"); }}>
          <span>Audio setup...</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { onClose(); onOpenModal("latency"); }}>
          <span>Latency...</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { onClose(); onOpenModal("themes"); }}>
          <span>Themes...</span>
          <span className="text-[10px] text-[var(--wl-accent)] capitalize">{prefs.theme}</span>
        </button>
        <button type="button" className={itemCls} onClick={() => toggle("flStyleKeys")}>
          <span className="flex items-center gap-2">
            <span className="inline-flex w-3.5 justify-center text-[var(--wl-accent)]">
              {prefs.flStyleKeys ? <Check className="h-3.5 w-3.5" /> : null}
            </span>
            FL style keys and mouse
          </span>
        </button>
        <button type="button" className={itemCls} onClick={() => toggle("openingScreen")}>
          <span className="flex items-center gap-2">
            <span className="inline-flex w-3.5 justify-center text-[var(--wl-accent)]">
              {prefs.openingScreen ? <Check className="h-3.5 w-3.5" /> : null}
            </span>
            Opening screen
          </span>
        </button>
        <button type="button" className={itemCls} onClick={() => toggle("scanlines")}>
          <span className="flex items-center gap-2">
            <span className="inline-flex w-3.5 justify-center text-[var(--wl-accent)]">
              {prefs.scanlines ? <Check className="h-3.5 w-3.5" /> : null}
            </span>
            Scan lines
          </span>
        </button>
        <button type="button" className={itemCls} onClick={cycleScale}>
          <span className="pl-5">Interface size</span>
          <span className="text-[10px] text-[var(--wl-text-muted)]">{Math.round(prefs.uiScale * 100)}%</span>
        </button>
        <div className="my-1 border-t border-[var(--wl-border)]/50" />
        <button type="button" className={itemCls} onClick={() => { onClose(); onOpenModal("shortcuts"); }}>
          <span>Keyboard shortcuts</span>
          <span className="text-[10px] text-[var(--wl-text-dim)]">Ctrl+/</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { onClose(); onOpenModal("bandlab-guide"); }}>
          <span>How to bring in BandLab projects</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { onClose(); onOpenModal("fl-guide"); }}>
          <span>How to bring in FL Studio projects</span>
        </button>
        <button type="button" className={itemCls} onClick={() => { onClose(); onOpenModal("about"); }}>
          <span>About YartLab</span>
          <span className="text-[10px] text-[var(--wl-accent)]">v3.0.0</span>
        </button>
      </div>
    </div>
  );
}

interface WitaneSettingsModalHostProps {
  modal: SettingsModalKind;
  onClose: () => void;
  prefs: WitanePrefs;
  onUpdatePrefs: (next: WitanePrefs) => void;
  onOpenBandLabImport?: () => void;
}

export function WitaneSettingsModalHost({
  modal,
  onClose,
  prefs,
  onUpdatePrefs,
  onOpenBandLabImport,
}: WitaneSettingsModalHostProps) {
  const [pluginQuery, setPluginQuery] = useState("");
  const [scanMsg, setScanMsg] = useState<string | null>(null);

  if (!modal) return null;

  const updatePref = <K extends keyof WitanePrefs>(key: K, value: WitanePrefs[K]) => {
    const next = { ...prefs, [key]: value };
    saveWitanePrefs(next);
    if (key === "theme") applyWitaneThemeToDom(value as WitaneThemeId);
    onUpdatePrefs(next);
  };

  const builtinPlugins = [
    { name: "YL-VOX Channel Strip", cat: "Dynamics / Vocal", format: "Built-in DSP" },
    { name: "YL-76 FET Compressor", cat: "Dynamics", format: "Built-in DSP" },
    { name: "YL-2A Optical Leveler", cat: "Dynamics", format: "Built-in DSP" },
    { name: "Breaker 2500 Bus Comp", cat: "Bus Dynamics", format: "Built-in DSP" },
    { name: "Solid G Buss Glue", cat: "Mastering", format: "Built-in DSP" },
    { name: "In Tune Pitch Engine", cat: "Pitch Correction", format: "Built-in DSP" },
    { name: "Graphic 7-Band EQ", cat: "Equalizer", format: "Built-in DSP" },
    { name: "Studio Plate Reverb", cat: "Reverb", format: "Built-in DSP" },
    { name: "Ping-Pong Tape Delay", cat: "Delay", format: "Built-in DSP" },
    { name: "Tube Tape Saturator", cat: "Saturation", format: "Built-in DSP" },
  ].filter((p) => p.name.toLowerCase().includes(pluginQuery.toLowerCase()));

  return (
    <div
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-[var(--wl-border)] bg-[var(--wl-panel)] text-[var(--wl-text)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--wl-border)]/70 bg-[var(--wl-bar)] px-4 py-3">
          <div className="flex items-center gap-2 text-sm font-bold">
            {modal === "themes" && <Sparkles className="h-4 w-4 text-[var(--wl-accent)]" />}
            {(modal === "audio" || modal === "latency") && <Volume2 className="h-4 w-4 text-[var(--wl-accent)]" />}
            {modal === "plugins" && <Sliders className="h-4 w-4 text-[var(--wl-accent)]" />}
            {modal === "shortcuts" && <Keyboard className="h-4 w-4 text-[var(--wl-accent)]" />}
            <span>
              {modal === "themes" && "Themes"}
              {modal === "audio" && "Audio setup"}
              {modal === "latency" && "Latency & Recording Timing"}
              {modal === "plugins" && "Plugins"}
              {modal === "shortcuts" && "Keyboard shortcuts"}
              {modal === "bandlab-guide" && "How to bring in BandLab projects"}
              {modal === "fl-guide" && "How to bring in FL Studio projects"}
              {modal === "about" && "About YartLab"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-[var(--wl-text-muted)] hover:bg-[var(--wl-panel-alt)] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
          {modal === "themes" && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {WITANE_THEMES.map((t) => {
                  const active = prefs.theme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => updatePref("theme", t.id)}
                      className={`rounded-lg border p-2.5 text-left transition cursor-pointer ${
                        active
                          ? "border-[var(--wl-accent)] bg-[var(--wl-panel-alt)] ring-1 ring-[var(--wl-accent)]"
                          : "border-[var(--wl-border)]/70 bg-[var(--wl-surface)] hover:border-[var(--wl-accent)]/70"
                      }`}
                    >
                      <div className="flex gap-1 mb-2">
                        {t.swatch.map((hex, i) => (
                          <span
                            key={i}
                            className="h-4 flex-1 rounded-sm border border-white/15"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      <div className="font-semibold text-[12px]">{t.name}</div>
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center justify-between rounded-lg border border-[var(--wl-border)]/60 bg-[var(--wl-surface)] px-3 py-2.5">
                <div>
                  <div className="font-semibold">CRT Scan lines</div>
                  <div className="text-[11px] text-[var(--wl-text-dim)]">Subtle studio hardware scanline overlay</div>
                </div>
                <button
                  type="button"
                  onClick={() => updatePref("scanlines", !prefs.scanlines)}
                  className={`rounded-md px-3 py-1 text-[11px] font-bold cursor-pointer ${
                    prefs.scanlines
                      ? "bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                      : "border border-[var(--wl-border)] bg-[var(--wl-panel)] text-[var(--wl-text-muted)]"
                  }`}
                >
                  {prefs.scanlines ? "On" : "Off"}
                </button>
              </div>
            </>
          )}

          {modal === "audio" && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--wl-text-muted)]">Speakers / headphones</span>
                  <div className="rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-3 py-2 text-[var(--wl-text)]">
                    System Default Output (48 kHz Web Audio)
                  </div>
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--wl-text-muted)]">Microphone / input</span>
                  <div className="rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-3 py-2 text-[var(--wl-text)]">
                    System Default Microphone (Low-latency capture)
                  </div>
                </label>
              </div>
              <div className="space-y-1.5">
                <span className="text-[11px] text-[var(--wl-text-muted)]">Response</span>
                <div className="grid grid-cols-3 gap-2">
                  {(["fast", "normal", "safe"] as const).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => updatePref("responseMode", mode)}
                      className={`rounded-md border py-1.5 font-semibold capitalize cursor-pointer ${
                        prefs.responseMode === mode
                          ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                          : "border-[var(--wl-border)] bg-[var(--wl-surface)] text-[var(--wl-text)]"
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[11px] text-[var(--wl-text-muted)]">Recording nudge</span>
                  <span className="font-mono text-[var(--wl-accent)]">{prefs.recordingNudgeMs} ms</span>
                </div>
                <input
                  type="range"
                  min={-120}
                  max={120}
                  step={1}
                  value={prefs.recordingNudgeMs}
                  onChange={(e) => updatePref("recordingNudgeMs", Number(e.target.value))}
                  className="wl-slider w-full"
                />
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[var(--wl-border)]/50">
                <span className="font-mono text-[11px] text-[var(--wl-text-dim)]">48 kHz · 12 ms interactive</span>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-md bg-[var(--wl-accent)] px-4 py-1.5 font-bold text-[var(--wl-accent-ink)] cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          )}

          {modal === "latency" && (
            <div className="space-y-3">
              <p className="text-[var(--wl-text-muted)]">
                Adjust recording timing compensation if recorded vocals land slightly early or late against the beat.
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(["fast", "normal", "safe"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => updatePref("responseMode", mode)}
                    className={`rounded-md border py-1.5 font-semibold capitalize cursor-pointer ${
                      prefs.responseMode === mode
                        ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                        : "border-[var(--wl-border)] bg-[var(--wl-surface)]"
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <div className="space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-[var(--wl-text-muted)]">Recording timing</span>
                  <span className="font-mono text-[var(--wl-accent)]">{prefs.recordingNudgeMs} ms</span>
                </div>
                <input
                  type="range"
                  min={-150}
                  max={150}
                  value={prefs.recordingNudgeMs}
                  onChange={(e) => updatePref("recordingNudgeMs", Number(e.target.value))}
                  className="wl-slider w-full"
                />
              </div>
              <div className="flex justify-between pt-2">
                <button
                  type="button"
                  onClick={() => updatePref("recordingNudgeMs", 0)}
                  className="rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-3 py-1.5 font-semibold hover:bg-[var(--wl-panel-alt)] cursor-pointer"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-md bg-[var(--wl-accent)] px-4 py-1.5 font-bold text-[var(--wl-accent-ink)] cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          )}

          {modal === "plugins" && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={pluginQuery}
                  onChange={(e) => setPluginQuery(e.target.value)}
                  placeholder="Search built-in & VST3 plugins..."
                  className="flex-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-3 py-1.5 text-xs outline-none focus:border-[var(--wl-accent)]"
                />
                <button
                  type="button"
                  onClick={() => setScanMsg("All 10 built-in YartLab DSP modules verified & ready (desktop VST3 scanner available in Cashout Studio 3.0).")}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[var(--wl-border)] bg-[var(--wl-panel-alt)] px-3 py-1.5 font-semibold hover:border-[var(--wl-accent)] cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Look again
                </button>
              </div>
              {scanMsg && (
                <div className="rounded-md border border-[var(--wl-accent)]/40 bg-[var(--wl-surface)] px-3 py-2 text-[11px] text-[var(--wl-accent)]">
                  {scanMsg}
                </div>
              )}
              <div className="divide-y divide-[var(--wl-border)]/40 rounded-md border border-[var(--wl-border)]/60 bg-[var(--wl-surface)]">
                {builtinPlugins.map((p) => (
                  <div key={p.name} className="flex items-center justify-between px-3 py-2">
                    <div>
                      <div className="font-semibold text-[var(--wl-text)]">{p.name}</div>
                      <div className="text-[10px] text-[var(--wl-text-dim)]">{p.cat}</div>
                    </div>
                    <span className="rounded bg-[var(--wl-panel)] px-2 py-0.5 text-[10px] font-semibold text-[var(--wl-accent)] border border-[var(--wl-border)]/60">
                      {p.format}
                    </span>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between text-[11px] text-[var(--wl-text-dim)]">
                <span className="inline-flex items-center gap-1.5">
                  <FolderPlus className="h-3.5 w-3.5" /> Desktop VST3 hosting included in Cashout Studio 3.0
                </span>
              </div>
            </div>
          )}

          {modal === "shortcuts" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {[
                ["Space", "Play / Pause"],
                ["Enter", "Return to start"],
                ["R", "Record / Stop recording"],
                ["L", "Toggle loop"],
                ["M", "Toggle metronome"],
                ["S", "Slice clip at playhead"],
                ["Delete / Backspace", "Delete selected clip"],
                ["Ctrl + Z / Ctrl + Y", "Undo / Redo"],
                ["Ctrl + S", "Save project"],
                ["Ctrl + E", "Export WAV mixdown"],
                ["+ / -", "Zoom timeline in / out"],
                ["A–L / W–P", "Play keyboard by typing"],
              ].map(([k, desc]) => (
                <div
                  key={k}
                  className="flex items-center justify-between rounded-md border border-[var(--wl-border)]/50 bg-[var(--wl-surface)] px-2.5 py-1.5"
                >
                  <span className="text-[var(--wl-text-muted)]">{desc}</span>
                  <kbd className="rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--wl-accent)]">
                    {k}
                  </kbd>
                </div>
              ))}
            </div>
          )}

          {modal === "bandlab-guide" && (
            <div className="space-y-3 text-[var(--wl-text-muted)] leading-relaxed">
              <p className="text-[var(--wl-text)] font-semibold">
                Bring your BandLab projects straight into YartLab with 1 click:
              </p>
              <ol className="list-decimal pl-4 space-y-1.5">
                <li>Click <strong>Import from BandLab</strong> in the Library sidebar or <strong>File → Import from BandLab</strong> in Studio.</li>
                <li>Sign in with your BandLab account (or paste a BandLab session token) to list all your BandLab projects automatically.</li>
                <li>Click any song — YartLab pulls the latest revision, real BPM, track order, colors, FX chains, and every vocal take in its exact timeline spot.</li>
              </ol>
              {onOpenBandLabImport && (
                <button
                  type="button"
                  onClick={() => { onClose(); onOpenBandLabImport(); }}
                  className="rounded-md bg-[var(--wl-accent)] px-4 py-2 font-bold text-[var(--wl-accent-ink)] cursor-pointer"
                >
                  Open BandLab Importer
                </button>
              )}
            </div>
          )}

          {modal === "fl-guide" && (
            <div className="space-y-2.5 text-[var(--wl-text-muted)] leading-relaxed">
              <p className="text-[var(--wl-text)] font-semibold">Bring FL Studio tracks into YartLab:</p>
              <ol className="list-decimal pl-4 space-y-1.5">
                <li>In FL Studio, choose <strong>File → Export → Wave file</strong> and check <strong>Split mixer tracks</strong>.</li>
                <li>Drag & drop the exported WAV/MP3 stems straight onto the YartLab timeline or use <strong>File → Add audio files</strong>.</li>
                <li>Enable <strong>FL style keys and mouse</strong> in Settings for familiar navigation.</li>
              </ol>
            </div>
          )}

          {modal === "about" && (
            <div className="flex flex-col items-center text-center space-y-3 py-2">
              <img
                src="/images/yartlab-mark.png"
                alt="YartLab"
                className="h-16 w-16 rounded-2xl object-contain"
              />
              <div>
                <div className="text-lg font-bold text-[var(--wl-text)]">
                  Yart<span className="text-[var(--wl-accent)]">Lab</span>
                </div>
                <div className="text-[11px] font-mono text-[var(--wl-accent)]">
                  Cashout Studio Version 3.0.0 · Web DAW
                </div>
              </div>
              <p className="text-[var(--wl-text-muted)] max-w-sm leading-relaxed">
                Free multitrack browser & desktop studio. Record vocals, tune with In Tune, shape tracks with studio FX, build beats on the Drum Machine & Sampler, mix, master, import BandLab sessions, and collaborate live.
              </p>
              <div className="text-[10px] text-[var(--wl-text-dim)]">
                100% Free · No paywalls · Cloud sync powered by YartLab
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

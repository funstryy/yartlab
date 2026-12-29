"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  X,
  Link2,
  Loader2,
  Sparkles,
  KeyRound,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
} from "lucide-react";
import { DEFAULT_FX, type DawTrack, type TrackKind } from "@/lib/projects-store";
import {
  DEFAULT_AUTOPITCH,
  parseBandLabPresetInput,
  getAllFxPlugins,
  createModuleInstance,
  type FxModuleInstance,
} from "@/lib/plugins-and-presets";

interface ExtractedBandLabTrack {
  name: string;
  kind: TrackKind;
  volume: number;
  pan: number;
  muted: boolean;
  solo: boolean;
  audioUrl?: string;
  startBar: number;
  lengthBars: number;
  effects: Array<{ slug: string; params: Record<string, number>; bypass?: boolean }>;
}

interface BandLabImportModalProps {
  open: boolean;
  onClose: () => void;
  onImportComplete: (payload: {
    projectName?: string;
    bpm?: number;
    tracks: DawTrack[];
  }) => void;
}

const TRACK_COLORS = ["#a855f7", "#3b82f6", "#14b8a6", "#f59e0b", "#ec4899", "#10b981"];
const SESSION_TOKEN_KEY = "yartlab_bandlab_session_token";

// Exact BandLab v1.3 API effect slugs -> YartLab plugin IDs
const BANDLAB_SLUG_TO_YART: Record<string, string> = {
  expGate: "noise-gate",
  noiseGate: "noise-gate",
  compressor: "yart-1176",
  fbkCompressor: "yart-1176",
  digicomp: "yart-1176",
  tecLabBa2a: "yart-1176",
  deEsser: "de-esser",
  threeBandEq: "eq3-m",
  eq3m: "eq3-m",
  bossGE7: "graphic-eq",
  graphicEq: "graphic-eq",
  simpleStudioReverb: "studio-reverb",
  reverbHybrid: "studio-reverb",
  studioReverb: "studio-reverb",
  spaceMaker: "studio-reverb",
  tapeDelay: "tape-delay",
  dDelay: "tape-delay",
  pingPongDelay: "ping-pong-delay",
  chorus: "chorus-ensemble",
  chorusEnsemble: "chorus-ensemble",
  dimensionB: "chorus-ensemble",
  phaser: "phaser",
  flanger: "flanger",
  tapeSaturator: "tape-saturator",
  blDriver: "ys-driver",
};

function mapBandLabEffectsToChain(
  effects: Array<{ slug: string; params: Record<string, number>; bypass?: boolean }>,
  prefix: string,
): FxModuleInstance[] {
  if (!effects || effects.length === 0) return [];
  const allPl = getAllFxPlugins();
  const mapped: FxModuleInstance[] = [];

  effects.forEach((fx, idx) => {
    const directId = BANDLAB_SLUG_TO_YART[fx.slug];
    let def = directId ? allPl.find((p) => p.id === directId) : undefined;
    if (!def) {
      const parsed = parseBandLabPresetInput(fx.slug);
      const pid = parsed?.preset.modules[0]?.pluginId;
      if (pid) def = allPl.find((p) => p.id === pid);
    }
    if (def) {
      mapped.push({
        ...createModuleInstance(def, `${prefix}-fx-${idx}`),
        enabled: !fx.bypass,
      });
    }
  });

  return mapped;
}

export function BandLabImportModal({ open, onClose, onImportComplete }: BandLabImportModalProps) {
  const [projectUrl, setProjectUrl] = useState("");
  const [bandlabToken, setBandlabToken] = useState("");
  const [showTutorial, setShowTutorial] = useState(true);
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkStatus, setLinkStatus] = useState<{ kind: "info" | "warn" | "error"; text: string } | null>(null);
  const idCounter = useRef(1);

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const cached = window.sessionStorage.getItem(SESSION_TOKEN_KEY);
        if (cached) {
          setBandlabToken(cached);
          setShowTutorial(false);
        }
      } catch {
        // ignore
      }
    });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const resetAndClose = () => {
    setProjectUrl("");
    setLinkStatus(null);
    onClose();
  };

  const handleTokenChange = (val: string) => {
    setBandlabToken(val);
    try {
      if (val.trim()) window.sessionStorage.setItem(SESSION_TOKEN_KEY, val.trim());
      else window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    } catch {
      // ignore
    }
  };

  const handleImportProjectLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = projectUrl.trim();
    if (!raw) return;
    setLinkBusy(true);
    setLinkStatus({
      kind: "info",
      text: "Connecting to BandLab & reconstructing your tracks, audio stems, FX, BPM & key…",
    });

    try {
      const resp = await fetch("/api/bandlab-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: raw,
          mode: "project",
          bandlabToken: bandlabToken.trim() || undefined,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        title?: string;
        author?: string;
        bpm?: number;
        audioUrl?: string | null;
        tracks?: ExtractedBandLabTrack[];
        isPrivate?: boolean;
        authRequired?: boolean;
        usedToken?: boolean;
      };

      if (!resp.ok || !data.ok) {
        setLinkStatus({ kind: "error", text: data.error || "Could not read that BandLab link." });
        return;
      }

      const importedTitle = data.title || "BandLab Project";
      const importedBpm = data.bpm ?? 120;
      const proxiedMixdown = data.audioUrl
        ? `/api/bandlab-import?audio=${encodeURIComponent(data.audioUrl)}`
        : undefined;

      // 1) Reconstruct every individual BandLab track + stem audio + FX chain when available
      let builtTracks: DawTrack[] = [];
      if (Array.isArray(data.tracks) && data.tracks.length > 0) {
        builtTracks = data.tracks.map((tr, idx) => {
          const proxiedStem = tr.audioUrl
            ? `/api/bandlab-import?audio=${encodeURIComponent(tr.audioUrl)}`
            : idx === 0
              ? proxiedMixdown
              : undefined;
          const fxChain = mapBandLabEffectsToChain(tr.effects, `bl-${idCounter.current}`);
          return {
            id: `imp-bl-${idCounter.current++}-${idx}`,
            name: tr.name || `Track ${idx + 1}`,
            kind: tr.kind || "audio",
            color: TRACK_COLORS[idx % TRACK_COLORS.length],
            volume: tr.volume ?? 0.85,
            pan: tr.pan ?? 0,
            muted: Boolean(tr.muted),
            solo: Boolean(tr.solo),
            fx: { ...DEFAULT_FX },
            fxChain,
            autoPitch: { ...DEFAULT_AUTOPITCH },
            audioUrl: proxiedStem,
            audioDataUrl: proxiedStem,
            addedBy: data.author || "@bandlab",
            clips: proxiedStem
              ? [
                  {
                    id: `imp-clip-${idCounter.current++}`,
                    name: tr.name || importedTitle,
                    startBar: tr.startBar ?? 0,
                    lengthBars: tr.lengthBars ?? 8,
                  },
                ]
              : [],
          };
        });
      }

      // 2) Otherwise reconstruct from mixdown audio + ready vocal track
      if (builtTracks.length === 0 && proxiedMixdown) {
        builtTracks = [
          {
            id: `imp-bl-${idCounter.current++}`,
            name: importedTitle,
            kind: "audio",
            color: "#a855f7",
            volume: 0.85,
            pan: 0,
            muted: false,
            solo: false,
            fx: { ...DEFAULT_FX },
            fxChain: [],
            autoPitch: { ...DEFAULT_AUTOPITCH },
            audioUrl: proxiedMixdown,
            audioDataUrl: proxiedMixdown,
            addedBy: data.author || "@bandlab",
            clips: [{ id: `imp-clip-${idCounter.current++}`, name: importedTitle, startBar: 0, lengthBars: 8 }],
          },
          {
            id: `imp-bl-vox-${idCounter.current++}`,
            name: "Voice/Audio",
            kind: "audio",
            color: "#3b82f6",
            volume: 0.85,
            pan: 0,
            muted: false,
            solo: false,
            fx: { ...DEFAULT_FX },
            fxChain: [],
            autoPitch: { ...DEFAULT_AUTOPITCH },
            addedBy: "@you",
            clips: [],
          },
        ];
      }

      if (builtTracks.length === 0) {
        setShowTutorial(true);
        setLinkStatus({
          kind: "warn",
          text: data.usedToken
            ? "BandLab rejected that session token (it may have expired). Copy a fresh refreshToken or Bearer token using the 4-step guide below."
            : "BandLab requires your BandLab Session Token to read multi-track revisions & private projects. Follow the 15-second guide below to paste it once — no stem uploads needed!",
        });
        return;
      }

      onImportComplete({
        projectName: importedTitle,
        bpm: importedBpm,
        tracks: builtTracks,
      });
      resetAndClose();
    } catch {
      setLinkStatus({ kind: "error", text: "Network error while fetching BandLab link." });
    } finally {
      setLinkBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-2xl border border-[#322059] bg-gradient-to-b from-[#170c30] to-[#0b0616] p-5 text-white shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#c084fc]" />
              Copy BandLab Project to YartLab
            </h2>
            <p className="mt-0.5 text-xs text-[#b6a6d9]">
              Reconstructs your real BandLab tracks, raw vocals, beat, FX chain, BPM &amp; key directly — zero stem uploads.
            </p>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            aria-label="Close import modal"
            className="rounded-lg p-1 text-[#9b89c4] hover:bg-[#241645] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleImportProjectLink} className="mt-4 space-y-3">
          {/* 1. BandLab Project URL */}
          <div className="rounded-xl border border-[#3a2663] bg-[#120926] p-3.5 space-y-2">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[#e9d5ff]">
              <Link2 className="h-3.5 w-3.5 text-[#a855f7]" />
              1. BandLab Project / Track Link
            </label>
            <input
              type="url"
              required
              value={projectUrl}
              onChange={(e) => setProjectUrl(e.target.value)}
              placeholder="https://www.bandlab.com/track/...?revId=..."
              className="w-full h-10 rounded-lg border border-[#322059] bg-[#0a0614] px-3 text-xs text-white placeholder:text-[#7a68a6] focus:border-[#a855f7] focus:outline-none"
            />
          </div>

          {/* 2. BandLab Session Token (required by BandLab for full multi-track / private projects) */}
          <div className="rounded-xl border border-[#3a2663] bg-[#120926] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-[#e9d5ff]">
                <KeyRound className="h-3.5 w-3.5 text-[#a855f7]" />
                2. BandLab Session Token (unlocks all tracks &amp; private projects)
              </label>
              {bandlabToken.trim() && (
                <button
                  type="button"
                  onClick={() => handleTokenChange("")}
                  className="text-[11px] text-rose-300 hover:text-rose-200 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <input
              type="password"
              value={bandlabToken}
              onChange={(e) => handleTokenChange(e.target.value)}
              placeholder="Paste refreshToken or Bearer eyJ... (saved for this browser tab only)"
              className="w-full h-10 rounded-lg border border-[#322059] bg-[#0a0614] px-3 text-xs text-white placeholder:text-[#7a68a6] focus:border-[#a855f7] focus:outline-none"
            />
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-300/85">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              <span>Never saved to our servers — kept only in your browser tab so you can copy all your songs in 1 click.</span>
            </div>
          </div>

          {/* Built-in 4-Step Tutorial */}
          <div className="rounded-xl border border-white/10 bg-[#0e081c] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowTutorial((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-[#d8b4fe] hover:bg-white/5 transition cursor-pointer"
            >
              <span className="flex items-center gap-1.5">
                <BookOpen className="h-3.5 w-3.5 text-[#a855f7]" />
                How to get your BandLab Session Token (15-second tutorial)
              </span>
              {showTutorial ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>

            {showTutorial && (
              <ol className="border-t border-white/10 px-4 py-3 space-y-2 text-xs text-[#c9bce8] list-decimal list-inside leading-relaxed">
                <li>
                  Open your project on <strong className="text-white">bandlab.com</strong> while logged in, and copy its URL from the address bar (it has <code className="rounded bg-white/10 px-1 py-0.5 text-[11px] text-[#e9d5ff]">?revId=...</code>).
                </li>
                <li>
                  Press <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono text-white">F12</kbd> (Windows) or <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono text-white">Cmd + Option + I</kbd> (Mac) to open DevTools.
                </li>
                <li>
                  Click the <strong className="text-white">Application</strong> tab (Chrome/Edge) → <strong className="text-white">Cookies</strong> → <strong className="text-white">https://www.bandlab.com</strong> → click <code className="rounded bg-white/10 px-1 py-0.5 text-[11px] text-[#e9d5ff]">refreshToken</code> and copy its Value.
                  <span className="block text-[11px] text-white/55 mt-0.5 ml-4">
                    (Or open the <strong>Network</strong> tab → click any <code>api/v1.3</code> request → copy <code>Authorization: Bearer eyJ...</code>)
                  </span>
                </li>
                <li>
                  Paste both above and click <strong className="text-white">Reconstruct Project</strong> — YartLab pulls every track, vocal take, beat, and FX automatically!
                </li>
              </ol>
            )}
          </div>

          {linkStatus && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                linkStatus.kind === "error"
                  ? "border-rose-500/40 bg-rose-950/40 text-rose-200"
                  : linkStatus.kind === "warn"
                    ? "border-amber-500/40 bg-amber-950/35 text-amber-200"
                    : "border-purple-500/40 bg-purple-950/40 text-purple-200"
              }`}
            >
              {linkStatus.text}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={resetAndClose}
              className="h-9 rounded-full border border-[#322059] px-4 text-xs font-medium text-[#c9bce8] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={linkBusy || !projectUrl.trim()}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] px-5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-45 cursor-pointer"
            >
              {linkBusy ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Reconstructing…
                </>
              ) : (
                "Reconstruct Project"
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

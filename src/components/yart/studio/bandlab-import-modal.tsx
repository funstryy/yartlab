"use client";

import React, { useRef, useState } from "react";
import { X, Link2, Loader2, Sparkles, CheckCircle2 } from "lucide-react";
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

function mapBandLabEffectsToChain(
  effects: Array<{ slug: string; params: Record<string, number>; bypass?: boolean }>,
  prefix: string,
): FxModuleInstance[] {
  if (!effects || effects.length === 0) return [];
  const rawNames = effects.map((e) => e.slug).join(", ");
  const parsed = parseBandLabPresetInput(rawNames);
  if (!parsed || parsed.preset.modules.length === 0) return [];
  const allPl = getAllFxPlugins();
  return parsed.preset.modules
    .map((m, idx) => {
      const def = allPl.find((p) => p.id === m.pluginId);
      const srcFx = effects[idx];
      return def
        ? {
            ...createModuleInstance(def, `${prefix}-fx-${idx}`, m.params),
            enabled: srcFx ? !srcFx.bypass : m.enabled,
          }
        : null;
    })
    .filter((x): x is FxModuleInstance => x !== null);
}

export function BandLabImportModal({ open, onClose, onImportComplete }: BandLabImportModalProps) {
  const [projectUrl, setProjectUrl] = useState("");
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkStatus, setLinkStatus] = useState<{ kind: "info" | "warn" | "error"; text: string } | null>(null);
  const idCounter = useRef(1);

  if (!open) return null;

  const resetAndClose = () => {
    setProjectUrl("");
    setLinkStatus(null);
    onClose();
  };

  const handleImportProjectLink = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = projectUrl.trim();
    if (!raw) return;
    setLinkBusy(true);
    setLinkStatus({
      kind: "info",
      text: "Reconstructing your BandLab project — pulling tracks, audio, FX, BPM & key…",
    });

    try {
      const resp = await fetch("/api/bandlab-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: raw, mode: "project" }),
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
      if (builtTracks.length === 0) {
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
            clips: proxiedMixdown
              ? [{ id: `imp-clip-${idCounter.current++}`, name: importedTitle, startBar: 0, lengthBars: 8 }]
              : [],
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

      const hasAnyAudio = builtTracks.some((t) => Boolean(t.audioDataUrl));
      if (!hasAnyAudio && data.isPrivate) {
        setLinkStatus({
          kind: "warn",
          text: `"${importedTitle}" is locked as Private on BandLab. Click "Share privately" on BandLab (or set it to Unlisted/Public) and paste that link here so YartLab can reconstruct your tracks automatically.`,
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
      <div className="w-full max-w-lg rounded-2xl border border-[#322059] bg-gradient-to-b from-[#170c30] to-[#0b0616] p-5 text-white shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#c084fc]" />
              Copy BandLab Project to YartLab
            </h2>
            <p className="mt-0.5 text-xs text-[#b6a6d9]">
              Paste your BandLab link — YartLab automatically reconstructs the tracks, audio, FX, BPM, and key. No stem uploads needed.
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
          <div className="rounded-xl border border-[#3a2663] bg-[#120926] p-4 space-y-2.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[#e9d5ff]">
              <Link2 className="h-3.5 w-3.5 text-[#a855f7]" />
              BandLab Project / Track Link
            </label>
            <div className="flex items-center gap-2">
              <input
                type="url"
                required
                value={projectUrl}
                onChange={(e) => setProjectUrl(e.target.value)}
                placeholder="https://www.bandlab.com/track/...?revId=...&sharedKey=..."
                className="flex-1 h-10 rounded-lg border border-[#322059] bg-[#0a0614] px-3 text-xs text-white placeholder:text-[#7a68a6] focus:border-[#a855f7] focus:outline-none"
              />
              <button
                type="submit"
                disabled={linkBusy || !projectUrl.trim()}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#7c3aed] to-[#a855f7] px-4 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-45 cursor-pointer shrink-0"
              >
                {linkBusy ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Reconstructing…
                  </>
                ) : (
                  "Reconstruct"
                )}
              </button>
            </div>
            <div className="flex items-start gap-1.5 text-[11px] text-[#9b89c4]">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                For private BandLab projects, click <strong className="text-white/90">Share privately</strong> on BandLab and paste that link so YartLab can pull all your tracks directly.
              </span>
            </div>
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

          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={resetAndClose}
              className="h-9 rounded-full border border-[#322059] px-4 text-xs font-medium text-[#c9bce8] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

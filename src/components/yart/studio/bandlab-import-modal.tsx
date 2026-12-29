"use client";

import React, { useRef, useState } from "react";
import {
  X,
  Upload,
  CheckCircle2,
  AlertCircle,
  FileAudio,
  Link2,
  ChevronDown,
  ChevronRight,
  Loader2,
} from "lucide-react";
import { DEFAULT_FX, type DawTrack, type TrackKind } from "@/lib/projects-store";
import {
  DEFAULT_AUTOPITCH,
  parseBandLabPresetInput,
  getAllFxPlugins,
  createModuleInstance,
  type FxModuleInstance,
} from "@/lib/plugins-and-presets";

interface ImportedReportItem {
  fileName: string;
  trackName: string;
  status: "imported" | "skipped";
  detail: string;
}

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

function cleanStemName(filename: string): string {
  return (
    filename
      .replace(/\.[^.]+$/, "")
      .replace(/^\d+[_-\s]+/, "")
      .replace(/[_-]+/g, " ")
      .trim()
      .slice(0, 36) || "Imported Track"
  );
}

function detectBpmFromName(name: string): number | undefined {
  const m = name.match(/\b(6\d|7\d|8\d|9\d|1\d\d|200)\s*bpm\b/i);
  if (!m) return undefined;
  const val = Number(m[1]);
  return val >= 50 && val <= 220 ? val : undefined;
}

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
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [projectUrl, setProjectUrl] = useState("");
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkStatus, setLinkStatus] = useState<{ kind: "info" | "warn" | "error"; text: string } | null>(null);
  const [showManualStems, setShowManualStems] = useState(false);
  const [projectTitle, setProjectTitle] = useState("");
  const [report, setReport] = useState<ImportedReportItem[]>([]);
  const [pendingTracks, setPendingTracks] = useState<DawTrack[]>([]);
  const [detectedBpm, setDetectedBpm] = useState<number | undefined>(undefined);
  const idCounter = useRef(1);

  if (!open) return null;

  const resetAndClose = () => {
    setPendingTracks([]);
    setReport([]);
    setProjectTitle("");
    setProjectUrl("");
    setLinkStatus(null);
    setShowManualStems(false);
    onClose();
  };

  const handleImportProjectLink = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const raw = projectUrl.trim();
    if (!raw) return;
    setLinkBusy(true);
    setLinkStatus({ kind: "info", text: "Pulling tracks, BPM, and audio directly from BandLab..." });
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

      // 1) Rebuild multi-track BandLab revision if BandLab API returned individual tracks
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

      // 2) Otherwise build from mixdown audio + ready vocal track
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

      // If we got audio or tracks directly from BandLab, import immediately in 1 click!
      if (hasAnyAudio || !data.isPrivate) {
        onImportComplete({
          projectName: importedTitle,
          bpm: importedBpm,
          tracks: builtTracks,
        });
        resetAndClose();
        return;
      }

      // BandLab returned 401/403 because the track is marked Private on BandLab's servers
      setProjectTitle(importedTitle);
      setDetectedBpm(importedBpm);
      setPendingTracks(builtTracks);
      setLinkStatus({
        kind: "warn",
        text: `"${importedTitle}" is set to Private on BandLab, so BandLab blocked automatic audio download. Switch it to Unlisted/Public on BandLab and click Import again to pull the audio automatically — or click "Open in Studio" below.`,
      });
    } catch {
      setLinkStatus({ kind: "error", text: "Network error while fetching BandLab link." });
    } finally {
      setLinkBusy(false);
    }
  };

  const processFiles = (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    const newTracks: DawTrack[] = [];
    const newReport: ImportedReportItem[] = [];
    let foundBpm = detectedBpm;

    files.forEach((file, idx) => {
      const lower = file.name.toLowerCase();
      const isAudio = /\.(wav|mp3|m4a|ogg|flac|aac|webm)$/.test(lower);
      const isMidi = /\.(mid|midi)$/.test(lower);

      if (!isAudio && !isMidi) {
        newReport.push({
          fileName: file.name,
          trackName: "—",
          status: "skipped",
          detail: "Unsupported file type (use WAV, MP3, M4A, OGG, or MIDI)",
        });
        return;
      }

      const trackName = cleanStemName(file.name);
      const bpmGuess = detectBpmFromName(file.name);
      if (bpmGuess && !foundBpm) foundBpm = bpmGuess;

      const color = TRACK_COLORS[(pendingTracks.length + idx) % TRACK_COLORS.length];
      const objectUrl = isAudio ? URL.createObjectURL(file) : undefined;
      const isVocal = /voice|vocal|vox|mic|adlib/i.test(trackName);

      newTracks.push({
        id: `imp-trk-${idCounter.current++}-${idx}`,
        name: trackName,
        kind: isMidi ? "synth" : "audio",
        color,
        volume: 0.85,
        pan: 0,
        muted: false,
        solo: false,
        fx: { ...DEFAULT_FX },
        fxChain: [],
        autoPitch: isVocal ? { ...DEFAULT_AUTOPITCH, enabled: true } : undefined,
        audioUrl: objectUrl,
        audioDataUrl: objectUrl,
        addedBy: "@import",
        clips: [
          {
            id: `imp-clip-${idCounter.current++}`,
            name: trackName,
            startBar: 0,
            lengthBars: 8,
          },
        ],
      });

      newReport.push({
        fileName: file.name,
        trackName,
        status: "imported",
        detail: isMidi ? "MIDI track loaded" : "Audio stem loaded",
      });
    });

    setDetectedBpm(foundBpm);
    setPendingTracks((prev) => [...prev, ...newTracks]);
    setReport((prev) => [...prev, ...newReport]);
  };

  const handleConfirm = () => {
    if (pendingTracks.length === 0) return;
    onImportComplete({
      projectName: projectTitle.trim() || undefined,
      bpm: detectedBpm,
      tracks: pendingTracks,
    });
    resetAndClose();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-[#322059] bg-gradient-to-b from-[#170c30] to-[#0b0616] p-5 text-white shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Copy BandLab Project to YartLab</h2>
            <p className="mt-0.5 text-xs text-[#b6a6d9]">
              Paste any BandLab project or track link — YartLab pulls the audio, tracks, BPM, and key automatically.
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

        {/* PRIMARY 1-CLICK BANDLAB LINK IMPORT */}
        <form onSubmit={handleImportProjectLink} className="mt-4 space-y-3">
          <div className="rounded-xl border border-[#3a2663] bg-[#120926] p-4 space-y-2.5">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-[#e9d5ff]">
              <Link2 className="h-3.5 w-3.5 text-[#a855f7]" />
              BandLab Project / Track Link
            </label>
            <div className="flex items-center gap-2">
              <input
                type="url"
                value={projectUrl}
                onChange={(e) => setProjectUrl(e.target.value)}
                placeholder="https://www.bandlab.com/track/...?revId=..."
                className="flex-1 h-10 rounded-lg border border-[#322059] bg-[#0a0614] px-3 text-xs text-white placeholder:text-[#7a68a6] focus:border-[#a855f7] focus:outline-none"
              />
              <button
                type="submit"
                disabled={linkBusy || !projectUrl.trim()}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#7c3aed] to-[#a855f7] px-4 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-45 cursor-pointer shrink-0"
              >
                {linkBusy ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" /> Importing…
                  </>
                ) : (
                  "Import Project"
                )}
              </button>
            </div>
            <p className="text-[11px] text-[#9b89c4]">
              Works with public &amp; unlisted links (`bandlab.com/track/...`, `bandlab.com/post/...`, `bnd.lc/...`). No stem upload needed.
            </p>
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
        </form>

        {/* COLLAPSIBLE OPTIONAL LOCAL STEMS FALLBACK */}
        <div className="mt-4 border-t border-white/10 pt-3">
          <button
            type="button"
            onClick={() => setShowManualStems((v) => !v)}
            className="flex items-center gap-1.5 text-xs font-medium text-[#9b89c4] hover:text-white transition cursor-pointer"
          >
            {showManualStems ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            Optional: Upload local audio/MIDI files instead
          </button>

          {showManualStems && (
            <div className="mt-3 space-y-3">
              <input
                type="text"
                value={projectTitle}
                onChange={(e) => setProjectTitle(e.target.value)}
                placeholder="Project name (optional)"
                className="h-9 w-full rounded-lg border border-[#322059] bg-[#0e081c] px-3 text-xs text-white placeholder:text-[#7c6ba3] focus:border-[#a855f7] focus:outline-none"
              />
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  processFiles(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-5 text-center transition cursor-pointer ${
                  dragging
                    ? "border-[#a855f7] bg-purple-500/15"
                    : "border-[#36245e] bg-[#100822] hover:border-[#7c3aed]"
                }`}
              >
                <Upload className="h-5 w-5 text-[#a855f7]" />
                <div className="mt-1.5 text-xs font-semibold text-white">
                  Drop WAV, MP3, M4A, or MIDI files here
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".wav,.mp3,.m4a,.ogg,.flac,.aac,.webm,.mid,.midi"
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) processFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </div>

              {report.length > 0 && (
                <div className="max-h-36 overflow-y-auto rounded-xl border border-[#2a1c47] bg-[#0e071d] p-2.5 space-y-1.5">
                  {report.map((item, i) => (
                    <div
                      key={`${item.fileName}-${i}`}
                      className="flex items-center justify-between gap-2 rounded-lg bg-[#160d2c] px-2.5 py-1.5 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {item.status === "imported" ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <AlertCircle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                        )}
                        <FileAudio className="h-3.5 w-3.5 text-[#a855f7] shrink-0" />
                        <span className="truncate font-medium text-white">{item.trackName}</span>
                      </div>
                      <span className="text-[10px] text-[#a493c9] shrink-0">{item.detail}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={resetAndClose}
            className="h-9 rounded-full border border-[#322059] px-4 text-xs font-medium text-[#c9bce8] hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          {pendingTracks.length > 0 && (
            <button
              type="button"
              onClick={handleConfirm}
              className="h-9 rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] px-5 text-xs font-semibold text-white hover:brightness-110 cursor-pointer"
            >
              Open {pendingTracks.length} Tracks in Studio
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

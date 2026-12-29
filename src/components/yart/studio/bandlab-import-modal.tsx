"use client";

import React, { useRef, useState } from "react";
import { X, Upload, CheckCircle2, AlertCircle, FileAudio, Sparkles } from "lucide-react";
import { DEFAULT_FX, type DawTrack } from "@/lib/projects-store";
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
  return filename
    .replace(/\.[^.]+$/, "")
    .replace(/^\d+[_-\s]+/, "")
    .replace(/[_-]+/g, " ")
    .trim()
    .slice(0, 36) || "Imported Track";
}

function detectBpmFromName(name: string): number | undefined {
  const m = name.match(/\b(6\d|7\d|8\d|9\d|1\d\d|200)\s*bpm\b/i);
  if (!m) return undefined;
  const val = Number(m[1]);
  return val >= 50 && val <= 220 ? val : undefined;
}

export function BandLabImportModal({ open, onClose, onImportComplete }: BandLabImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [projectUrl, setProjectUrl] = useState("");
  const [linkBusy, setLinkBusy] = useState(false);
  const [linkStatus, setLinkStatus] = useState<string | null>(null);
  const [projectTitle, setProjectTitle] = useState("");
  const [presetText, setPresetText] = useState("");
  const [report, setReport] = useState<ImportedReportItem[]>([]);
  const [pendingTracks, setPendingTracks] = useState<DawTrack[]>([]);
  const [detectedBpm, setDetectedBpm] = useState<number | undefined>(undefined);
  const idCounter = useRef(1);

  if (!open) return null;

  const handleImportProjectLink = async () => {
    const raw = projectUrl.trim();
    if (!raw) return;
    setLinkBusy(true);
    setLinkStatus("Fetching BandLab project link...");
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
        isPrivate?: boolean;
      };
      if (!resp.ok || !data.ok) {
        setLinkStatus(data.error || "Could not read that BandLab link.");
        return;
      }

      const importedTitle = data.title || "BandLab Project";
      const importedBpm = data.bpm ?? 120;
      const proxiedAudio = data.audioUrl ? `/api/bandlab-import?audio=${encodeURIComponent(data.audioUrl)}` : undefined;

      const importedTrack: DawTrack = {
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
        audioDataUrl: proxiedAudio,
        addedBy: data.author || "@bandlab",
        clips: proxiedAudio
          ? [{ id: `imp-clip-${idCounter.current++}`, name: importedTitle, startBar: 0, lengthBars: 8 }]
          : [],
      };

      const vocalTrack: DawTrack = {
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
      };

      setProjectTitle(importedTitle);
      setDetectedBpm(importedBpm);

      if (data.isPrivate && !proxiedAudio) {
        setPendingTracks((prev) => [...prev, importedTrack, vocalTrack]);
        setReport((prev) => [
          ...prev,
          {
            fileName: importedTitle,
            trackName: importedTitle,
            status: "imported",
            detail: `Private BandLab link (${importedBpm} BPM) — project shell ready; drop stems below or click Import to open.`,
          },
        ]);
        setLinkStatus(`Loaded "${importedTitle}" (${importedBpm} BPM). Private BandLab audio requires dropping exported stems below.`);
      } else {
        onImportComplete({
          projectName: importedTitle,
          bpm: importedBpm,
          tracks: [importedTrack, vocalTrack],
        });
        setProjectUrl("");
        setLinkStatus(null);
        onClose();
      }
    } catch {
      setLinkStatus("Network error while fetching BandLab link.");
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

    let presetModules: FxModuleInstance[] = [];
    let presetName: string | undefined;
    if (presetText.trim()) {
      const parsed = parseBandLabPresetInput(presetText.trim());
      if (parsed && parsed.preset.modules.length > 0) {
        const allPl = getAllFxPlugins();
        presetModules = parsed.preset.modules
          .map((m) => {
            const def = allPl.find((p) => p.id === m.pluginId);
            return def ? { ...createModuleInstance(def, `imp-fx-${idCounter.current++}`, m.params), enabled: m.enabled } : null;
          })
          .filter((x): x is FxModuleInstance => x !== null);
        presetName = parsed.preset.name;
      }
    }

    files.forEach((file, idx) => {
      const lower = file.name.toLowerCase();
      const isAudio = /\.(wav|mp3|m4a|ogg|flac|aac|webm)$/.test(lower);
      const isMidi = /\.(mid|midi)$/.test(lower);

      if (!isAudio && !isMidi) {
        newReport.push({
          fileName: file.name,
          trackName: "—",
          status: "skipped",
          detail: "Unsupported file type (use WAV, MP3, M4A, OGG, or MIDI stems)",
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
        fxChain: isVocal && presetModules.length > 0 ? presetModules : [],
        activePresetName: isVocal && presetName ? presetName : undefined,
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
        midiNotes: isMidi
          ? [
              { step: 0, midi: 60 },
              { step: 4, midi: 64 },
              { step: 8, midi: 67 },
              { step: 12, midi: 72 },
            ]
          : undefined,
      });

      newReport.push({
        fileName: file.name,
        trackName,
        status: "imported",
        detail: isMidi ? "MIDI track rebuilt" : `Audio stem loaded${isVocal && presetName ? ` + "${presetName}" FX` : ""}`,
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
    setPendingTracks([]);
    setReport([]);
    setProjectTitle("");
    setPresetText("");
    setProjectUrl("");
    setLinkStatus(null);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-[#322059] bg-gradient-to-b from-[#170c30] to-[#0b0616] p-5 text-white shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Import BandLab Project to YartLab</h2>
            <p className="mt-0.5 text-xs text-[#b6a6d9]">
              Paste any BandLab project/track link below, or drop exported WAV/M4A stems.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="rounded-lg p-1 text-[#9b89c4] hover:bg-[#241645] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* PASTE BANDLAB PROJECT LINK */}
        <div className="mt-4 rounded-xl border border-[#3a2663] bg-[#120926] p-3.5 space-y-2">
          <label className="block text-[11px] font-semibold text-[#e9d5ff]">
            Paste BandLab Project / Track Link
          </label>
          <div className="flex items-center gap-2">
            <input
              type="url"
              value={projectUrl}
              onChange={(e) => setProjectUrl(e.target.value)}
              placeholder="https://www.bandlab.com/track/... or /studio?id=..."
              className="flex-1 h-9 rounded-lg border border-[#322059] bg-[#0a0614] px-3 text-xs text-white placeholder:text-[#7a68a6] focus:border-[#a855f7] focus:outline-none"
            />
            <button
              type="button"
              disabled={linkBusy || !projectUrl.trim()}
              onClick={handleImportProjectLink}
              className="h-9 rounded-lg bg-gradient-to-r from-[#7c3aed] to-[#a855f7] px-3.5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-45 cursor-pointer shrink-0"
            >
              {linkBusy ? "Importing..." : "Import Link"}
            </button>
          </div>
          {linkStatus && <div className="text-[11px] text-[#c084fc]">{linkStatus}</div>}
        </div>

        <div className="mt-4 space-y-3">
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
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-6 text-center transition cursor-pointer ${
              dragging
                ? "border-[#a855f7] bg-purple-500/15"
                : "border-[#36245e] bg-[#100822] hover:border-[#7c3aed]"
            }`}
          >
            <Upload className="h-6 w-6 text-[#a855f7]" />
            <div className="mt-2 text-xs font-semibold text-white">
              Drop BandLab stems or MIDI files here, or click to browse
            </div>
            <div className="mt-1 text-[11px] text-[#9b89c4]">
              Supports WAV, M4A, MP3, OGG, FLAC, and MID — select multiple stems at once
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

          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-[#c9bce8] mb-1">
              <Sparkles className="h-3.5 w-3.5 text-[#a855f7]" />
              Optional: carry over a BandLab vocal FX preset (paste preset link or chain text)
            </label>
            <input
              type="text"
              value={presetText}
              onChange={(e) => setPresetText(e.target.value)}
              placeholder="e.g. Noise Gate, Graphic EQ, FBK Compressor, DeEsser, Studio Reverb"
              className="h-9 w-full rounded-lg border border-[#322059] bg-[#0e081c] px-3 text-xs text-white placeholder:text-[#7c6ba3] focus:border-[#a855f7] focus:outline-none"
            />
          </div>

          {report.length > 0 && (
            <div className="max-h-40 overflow-y-auto rounded-xl border border-[#2a1c47] bg-[#0e071d] p-2.5 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-[#9b89c4] px-1">
                <span>Import Report ({pendingTracks.length} ready)</span>
                {detectedBpm && <span className="text-[#c084fc]">Detected {detectedBpm} BPM</span>}
              </div>
              {report.map((item, i) => (
                <div key={`${item.fileName}-${i}`} className="flex items-center justify-between gap-2 rounded-lg bg-[#160d2c] px-2.5 py-1.5 text-xs">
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

        <div className="mt-4 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-9 rounded-full border border-[#322059] px-4 text-xs font-medium text-[#c9bce8] hover:text-white cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={pendingTracks.length === 0}
            onClick={handleConfirm}
            className="h-9 rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] px-5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-45 cursor-pointer"
          >
            Open {pendingTracks.length > 0 ? `${pendingTracks.length} Tracks ` : ""}in Studio
          </button>
        </div>
      </div>
    </div>
  );
}

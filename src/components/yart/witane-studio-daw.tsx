/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AudioLines,
  CloudUpload,
  Copy,
  Disc3,
  Download,
  FileAudio,
  Grid2x2,
  Keyboard,
  Layers,
  Mic,
  Music,
  Pause,
  Piano,
  Play,
  Plus,
  Redo2,
  Repeat,
  Save,
  Scissors,
  Settings,
  SkipBack,
  Sliders,
  Sparkles,
  Square,
  StickyNote,
  Trash2,
  Undo2,
  Users,
  Volume2,
  X,
} from "lucide-react";
import { yartAudio, MASTERING_PRESETS } from "@/lib/audio-engine";
import { loadAudioBlob, saveAudioBlob } from "@/lib/audio-storage";
import {
  DEFAULT_FX,
  fetchCloudProjectById,
  loadSavedProjects,
  saveProjectToStore,
  syncProjectToCloud,
  type DawTrack,
  type DrumRows,
  type SavedProject,
  type TimelineClip,
  type TrackKind,
} from "@/lib/projects-store";
import {
  DEFAULT_AUTOPITCH,
  createModuleInstance,
  getAllFxPlugins,
  type FxModuleInstance,
} from "@/lib/plugins-and-presets";
import {
  DEFAULT_WITANE_PREFS,
  loadWitanePrefs,
  type WitanePrefs,
} from "@/lib/witane-theme";
import {
  WitaneSettingsMenu,
  WitaneSettingsModalHost,
  applyWitaneThemeToDom,
  type SettingsModalKind,
} from "@/components/yart/witane-settings-modals";
import { BandLabImportModal } from "@/components/yart/studio/bandlab-import-modal";
import { InviteCollaboratorsModal } from "@/components/yart/invite-collaborators-modal";

type DockTab = "intune" | "instrument" | "drums" | "sampler" | "fx" | "clip" | "mixer" | "mastering";
type TopMenu = null | "file" | "edit" | "track" | "tools";

const TOTAL_BARS = 128;
const TRACK_COLORS = ["#1FD8EE", "#F59E0B", "#F97316", "#C084FC", "#22C55E", "#EC4899", "#38BDF8"];
const KEYS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const SCALES = ["Minor", "Major", "Chromatic", "Pentatonic"];

function computeBufferPeaks(buffer: AudioBuffer, bars = 160): number[] {
  const ch = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(ch.length / bars));
  const out: number[] = [];
  for (let i = 0; i < bars; i++) {
    const start = i * blockSize;
    let peak = 0;
    for (let j = 0; j < blockSize && start + j < ch.length; j += Math.max(1, Math.floor(blockSize / 32))) {
      const v = Math.abs(ch[start + j]);
      if (v > peak) peak = v;
    }
    out.push(Math.min(1, Math.max(0.06, peak)));
  }
  return out;
}

const MASTERING_CARDS: Array<{
  id: string;
  engineId: string;
  name: string;
  desc: string;
}> = [
  { id: "even", engineId: "universal", name: "Even", desc: "Balanced and transparent. A safe start for anything." },
  { id: "blaze", engineId: "fire", name: "Blaze", desc: "Loud and forward with a hot top end." },
  { id: "glass", engineId: "clarity", name: "Glass", desc: "Clear, airy and detailed." },
  { id: "reel", engineId: "tape", name: "Reel", desc: "Tape warmth with rounded peaks." },
  { id: "natural", engineId: "universal", name: "Natural", desc: "Barely there. Keeps your dynamics." },
  { id: "screen", engineId: "clarity", name: "Screen", desc: "Deep, wide and dramatic." },
  { id: "orbit", engineId: "tape", name: "Orbit", desc: "Extra stereo space." },
  { id: "knuckle", engineId: "fire", name: "Knuckle", desc: "Hard-hitting lows and snappy drums." },
];

const DRUM_LANES: Array<{ key: keyof DrumRows; label: string; kbd: string; inst: "kick" | "snare" | "hihat" | "openhat" | "clap" | "perc" }> = [
  { key: "openhat", label: "Open hat", kbd: "K", inst: "openhat" },
  { key: "hihat", label: "Closed hat", kbd: "J", inst: "hihat" },
  { key: "perc", label: "Cowbell", kbd: "E", inst: "perc" },
  { key: "clap", label: "Clap", kbd: "I", inst: "clap" },
  { key: "snare", label: "Snare", kbd: "F", inst: "snare" },
  { key: "kick", label: "Kick", kbd: "A", inst: "kick" },
];

const KEYBOARD_NOTES: Array<{ midi: number; label: string; black: boolean; kbd?: string }> = [
  { midi: 48, label: "C3", black: false, kbd: "A" },
  { midi: 49, label: "C#", black: true, kbd: "W" },
  { midi: 50, label: "D", black: false, kbd: "S" },
  { midi: 51, label: "D#", black: true, kbd: "E" },
  { midi: 52, label: "E", black: false, kbd: "D" },
  { midi: 53, label: "F", black: false, kbd: "F" },
  { midi: 54, label: "F#", black: true, kbd: "T" },
  { midi: 55, label: "G", black: false, kbd: "G" },
  { midi: 56, label: "G#", black: true, kbd: "Y" },
  { midi: 57, label: "A", black: false, kbd: "H" },
  { midi: 58, label: "A#", black: true, kbd: "U" },
  { midi: 59, label: "B", black: false, kbd: "J" },
  { midi: 60, label: "C4", black: false, kbd: "K" },
  { midi: 61, label: "C#", black: true, kbd: "O" },
  { midi: 62, label: "D", black: false, kbd: "L" },
  { midi: 63, label: "D#", black: true, kbd: "P" },
  { midi: 64, label: "E", black: false, kbd: ";" },
  { midi: 65, label: "F", black: false },
  { midi: 66, label: "F#", black: true },
  { midi: 67, label: "G", black: false },
  { midi: 68, label: "G#", black: true },
  { midi: 69, label: "A", black: false },
  { midi: 70, label: "A#", black: true },
  { midi: 71, label: "B", black: false },
  { midi: 72, label: "C5", black: false },
];

const KEY_TO_MIDI: Record<string, number> = Object.fromEntries(
  KEYBOARD_NOTES.filter((n) => n.kbd).map((n) => [n.kbd!.toLowerCase(), n.midi]),
);

function emptyDrumPattern(): DrumRows {
  return {
    kick: Array(16).fill(false),
    snare: Array(16).fill(false),
    hihat: Array(16).fill(false),
    openhat: Array(16).fill(false),
    clap: Array(16).fill(false),
    perc: Array(16).fill(false),
  };
}

function starterDrumPattern(style: "trap" | "boombap" | "house"): DrumRows {
  const p = emptyDrumPattern();
  if (style === "trap") {
    [0, 6, 10].forEach((i) => (p.kick[i] = true));
    [4, 12].forEach((i) => (p.clap[i] = true));
    [0, 2, 4, 6, 8, 9, 10, 12, 14, 15].forEach((i) => (p.hihat[i] = true));
    p.openhat[14] = true;
  } else if (style === "boombap") {
    [0, 7, 10].forEach((i) => (p.kick[i] = true));
    [4, 12].forEach((i) => (p.snare[i] = true));
    [0, 2, 4, 6, 8, 10, 12, 14].forEach((i) => (p.hihat[i] = true));
  } else {
    [0, 4, 8, 12].forEach((i) => (p.kick[i] = true));
    [4, 12].forEach((i) => (p.clap[i] = true));
    [2, 6, 10, 14].forEach((i) => (p.openhat[i] = true));
  }
  return p;
}

function createTrack(kind: TrackKind, index: number, customName?: string): DawTrack {
  const defaultName =
    customName ||
    (kind === "audio"
      ? `Voice ${index + 1}`
      : kind === "drums"
        ? `Drum Machine`
        : kind === "sampler"
          ? `Sampler`
          : kind === "bass"
            ? `808 Bass`
            : kind === "guitar"
              ? `Guitar`
              : `Studio Piano`);
  return {
    id: `trk-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    name: defaultName,
    kind,
    color: TRACK_COLORS[index % TRACK_COLORS.length],
    volume: 0.85,
    pan: 0,
    muted: false,
    solo: false,
    fx: { ...DEFAULT_FX },
    fxChain: [],
    autoPitch: { ...DEFAULT_AUTOPITCH },
    drumPattern: kind === "drums" ? starterDrumPattern("trap") : undefined,
    clips:
      kind === "drums"
        ? [{ id: `clip-${Date.now()}-${index}`, name: "Pattern A", startBar: 0, lengthBars: 4 }]
        : [],
  };
}

function formatPosition(barFloat: number, bpm: number): { barsBeats: string; clock: string } {
  const safeBar = Math.max(0, barFloat);
  const barNum = Math.floor(safeBar) + 1;
  const beatFloat = (safeBar - Math.floor(safeBar)) * 4;
  const beatNum = Math.floor(beatFloat) + 1;
  const subNum = Math.floor((beatFloat - Math.floor(beatFloat)) * 4) + 1;

  const totalSec = (safeBar * 4 * 60) / Math.max(40, bpm);
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const ms = Math.floor((totalSec - Math.floor(totalSec)) * 1000);
  return {
    barsBeats: `${barNum}.${beatNum}.${subNum}`,
    clock: `${mins}:${String(secs).padStart(2, "0")}.${String(ms).padStart(3, "0")}`,
  };
}

function gainToDbLabel(vol: number): string {
  if (vol <= 0.001) return "-inf";
  const db = 20 * Math.log10(vol / 0.85);
  return `${db >= 0 ? "+" : ""}${db.toFixed(0)} dB`;
}

export function WitaneStudioDaw() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [prefs, setPrefs] = useState<WitanePrefs>(DEFAULT_WITANE_PREFS);
  const [projectId, setProjectId] = useState<string>(() => `proj-${Date.now()}`);
  const [projectName, setProjectName] = useState("New project");
  const [lastSavedLabel, setLastSavedLabel] = useState("Never");
  const [bpm, setBpm] = useState(120);
  const [musicalKey, setMusicalKey] = useState("C Minor");
  const [collabCode, setCollabCode] = useState("YART-LIVE");
  const [tracks, setTracks] = useState<DawTrack[]>(() => [createTrack("audio", 0, "Voice 1")]);
  const [selectedTrackId, setSelectedTrackId] = useState<string>("");
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [dockTab, setDockTab] = useState<DockTab>("intune");
  const [mobileSection, setMobileSection] = useState<"tracks" | "mastering" | "settings">("tracks");

  // Transport state
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [loopBars] = useState(8);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [masterVol, setMasterVol] = useState(0.85);
  const [playheadBar, setPlayheadBar] = useState(0);
  const [zoomBarWidth, setZoomBarWidth] = useState(76);
  const [snapEnabled, setSnapEnabled] = useState(true);

  // Mastering state
  const [masteringOn, setMasteringOn] = useState(false);
  const [masteringCardId, setMasteringCardId] = useState("even");
  const [masteringIntensity, setMasteringIntensity] = useState(60);

  // Menus & Modals
  const [openTopMenu, setOpenTopMenu] = useState<TopMenu>(null);
  const [addTrackMenuOpen, setAddTrackMenuOpen] = useState(false);
  const [fxPickerOpen, setFxPickerOpen] = useState(false);
  const [settingsMenuOpen, setSettingsMenuOpen] = useState(false);
  const [settingsModal, setSettingsModal] = useState<SettingsModalKind>(null);
  const [bandLabOpen, setBandLabOpen] = useState(false);
  const [collabOpen, setCollabOpen] = useState(false);
  const [notesOpen, setNotesOpen] = useState(false);
  const [notesText, setNotesText] = useState("");
  const [octaveOffset, setOctaveOffset] = useState(0);
  const [typingKbdOn, setTypingKbdOn] = useState(true);
  const [banner, setBanner] = useState<string | null>(null);
  const [hydratingCount, setHydratingCount] = useState(0);
  const [peaksByClip, setPeaksByClip] = useState<Record<string, number[]>>({});

  // Undo/Redo history
  const [undoStack, setUndoStack] = useState<DawTrack[][]>([]);
  const [redoStack, setRedoStack] = useState<DawTrack[][]>([]);

  // Refs for rock-solid audio clock & buffers
  const tracksRef = useRef<DawTrack[]>(tracks);
  const bpmRef = useRef(bpm);
  const loopEnabledRef = useRef(loopEnabled);
  const loopBarsRef = useRef(loopBars);
  const metronomeRef = useRef(metronomeOn);
  const playheadBarRef = useRef(playheadBar);
  const fxIdCounterRef = useRef(1);

  useEffect(() => {
    tracksRef.current = tracks;
    bpmRef.current = bpm;
    loopEnabledRef.current = loopEnabled;
    loopBarsRef.current = loopBars;
    metronomeRef.current = metronomeOn;
    playheadBarRef.current = playheadBar;
  }, [tracks, bpm, loopEnabled, loopBars, metronomeOn, playheadBar]);

  const clipBuffersRef = useRef<Record<string, AudioBuffer>>({});
  const trackBuffersRef = useRef<Record<string, AudioBuffer>>({});
  const playOriginCtxSecRef = useRef<number>(0);
  const playOriginBarRef = useRef<number>(0);
  const rafRef = useRef<number | null>(null);
  const lastStepFiredRef = useRef<number>(-1);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recChunksRef = useRef<Blob[]>([]);
  const recMetaRef = useRef<{ trackId: string; clipId: string; startBar: number; startedAt: number } | null>(null);
  const audioUploadRef = useRef<HTMLInputElement | null>(null);

  const flashBanner = useCallback((msg: string) => {
    setBanner(msg);
    setTimeout(() => setBanner((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  const pushUndo = useCallback((snapshot: DawTrack[]) => {
    setUndoStack((prev) => [...prev.slice(-24), snapshot]);
    setRedoStack([]);
  }, []);

  const mutateTracks = useCallback(
    (updater: (prev: DawTrack[]) => DawTrack[], recordUndo = true) => {
      setTracks((prev) => {
        if (recordUndo) pushUndo(prev);
        return updater(prev);
      });
    },
    [pushUndo],
  );

  // Load theme & project from URL query (?project=... or ?new=1&track=...)
  useEffect(() => {
    let active = true;
    const loadedPrefs = loadWitanePrefs();
    void Promise.resolve().then(() => {
      if (!active) return;
      setPrefs(loadedPrefs);
      applyWitaneThemeToDom(loadedPrefs.theme);
    });

    const requestedProjId = searchParams.get("project");
    const isNew = searchParams.get("new") === "1";
    const starterTrackParam = searchParams.get("track");
    const requestedCollab = searchParams.get("collab");

    if (requestedCollab) {
      void Promise.resolve().then(() => {
        if (active) setCollabCode(requestedCollab);
      });
    }

    if (isNew) {
      const kindMap: Record<string, TrackKind> = {
        voice: "audio",
        audio: "audio",
        instrument: "synth",
        drums: "drums",
        sampler: "sampler",
      };
      const k = kindMap[starterTrackParam ?? "voice"] ?? "audio";
      const firstTrack = createTrack(k, 0);
      void Promise.resolve().then(() => {
        if (!active) return;
        setProjectId(`proj-${Date.now()}`);
        setProjectName("New project");
        setTracks([firstTrack]);
        setSelectedTrackId(firstTrack.id);
        setDockTab(k === "drums" ? "drums" : k === "sampler" ? "sampler" : k === "synth" ? "instrument" : "intune");
      });
      return () => {
        active = false;
      };
    }

    if (requestedProjId) {
      const localFound = loadSavedProjects().find((p) => p.id === requestedProjId);
      if (localFound) {
        void Promise.resolve().then(() => {
          if (!active) return;
          setProjectId(localFound.id);
          setProjectName(localFound.name);
          setBpm(localFound.bpm || 120);
          setMusicalKey(localFound.musicalKey || "C Minor");
          setCollabCode(localFound.collabCode || "YART-LIVE");
          setTracks(localFound.tracks.length > 0 ? localFound.tracks : [createTrack("audio", 0)]);
          setSelectedTrackId(localFound.tracks[0]?.id ?? "");
          setLastSavedLabel(localFound.updatedAt || "Saved");
        });
      } else {
        void fetchCloudProjectById(requestedProjId).then((cloud) => {
          if (!active || !cloud) return;
          setProjectId(cloud.id);
          setProjectName(cloud.name);
          setBpm(cloud.bpm || 120);
          setMusicalKey(cloud.musicalKey || "C Minor");
          setCollabCode(cloud.collabCode || "YART-LIVE");
          setTracks(cloud.tracks.length > 0 ? cloud.tracks : [createTrack("audio", 0)]);
          setSelectedTrackId(cloud.tracks[0]?.id ?? "");
          setLastSavedLabel(cloud.updatedAt || "Cloud synced");
        });
      }
    } else {
      void Promise.resolve().then(() => {
        if (!active) return;
        setSelectedTrackId((cur) => cur || tracksRef.current[0]?.id || "");
      });
    }

    return () => {
      active = false;
    };
  }, [searchParams]);

  // Hydrate all clip & track audio buffers in controlled parallel batches of 6
  useEffect(() => {
    const missingClips: Array<{ trkId: string; clipId: string; url?: string }> = [];
    for (const trk of tracks) {
      for (const clip of trk.clips) {
        if (!clipBuffersRef.current[clip.id]) {
          missingClips.push({ trkId: trk.id, clipId: clip.id, url: clip.audioUrl || trk.audioDataUrl || trk.audioUrl });
        }
      }
    }
    if (missingClips.length === 0) return;

    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) setHydratingCount(missingClips.length);
    });

    (async () => {
      const ctx = yartAudio.ensureContext();
      if (!ctx) return;
      const urlCache = new Map<string, Promise<AudioBuffer | null>>();
      const decodeUrl = (url: string) => {
        const hit = urlCache.get(url);
        if (hit) return hit;
        const p = (async () => {
          try {
            const res = await fetch(url);
            if (!res.ok) return null;
            return await ctx.decodeAudioData(await res.arrayBuffer());
          } catch {
            return null;
          }
        })();
        urlCache.set(url, p);
        return p;
      };

      const BATCH = 6;
      for (let i = 0; i < missingClips.length; i += BATCH) {
        if (cancelled) return;
        const slice = missingClips.slice(i, i + BATCH);
        await Promise.all(
          slice.map(async ({ trkId, clipId, url }) => {
            if (cancelled || clipBuffersRef.current[clipId]) return;
            try {
              const blob = await loadAudioBlob(clipId);
              let decoded: AudioBuffer | null = null;
              if (blob && !cancelled) {
                decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
              } else if (url && !cancelled) {
                decoded = await decodeUrl(url);
              }
              if (decoded && !cancelled) {
                clipBuffersRef.current[clipId] = decoded;
                if (!trackBuffersRef.current[trkId]) trackBuffersRef.current[trkId] = decoded;
                const peaks = computeBufferPeaks(decoded, 160);
                setPeaksByClip((prev) => (prev[clipId] ? prev : { ...prev, [clipId]: peaks }));
              }
            } catch {
              // ignore individual undecodable clip
            }
          }),
        );
      }
      if (!cancelled) setHydratingCount(0);
    })();

    return () => {
      cancelled = true;
    };
  }, [tracks]);

  // =========================================================================
  // ROCK-SOLID SAMPLE-ACCURATE WEB AUDIO SCHEDULER (NO DROPOUTS / NO BITS & PIECES)
  // =========================================================================
  const scheduleAllAudioFromBar = useCallback((fromBar: number) => {
    const ctx = yartAudio.ensureContext();
    if (!ctx) return;
    if (ctx.state === "suspended") void ctx.resume();

    yartAudio.stopAllAudioClips();
    const secPerBar = (60 / Math.max(40, bpmRef.current)) * 4;
    const fromSec = Math.max(0, fromBar * secPerBar);
    const maxPlaySec = (loopEnabledRef.current ? loopBarsRef.current : TOTAL_BARS) * secPerBar;
    const originCtx = ctx.currentTime + 0.03;
    playOriginCtxSecRef.current = originCtx;
    playOriginBarRef.current = fromBar;
    lastStepFiredRef.current = Math.floor(fromBar * 16) - 1;

    const list = tracksRef.current;
    const anySolo = list.some((t) => t.solo);
    const gainScale = list.length > 10 ? 6 / list.length : 1;

    for (const track of list) {
      if (track.kind !== "audio") continue;
      const audible = anySolo ? track.solo : !track.muted;
      if (!audible) continue;
      const effVol = track.volume * gainScale;

      for (const clip of track.clips) {
        const buf = clipBuffersRef.current[clip.id] ?? trackBuffersRef.current[track.id];
        if (!buf) continue;

        const clipStartSec = Math.max(0, clip.startBar * secPerBar);
        const clipEndSec = Math.min(maxPlaySec, (clip.startBar + clip.lengthBars) * secPerBar);
        if (clipEndSec <= fromSec + 0.005) continue;

        const sampleBase = Math.max(0, clip.sampleOffsetSec ?? 0);
        if (clipStartSec <= fromSec) {
          // Starting mid-clip
          const elapsedInClip = fromSec - clipStartSec;
          const remaining = clipEndSec - fromSec;
          yartAudio.playAudioBufferClip(
            buf,
            effVol,
            track.pan,
            track.fxChain,
            sampleBase + elapsedInClip,
            remaining,
            track.autoPitch,
            track.id,
            {
              gainDb: clip.gainDb,
              pitchShift: clip.pitchShift,
              playbackRate: clip.playbackRate,
              reversed: clip.reversed,
              fadeInSec: clip.fadeInSec,
              fadeOutSec: clip.fadeOutSec,
            },
            originCtx,
          );
        } else {
          // Future clip: schedule at exact sample-accurate Web Audio timestamp!
          const delaySec = clipStartSec - fromSec;
          const playDur = clipEndSec - clipStartSec;
          yartAudio.playAudioBufferClip(
            buf,
            effVol,
            track.pan,
            track.fxChain,
            sampleBase,
            playDur,
            track.autoPitch,
            track.id,
            {
              gainDb: clip.gainDb,
              pitchShift: clip.pitchShift,
              playbackRate: clip.playbackRate,
              reversed: clip.reversed,
              fadeInSec: clip.fadeInSec,
              fadeOutSec: clip.fadeOutSec,
            },
            originCtx + delaySec,
          );
        }
      }
    }
  }, []);

  const stopPlayback = useCallback(() => {
    setIsPlaying(false);
    yartAudio.stopAllAudioClips();
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    // Also stop recording cleanly if active
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const startPlayback = useCallback(
    (startAtBar?: number) => {
      const targetBar = startAtBar ?? playheadBarRef.current;
      playheadBarRef.current = targetBar;
      setPlayheadBar(targetBar);
      scheduleAllAudioFromBar(targetBar);
      setIsPlaying(true);
    },
    [scheduleAllAudioFromBar],
  );

  const togglePlayback = useCallback(() => {
    if (isPlaying) {
      stopPlayback();
    } else {
      startPlayback();
    }
  }, [isPlaying, startPlayback, stopPlayback]);

  // 60fps audio-clock-locked playhead + drum/metronome step trigger
  useEffect(() => {
    if (!isPlaying) return;
    const ctx = yartAudio.ensureContext();
    if (!ctx) return;

    const tickFrame = () => {
      const secPerBar = (60 / Math.max(40, bpmRef.current)) * 4;
      const elapsedSec = Math.max(0, ctx.currentTime - playOriginCtxSecRef.current);
      let nextBar = playOriginBarRef.current + elapsedSec / secPerBar;
      const maxBar = loopEnabledRef.current ? loopBarsRef.current : TOTAL_BARS;

      if (nextBar >= maxBar) {
        if (loopEnabledRef.current) {
          nextBar = 0;
          scheduleAllAudioFromBar(0);
        } else {
          stopPlayback();
          setPlayheadBar(0);
          playheadBarRef.current = 0;
          return;
        }
      }

      playheadBarRef.current = nextBar;
      setPlayheadBar(nextBar);

      // Trigger drum machine & metronome on exact 16th steps
      const curStep = Math.floor(nextBar * 16);
      if (curStep > lastStepFiredRef.current) {
        for (let s = lastStepFiredRef.current + 1; s <= curStep; s++) {
          const stepInBar = ((s % 16) + 16) % 16;
          const barIdx = Math.floor(s / 16);
          if (metronomeRef.current && stepInBar % 4 === 0) {
            yartAudio.triggerMetronome(stepInBar === 0);
          }
          const list = tracksRef.current;
          const anySolo = list.some((t) => t.solo);
          for (const trk of list) {
            if (trk.kind !== "drums" || !trk.drumPattern) continue;
            const audible = anySolo ? trk.solo : !trk.muted;
            if (!audible) continue;
            const hasClip = trk.clips.length === 0 || trk.clips.some((c) => barIdx >= c.startBar && barIdx < c.startBar + c.lengthBars);
            if (!hasClip) continue;
            for (const lane of DRUM_LANES) {
              if (trk.drumPattern[lane.key][stepInBar]) {
                yartAudio.triggerVoice(lane.inst, stepInBar, trk.volume, false, trk.pan);
              }
            }
          }
        }
        lastStepFiredRef.current = curStep;
      }

      rafRef.current = requestAnimationFrame(tickFrame);
    };

    rafRef.current = requestAnimationFrame(tickFrame);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, scheduleAllAudioFromBar, stopPlayback]);

  // Apply master volume & mastering preset live
  useEffect(() => {
    yartAudio.setMasterVolume(masterVol);
  }, [masterVol]);

  useEffect(() => {
    const card = MASTERING_CARDS.find((c) => c.id === masteringCardId) ?? MASTERING_CARDS[0];
    const presetObj = MASTERING_PRESETS.find((p) => p.id === card.engineId) ?? MASTERING_PRESETS[0] ?? null;
    yartAudio.applyMasteringPreset(masteringOn ? presetObj : null);
  }, [masteringOn, masteringCardId]);

  const selectedTrack = useMemo(
    () => tracks.find((t) => t.id === selectedTrackId) ?? tracks[0] ?? null,
    [tracks, selectedTrackId],
  );

  const selectedClip = useMemo(() => {
    if (!selectedTrack || !selectedClipId) return selectedTrack?.clips[0] ?? null;
    return selectedTrack.clips.find((c) => c.id === selectedClipId) ?? selectedTrack.clips[0] ?? null;
  }, [selectedTrack, selectedClipId]);

  // Recording vocals directly onto selected audio track
  const toggleRecord = useCallback(async () => {
    if (isRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      setIsRecording(false);
      stopPlayback();
      return;
    }

    const targetTrack =
      selectedTrack && selectedTrack.kind === "audio"
        ? selectedTrack
        : tracksRef.current.find((t) => t.kind === "audio");
    if (!targetTrack) {
      flashBanner("Add a Voice track first to record.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      const rec = new MediaRecorder(stream);
      recChunksRef.current = [];
      const clipId = `rec-${Date.now()}`;
      const startBar = Number(playheadBarRef.current.toFixed(3));
      recMetaRef.current = { trackId: targetTrack.id, clipId, startBar, startedAt: performance.now() };

      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const meta = recMetaRef.current;
        recMetaRef.current = null;
        setIsRecording(false);
        if (!meta || recChunksRef.current.length === 0) return;

        const blob = new Blob(recChunksRef.current, { type: rec.mimeType || "audio/webm" });
        await saveAudioBlob(meta.clipId, blob);
        const ctx = yartAudio.ensureContext();
        let lengthBars = Math.max(0.5, ((performance.now() - meta.startedAt) / 1000) / ((60 / bpmRef.current) * 4));
        if (ctx) {
          try {
            const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
            clipBuffersRef.current[meta.clipId] = decoded;
            trackBuffersRef.current[meta.trackId] = decoded;
            lengthBars = Math.max(0.25, Number((decoded.duration / ((60 / bpmRef.current) * 4)).toFixed(3)));
            const peaks = computeBufferPeaks(decoded, 160);
            setPeaksByClip((prev) => ({ ...prev, [meta.clipId]: peaks }));
          } catch {
            // fallback duration
          }
        }
        const blobUrl = URL.createObjectURL(blob);
        const newClip: TimelineClip = {
          id: meta.clipId,
          name: `${targetTrack.name} Take`,
          startBar: meta.startBar,
          lengthBars,
          audioUrl: blobUrl,
        };
        mutateTracks((prev) =>
          prev.map((t) => (t.id === meta.trackId ? { ...t, clips: [...t.clips, newClip] } : t)),
        );
        setSelectedClipId(meta.clipId);
        flashBanner(`Recorded take onto ${targetTrack.name}`);
      };

      mediaRecorderRef.current = rec;
      rec.start(100);
      setIsRecording(true);
      startPlayback(startBar);
    } catch {
      flashBanner("Microphone access denied. Allow mic permission to record.");
    }
  }, [flashBanner, isRecording, mutateTracks, selectedTrack, startPlayback, stopPlayback]);

  // Save project to local + cloud
  const handleSaveProject = useCallback(() => {
    const saved: SavedProject = {
      id: projectId,
      name: projectName.trim() || "Untitled Project",
      genre: "Hip-Hop",
      bpm,
      musicalKey,
      updatedAt: "Just now",
      tracks,
      revisions: [],
      collaborators: [],
      comments: [],
      collabCode,
    };
    saveProjectToStore(saved);
    void syncProjectToCloud(saved);
    setLastSavedLabel("Just now");
    flashBanner(`Saved "${saved.name}" to Library & Cloud`);
  }, [bpm, collabCode, flashBanner, musicalKey, projectId, projectName, tracks]);

  // Export WAV mixdown
  const handleExportWav = useCallback(async () => {
    const hasClips = tracks.some((t) => t.clips.length > 0);
    if (!hasClips) {
      flashBanner("There is nothing to export yet");
      return;
    }
    flashBanner("Rendering WAV mixdown…");
    try {
      const secPerBar = (60 / Math.max(40, bpm)) * 4;
      let maxEndBar = 4;
      for (const t of tracks) {
        for (const c of t.clips) maxEndBar = Math.max(maxEndBar, c.startBar + c.lengthBars);
      }
      const totalSec = Math.min(360, Math.max(2, maxEndBar * secPerBar));
      const sr = 44100;
      const offline = new OfflineAudioContext(2, Math.ceil(totalSec * sr), sr);
      const anySolo = tracks.some((t) => t.solo);

      for (const t of tracks) {
        const audible = anySolo ? t.solo : !t.muted;
        if (!audible || t.kind !== "audio") continue;
        for (const c of t.clips) {
          const buf = clipBuffersRef.current[c.id] ?? trackBuffersRef.current[t.id];
          if (!buf) continue;
          const src = offline.createBufferSource();
          src.buffer = buf;
          const g = offline.createGain();
          const gainMult = c.gainDb ? Math.pow(10, c.gainDb / 20) : 1;
          g.gain.value = t.volume * gainMult;
          const pan = offline.createStereoPanner();
          pan.pan.value = t.pan;
          src.connect(g);
          g.connect(pan);
          pan.connect(offline.destination);
          const off = Math.max(0, c.sampleOffsetSec ?? 0);
          const dur = Math.min(c.lengthBars * secPerBar, Math.max(0.05, buf.duration - off));
          src.start(c.startBar * secPerBar, off, dur);
        }
      }

      const rendered = await offline.startRendering();
      const wavBlob = audioBufferToWavBlob(rendered);
      const url = URL.createObjectURL(wavBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${projectName.replace(/[^a-z0-9_-]+/gi, "_") || "yartlab-mix"}.wav`;
      a.click();
      URL.revokeObjectURL(url);
      flashBanner("Exported WAV mixdown!");
    } catch {
      flashBanner("Export failed — try playing the track once first to decode stems.");
    }
  }, [bpm, flashBanner, projectName, tracks]);

  // Slice selected clip at playhead (S)
  const handleSliceAtPlayhead = useCallback(() => {
    if (!selectedTrack) return;
    const bar = playheadBarRef.current;
    const clip =
      selectedTrack.clips.find((c) => bar > c.startBar + 0.05 && bar < c.startBar + c.lengthBars - 0.05) ??
      selectedClip;
    if (!clip) return;
    const splitBar =
      bar > clip.startBar + 0.05 && bar < clip.startBar + clip.lengthBars - 0.05
        ? Number(bar.toFixed(3))
        : Number((clip.startBar + clip.lengthBars / 2).toFixed(3));
    const leftLen = Number((splitBar - clip.startBar).toFixed(3));
    const rightLen = Number((clip.startBar + clip.lengthBars - splitBar).toFixed(3));
    if (leftLen < 0.05 || rightLen < 0.05) return;

    const secPerBar = (60 / Math.max(40, bpm)) * 4;
    const rightId = `clip-split-${Date.now()}`;
    const existingBuf = clipBuffersRef.current[clip.id];
    if (existingBuf) clipBuffersRef.current[rightId] = existingBuf;
    if (peaksByClip[clip.id]) setPeaksByClip((prev) => ({ ...prev, [rightId]: prev[clip.id] }));

    mutateTracks((prev) =>
      prev.map((t) =>
        t.id === selectedTrack.id
          ? {
              ...t,
              clips: t.clips.flatMap((c) =>
                c.id === clip.id
                  ? [
                      { ...c, lengthBars: leftLen },
                      {
                        ...c,
                        id: rightId,
                        startBar: splitBar,
                        lengthBars: rightLen,
                        sampleOffsetSec: (c.sampleOffsetSec ?? 0) + leftLen * secPerBar,
                      },
                    ]
                  : [c],
              ),
            }
          : t,
      ),
    );
    flashBanner("Sliced clip at playhead");
  }, [bpm, flashBanner, mutateTracks, peaksByClip, selectedClip, selectedTrack]);

  // Import local audio file onto new or selected track
  const handleAudioFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const ctx = yartAudio.ensureContext();
    const secPerBar = (60 / Math.max(40, bpm)) * 4;

    for (const file of Array.from(files)) {
      const cleanName = file.name.replace(/\.[^.]+$/, "");
      const clipId = `clip-up-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      await saveAudioBlob(clipId, file);
      let lengthBars = 8;
      if (ctx) {
        try {
          const decoded = await ctx.decodeAudioData(await file.arrayBuffer());
          clipBuffersRef.current[clipId] = decoded;
          lengthBars = Math.max(0.5, Number((decoded.duration / secPerBar).toFixed(3)));
          const peaks = computeBufferPeaks(decoded, 160);
          setPeaksByClip((prev) => ({ ...prev, [clipId]: peaks }));
        } catch {
          // ignore
        }
      }
      const blobUrl = URL.createObjectURL(file);
      const newTrack = createTrack("audio", tracksRef.current.length, cleanName);
      newTrack.audioUrl = blobUrl;
      newTrack.audioDataUrl = blobUrl;
      newTrack.clips = [{ id: clipId, name: cleanName, startBar: 0, lengthBars, audioUrl: blobUrl }];
      mutateTracks((prev) => [...prev, newTrack]);
      setSelectedTrackId(newTrack.id);
      setSelectedClipId(clipId);
    }
    flashBanner(`Imported ${files.length} audio file${files.length === 1 ? "" : "s"}`);
  };

  // Global DAW Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        handleSaveProject();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "e") {
        e.preventDefault();
        void handleExportWav();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "/") {
        e.preventDefault();
        setSettingsModal("shortcuts");
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        togglePlayback();
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        playheadBarRef.current = 0;
        setPlayheadBar(0);
        if (isPlaying) scheduleAllAudioFromBar(0);
        return;
      }
      const k = e.key.toLowerCase();
      if (k === "r" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        void toggleRecord();
        return;
      }
      if (k === "l" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setLoopEnabled((v) => !v);
        return;
      }
      if (k === "m" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setMetronomeOn((v) => !v);
        return;
      }
      if (k === "s" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleSliceAtPlayhead();
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && selectedClip && selectedTrack) {
        e.preventDefault();
        mutateTracks((prev) =>
          prev.map((t) =>
            t.id === selectedTrack.id ? { ...t, clips: t.clips.filter((c) => c.id !== selectedClip.id) } : t,
          ),
        );
        setSelectedClipId(null);
        return;
      }

      // Play keyboard by typing when Instrument tab is open
      if (dockTab === "instrument" && typingKbdOn) {
        const midi = KEY_TO_MIDI[k];
        if (midi) {
          yartAudio.triggerInstrumentNote(midi + octaveOffset * 12, "piano", 0.85, 0);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    dockTab,
    handleExportWav,
    handleSaveProject,
    handleSliceAtPlayhead,
    isPlaying,
    mutateTracks,
    octaveOffset,
    scheduleAllAudioFromBar,
    selectedClip,
    selectedTrack,
    togglePlayback,
    toggleRecord,
    typingKbdOn,
  ]);

  const handleAddTrack = (kind: TrackKind, label?: string) => {
    const newTrk = createTrack(kind, tracks.length, label);
    mutateTracks((prev) => [...prev, newTrk]);
    setSelectedTrackId(newTrk.id);
    setAddTrackMenuOpen(false);
    if (kind === "drums") setDockTab("drums");
    else if (kind === "sampler") setDockTab("sampler");
    else if (kind === "audio") setDockTab("intune");
    else setDockTab("instrument");
  };

  const handleAddFxModule = (pluginId: string) => {
    if (!selectedTrack) return;
    const def = getAllFxPlugins().find((p) => p.id === pluginId);
    if (!def) return;
    const mod: FxModuleInstance = createModuleInstance(def, `fx-${fxIdCounterRef.current++}`);
    mutateTracks((prev) =>
      prev.map((t) => (t.id === selectedTrack.id ? { ...t, fxChain: [...(t.fxChain ?? []), mod] } : t)),
    );
    setFxPickerOpen(false);
  };

  const openAudioUploadPicker = () => {
    setAddTrackMenuOpen(false);
    audioUploadRef.current?.click();
  };

  const handleBandLabImport = ({
    projectName: nextName,
    bpm: nextBpm,
    tracks: importedTracks,
  }: {
    projectName?: string;
    bpm?: number;
    tracks: DawTrack[];
  }) => {
    if (nextName) setProjectName(nextName);
    if (nextBpm) setBpm(nextBpm);
    mutateTracks((prev) => {
      const onlyEmpty = prev.every((t) => t.clips.length === 0 && !t.audioDataUrl);
      return onlyEmpty ? importedTracks : [...prev, ...importedTracks];
    });
    if (importedTracks[0]) {
      setSelectedTrackId(importedTracks[0].id);
      setSelectedClipId(importedTracks[0].clips[0]?.id ?? null);
    }
    setBandLabOpen(false);
    flashBanner(`Reconstructed ${importedTracks.length} tracks from BandLab`);
  };

  const posDisplay = formatPosition(playheadBar, bpm);
  const allPlugins = useMemo(() => getAllFxPlugins(), []);

  return (
    <div
      className="relative flex h-screen w-screen flex-col overflow-hidden bg-[var(--wl-bg)] text-[var(--wl-text)] select-none"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        void handleAudioFiles(e.dataTransfer.files);
      }}
    >
      {prefs.scanlines && (
        <div className="witane-scanlines pointer-events-none fixed inset-0 z-[120] opacity-40" />
      )}

      <input
        ref={audioUploadRef}
        type="file"
        multiple
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          void handleAudioFiles(e.target.files);
          e.target.value = "";
        }}
      />

      {/* ============================================================
          1. TOP MENU BAR (Exact WitAnE-Studio Bar)
      ============================================================ */}
      <header className="relative z-40 flex h-9 shrink-0 items-center justify-between border-b border-[var(--wl-border)]/80 bg-[var(--wl-bar)] px-2 text-[12px]">
        <div className="flex items-center gap-1">
          <Link href="/" className="flex items-center gap-1.5 pr-2 font-bold">
            <img src="/images/yartlab-mark.png" alt="YartLab" className="h-6 w-6 rounded object-contain" />
            <span className="hidden sm:inline text-[14px]">
              Yart<span className="text-[var(--wl-accent)]">Lab</span>
            </span>
          </Link>

          {/* Desktop Menu Items */}
          <div className="hidden md:flex items-center gap-0.5">
            {(["file", "edit", "track", "tools"] as const).map((m) => (
              <div key={m} className="relative">
                <button
                  type="button"
                  onClick={() => setOpenTopMenu((cur) => (cur === m ? null : m))}
                  className={`rounded px-2 py-1 capitalize transition cursor-pointer ${
                    openTopMenu === m ? "bg-[var(--wl-panel-alt)] text-[var(--wl-accent)]" : "hover:bg-[var(--wl-panel)]"
                  }`}
                >
                  {m}
                </button>
                {openTopMenu === m && (
                  <div
                    className="absolute left-0 top-full mt-1 w-56 rounded-md border border-[var(--wl-border)] bg-[var(--wl-panel)] py-1 shadow-2xl z-50"
                    onMouseLeave={() => setOpenTopMenu(null)}
                  >
                    {m === "file" && (
                      <>
                        <button type="button" onClick={() => { setOpenTopMenu(null); router.push("/studio?new=1&track=voice"); }} className="flex w-full justify-between px-3 py-1.5 text-left hover:bg-[var(--wl-panel-alt)] cursor-pointer"><span>New project</span></button>
                        <button type="button" onClick={() => { setOpenTopMenu(null); router.push("/"); }} className="flex w-full justify-between px-3 py-1.5 text-left hover:bg-[var(--wl-panel-alt)] cursor-pointer"><span>Library...</span></button>
                        <button type="button" onClick={() => { setOpenTopMenu(null); handleSaveProject(); }} className="flex w-full justify-between px-3 py-1.5 text-left hover:bg-[var(--wl-panel-alt)] cursor-pointer"><span>Save</span><span className="text-[10px] text-[var(--wl-text-dim)]">Ctrl+S</span></button>
                        <div className="my-1 border-t border-[var(--wl-border)]/40" />
                        <button type="button" onClick={() => { setOpenTopMenu(null); setBandLabOpen(true); }} className="flex w-full justify-between px-3 py-1.5 text-left hover:bg-[var(--wl-panel-alt)] cursor-pointer"><span>Import from BandLab...</span></button>
                        <button type="button" onClick={() => { setOpenTopMenu(null); audioUploadRef.current?.click(); }} className="flex w-full justify-between px-3 py-1.5 text-left hover:bg-[var(--wl-panel-alt)] cursor-pointer"><span>Add audio files...</span></button>
                        <div className="my-1 border-t border-[var(--wl-border)]/40" />
                        <button type="button" onClick={() => { setOpenTopMenu(null); void handleExportWav(); }} className="flex w-full justify-between px-3 py-1.5 text-left hover:bg-[var(--wl-panel-alt)] cursor-pointer"><span>Export WAV...</span><span className="text-[10px] text-[var(--wl-text-dim)]">Ctrl+E</span></button>
                      </>
                    )}
                    {m === "edit" && (
                      <>
                        <button type="button" onClick={() => { setOpenTopMenu(null); if (undoStack.length) { const prev = undoStack[undoStack.length - 1]; setRedoStack((r) => [...r, tracks]); setUndoStack((u) => u.slice(0, -1)); setTracks(prev); } }} className="flex w-full justify-between px-3 py-1.5 text-left hover:bg-[var(--wl-panel-alt)] cursor-pointer"><span>Undo</span><span className="text-[10px] text-[var(--wl-text-dim)]">Ctrl+Z</span></button>
                        <button type="button" onClick={() => { setOpenTopMenu(null); if (redoStack.length) { const next = redoStack[redoStack.length - 1]; setUndoStack((u) => [...u, tracks]); setRedoStack((r) => r.slice(0, -1)); setTracks(next); } }} className="flex w-full justify-between px-3 py-1.5 text-left hover:bg-[var(--wl-panel-alt)] cursor-pointer"><span>Redo</span><span className="text-[10px] text-[var(--wl-text-dim)]">Ctrl+Y</span></button>
                        <div className="my-1 border-t border-[var(--wl-border)]/40" />
                        <button type="button" onClick={() => { setOpenTopMenu(null); handleSliceAtPlayhead(); }} className="flex w-full justify-between px-3 py-1.5 text-left hover:bg-[var(--wl-panel-alt)] cursor-pointer"><span>Slice at playhead</span><span className="text-[10px] text-[var(--wl-text-dim)]">S</span></button>
                      </>
                    )}
                    {m === "track" && (
                      <>
                        <button type="button" onClick={() => { setOpenTopMenu(null); handleAddTrack("audio"); }} className="flex w-full px-3 py-1.5 text-left hover:bg-[var(--wl-panel-alt)] cursor-pointer">Add Voice track</button>
                        <button type="button" onClick={() => { setOpenTopMenu(null); handleAddTrack("synth"); }} className="flex w-full px-3 py-1.5 text-left hover:bg-[var(--wl-panel-alt)] cursor-pointer">Add Instrument track</button>
                        <button type="button" onClick={() => { setOpenTopMenu(null); handleAddTrack("drums"); }} className="flex w-full px-3 py-1.5 text-left hover:bg-[var(--wl-panel-alt)] cursor-pointer">Add Drum machine</button>
                        <button type="button" onClick={() => { setOpenTopMenu(null); handleAddTrack("sampler"); }} className="flex w-full px-3 py-1.5 text-left hover:bg-[var(--wl-panel-alt)] cursor-pointer">Add Sampler</button>
                        {selectedTrack && tracks.length > 1 && (
                          <>
                            <div className="my-1 border-t border-[var(--wl-border)]/40" />
                            <button type="button" onClick={() => { setOpenTopMenu(null); mutateTracks((prev) => prev.filter((t) => t.id !== selectedTrack.id)); }} className="flex w-full px-3 py-1.5 text-left text-rose-300 hover:bg-rose-950/50 cursor-pointer">Delete selected track</button>
                          </>
                        )}
                      </>
                    )}
                    {m === "tools" && (
                      <>
                        <button type="button" onClick={() => { setOpenTopMenu(null); setMasteringOn(true); setDockTab("mastering"); flashBanner("Auto Mastering enabled"); }} className="flex w-full px-3 py-1.5 text-left hover:bg-[var(--wl-panel-alt)] cursor-pointer">Auto mix & master</button>
                        <button type="button" onClick={() => { setOpenTopMenu(null); setSettingsModal("plugins"); }} className="flex w-full px-3 py-1.5 text-left hover:bg-[var(--wl-panel-alt)] cursor-pointer">Plugins...</button>
                        <button type="button" onClick={() => { setOpenTopMenu(null); setSettingsModal("themes"); }} className="flex w-full px-3 py-1.5 text-left hover:bg-[var(--wl-panel-alt)] cursor-pointer">Themes...</button>
                        <button type="button" onClick={() => { setOpenTopMenu(null); setSettingsModal("shortcuts"); }} className="flex w-full px-3 py-1.5 text-left hover:bg-[var(--wl-panel-alt)] cursor-pointer">Keyboard shortcuts</button>
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}
            <Link href="/" className="ml-1 rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2.5 py-0.5 text-[11px] font-semibold hover:border-[var(--wl-accent)]">
              Library
            </Link>
            <button
              type="button"
              onClick={() => setSettingsMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1 rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2.5 py-0.5 text-[11px] font-semibold hover:border-[var(--wl-accent)] cursor-pointer"
            >
              <Settings className="h-3 w-3" /> Settings
            </button>
          </div>
        </div>

        {/* Center Project Name (Desktop) / Mobile Segmented Pill */}
        <div className="hidden md:flex items-center gap-1.5">
          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            className="w-52 rounded border border-transparent bg-transparent px-2 py-0.5 text-center text-[12px] font-semibold text-[var(--wl-text)] hover:border-[var(--wl-border)] focus:border-[var(--wl-accent)] focus:bg-[var(--wl-surface)] outline-none"
          />
          {hydratingCount > 0 && (
            <span className="rounded bg-[var(--wl-panel-alt)] px-2 py-0.5 text-[10px] font-mono text-[var(--wl-accent)] animate-pulse">
              Loading {hydratingCount} stems…
            </span>
          )}
        </div>

        {/* Mobile Segmented Pill */}
        <div className="flex md:hidden items-center rounded-full border border-[var(--wl-border)] bg-[var(--wl-surface)] p-0.5 text-[11px]">
          {(["tracks", "mastering", "settings"] as const).map((sec) => (
            <button
              key={sec}
              type="button"
              onClick={() => setMobileSection(sec)}
              className={`rounded-full px-2.5 py-0.5 capitalize font-semibold ${
                mobileSection === sec ? "bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]" : "text-[var(--wl-text-muted)]"
              }`}
            >
              {sec}
            </button>
          ))}
        </div>

        {/* Right Save & Export */}
        <div className="flex items-center gap-1.5">
          <span className="hidden lg:inline text-[10px] text-[var(--wl-text-dim)] leading-tight text-right mr-1">
            Last saved<br />{lastSavedLabel}
          </span>
          <button
            type="button"
            onClick={handleSaveProject}
            className="inline-flex items-center gap-1 rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2.5 py-1 text-[11px] font-semibold hover:border-[var(--wl-accent)] cursor-pointer"
          >
            <Save className="h-3.5 w-3.5 text-[var(--wl-accent)]" />
            <span className="hidden sm:inline">Save</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportWav()}
            className="inline-flex items-center gap-1 rounded bg-[var(--wl-accent)] px-3 py-1 text-[11px] font-bold text-[var(--wl-accent-ink)] hover:brightness-110 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Export</span>
          </button>
        </div>
      </header>

      {/* ============================================================
          2. TRANSPORT BAR (Desktop)
      ============================================================ */}
      <div className="hidden md:flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[var(--wl-border)]/80 bg-[var(--wl-surface)] px-2.5">
        {/* Left: Undo / Redo / Delete / Slice / BPM / Time Sig / Key */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={undoStack.length === 0}
            onClick={() => {
              const prev = undoStack[undoStack.length - 1];
              setRedoStack((r) => [...r, tracks]);
              setUndoStack((u) => u.slice(0, -1));
              setTracks(prev);
            }}
            title="Undo"
            className="flex h-8 w-8 items-center justify-center rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] disabled:opacity-40 hover:border-[var(--wl-accent)] cursor-pointer"
          >
            <Undo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={redoStack.length === 0}
            onClick={() => {
              const next = redoStack[redoStack.length - 1];
              setUndoStack((u) => [...u, tracks]);
              setRedoStack((r) => r.slice(0, -1));
              setTracks(next);
            }}
            title="Redo"
            className="flex h-8 w-8 items-center justify-center rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] disabled:opacity-40 hover:border-[var(--wl-accent)] cursor-pointer"
          >
            <Redo2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleSliceAtPlayhead}
            title="Slice clip at playhead (S)"
            className="flex h-8 w-8 items-center justify-center rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] hover:border-[var(--wl-accent)] cursor-pointer"
          >
            <Scissors className="h-3.5 w-3.5" />
          </button>

          <div className="flex h-8 items-center rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] overflow-hidden text-[12px]">
            <input
              type="number"
              min={40}
              max={240}
              value={bpm}
              onChange={(e) => setBpm(Math.max(40, Math.min(240, Number(e.target.value) || 120)))}
              className="w-14 bg-transparent px-2 text-center font-mono font-bold outline-none"
            />
            <span className="pr-2 text-[10px] text-[var(--wl-text-muted)]">bpm</span>
            <span className="border-l border-[var(--wl-border)] px-2 font-mono text-[11px] text-[var(--wl-text-muted)]">4 / 4</span>
          </div>

          <select
            value={musicalKey}
            onChange={(e) => setMusicalKey(e.target.value)}
            className="h-8 rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2 text-[11px] font-semibold outline-none focus:border-[var(--wl-accent)] cursor-pointer"
          >
            {KEYS.flatMap((k) => ["Minor", "Major"].map((sc) => `${k} ${sc}`)).map((km) => (
              <option key={km} value={km}>
                {km}
              </option>
            ))}
          </select>
        </div>

        {/* Center: Play / Return / Record / Loop / Readout */}
        <div className="flex items-center gap-1.5">
          <div className="flex items-center rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] overflow-hidden">
            <button
              type="button"
              onClick={togglePlayback}
              title="Play / Pause (Space)"
              className={`flex h-8 w-10 items-center justify-center transition cursor-pointer ${
                isPlaying ? "bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]" : "hover:bg-[var(--wl-panel-alt)]"
              }`}
            >
              {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
            </button>
            <button
              type="button"
              onClick={() => {
                playheadBarRef.current = 0;
                setPlayheadBar(0);
                if (isPlaying) scheduleAllAudioFromBar(0);
              }}
              title="Return to start (Enter)"
              className="flex h-8 w-9 items-center justify-center border-l border-[var(--wl-border)]/70 hover:bg-[var(--wl-panel-alt)] cursor-pointer"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void toggleRecord()}
              title="Record (R)"
              className={`flex h-8 w-9 items-center justify-center border-l border-[var(--wl-border)]/70 transition cursor-pointer ${
                isRecording ? "bg-rose-600 text-white animate-pulse" : "hover:bg-[var(--wl-panel-alt)]"
              }`}
            >
              {isRecording ? <Square className="h-3.5 w-3.5 fill-current" /> : <span className="h-3.5 w-3.5 rounded-full bg-rose-500" />}
            </button>
            <button
              type="button"
              onClick={() => setLoopEnabled((v) => !v)}
              title="Loop (L)"
              className={`flex h-8 w-9 items-center justify-center border-l border-[var(--wl-border)]/70 transition cursor-pointer ${
                loopEnabled ? "bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]" : "hover:bg-[var(--wl-panel-alt)]"
              }`}
            >
              <Repeat className="h-3.5 w-3.5" />
            </button>
            <div className="flex items-center gap-2.5 border-l border-[var(--wl-border)]/70 bg-[var(--wl-surface)] px-3 py-1 font-mono text-[12px]">
              <span className="font-bold text-[var(--wl-text)]">{posDisplay.barsBeats}</span>
              <span className="text-[11px] text-[var(--wl-text-muted)]">{posDisplay.clock}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMetronomeOn((v) => !v)}
            title="Metronome (M)"
            className={`h-8 rounded border px-2.5 text-[11px] font-semibold transition cursor-pointer ${
              metronomeOn
                ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                : "border-[var(--wl-border)] bg-[var(--wl-panel)] text-[var(--wl-text-muted)] hover:text-white"
            }`}
          >
            Click
          </button>

          <button
            type="button"
            onClick={() => {
              setMasteringOn((v) => !v);
              setDockTab("mastering");
            }}
            className={`h-8 rounded border px-3 text-[11px] font-semibold transition cursor-pointer ${
              masteringOn
                ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                : "border-[var(--wl-border)] bg-[var(--wl-panel)] text-[var(--wl-text)] hover:border-[var(--wl-accent)]"
            }`}
          >
            {masteringOn ? "Mastering on" : "Mastering off"}
          </button>

          <button
            type="button"
            onClick={() => setCollabOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-3 text-[11px] font-semibold hover:border-[var(--wl-accent)] cursor-pointer"
          >
            <Users className="h-3.5 w-3.5 text-[var(--wl-accent)]" /> Collab
          </button>
        </div>

        {/* Right: Master Volume */}
        <div className="flex items-center gap-2">
          <Volume2 className="h-4 w-4 text-[var(--wl-text-muted)]" />
          <input
            type="range"
            min={0}
            max={1.2}
            step={0.01}
            value={masterVol}
            onChange={(e) => setMasterVol(Number(e.target.value))}
            className="wl-slider w-24"
          />
          <span className="w-11 text-right font-mono text-[11px] text-[var(--wl-text-muted)]">
            {gainToDbLabel(masterVol)}
          </span>
        </div>
      </div>

      {/* ============================================================
          3. TRACKS & TIMELINE AREA
      ============================================================ */}
      <div className={`flex flex-1 min-h-0 flex-col ${mobileSection !== "tracks" ? "hidden md:flex" : "flex"}`}>
        {/* Sub-toolbar: + Add track | Ruler & Zoom */}
        <div className="flex h-8 shrink-0 items-center border-b border-[var(--wl-border)]/70 bg-[var(--wl-bar)]/80">
          <div className="relative flex w-44 md:w-56 shrink-0 items-center gap-1.5 border-r border-[var(--wl-border)]/70 px-2">
            <button
              type="button"
              onClick={() => setAddTrackMenuOpen((v) => !v)}
              className="inline-flex h-6 items-center gap-1 rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2.5 text-[11px] font-bold hover:border-[var(--wl-accent)] cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5 text-[var(--wl-accent)]" /> Add track
            </button>
            <button
              type="button"
              onClick={() => setBandLabOpen(true)}
              title="Import from BandLab"
              className="inline-flex h-6 items-center gap-1 rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2 text-[11px] text-[var(--wl-accent)] hover:border-[var(--wl-accent)] cursor-pointer"
            >
              <CloudUpload className="h-3.5 w-3.5" />
            </button>

            {/* Exact WitAnE 10-option Add Track Menu */}
            {addTrackMenuOpen && (
              <div className="absolute left-2 top-full mt-1 w-64 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-panel)] p-1.5 shadow-2xl z-50 space-y-0.5">
                {(
                  [
                    { id: "voice", label: "Voice", sub: "Record, tune and add effects", icon: Mic, color: "#1FD8EE" },
                    { id: "synth", label: "Instrument", sub: "Keys, basses, strings, synths", icon: Piano, color: "#F59E0B" },
                    { id: "drums", label: "Drum machine", sub: "Build beats step by step", icon: Disc3, color: "#F97316" },
                    { id: "sampler", label: "Sampler", sub: "Play your own sounds on pads", icon: Grid2x2, color: "#C084FC" },
                    { id: "guitar", label: "Guitar or bass", sub: "Plug in and play through an amp", icon: Music, color: "#84CC16" },
                    { id: "upload", label: "Import audio or MIDI", sub: "WAV, MP3, M4A, FLAC", icon: FileAudio, color: "#22C55E" },
                    { id: "bandlab", label: "From BandLab", sub: "Import full BandLab project", icon: CloudUpload, color: "#38BDF8" },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        if (opt.id === "voice") handleAddTrack("audio", `Voice ${tracks.length + 1}`);
                        else if (opt.id === "synth") handleAddTrack("synth", "Studio Piano");
                        else if (opt.id === "drums") handleAddTrack("drums", "Drum Machine");
                        else if (opt.id === "sampler") handleAddTrack("sampler", "Sampler");
                        else if (opt.id === "guitar") handleAddTrack("guitar", "Guitar / Bass");
                        else if (opt.id === "upload") openAudioUploadPicker();
                        else if (opt.id === "bandlab") {
                          setAddTrackMenuOpen(false);
                          setBandLabOpen(true);
                        }
                      }}
                      className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-[var(--wl-panel-alt)] cursor-pointer"
                    >
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded"
                        style={{ backgroundColor: `${opt.color}22`, color: opt.color }}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <div className="text-[12px] font-bold leading-tight">{opt.label}</div>
                        <div className="text-[10px] text-[var(--wl-text-dim)]">{opt.sub}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right side: Snap & Zoom */}
          <div className="flex flex-1 items-center justify-end gap-2 px-3 text-[11px]">
            <button
              type="button"
              onClick={() => setSnapEnabled((v) => !v)}
              className={`rounded border px-2 py-0.5 font-semibold cursor-pointer ${
                snapEnabled
                  ? "border-[var(--wl-accent)] text-[var(--wl-accent)] bg-[var(--wl-surface)]"
                  : "border-[var(--wl-border)] text-[var(--wl-text-dim)]"
              }`}
            >
              Snap: {snapEnabled ? "Auto" : "Off"}
            </button>
            <button
              type="button"
              onClick={() => setZoomBarWidth((w) => Math.max(24, w - 12))}
              className="px-1.5 font-bold hover:text-[var(--wl-accent)] cursor-pointer"
            >
              −
            </button>
            <input
              type="range"
              min={24}
              max={180}
              value={zoomBarWidth}
              onChange={(e) => setZoomBarWidth(Number(e.target.value))}
              className="wl-slider w-20"
            />
            <button
              type="button"
              onClick={() => setZoomBarWidth((w) => Math.min(180, w + 12))}
              className="px-1.5 font-bold hover:text-[var(--wl-accent)] cursor-pointer"
            >
              +
            </button>
            <button
              type="button"
              onClick={() => setZoomBarWidth(64)}
              className="text-[var(--wl-text-muted)] hover:text-white cursor-pointer"
            >
              Fit
            </button>
          </div>
        </div>

        {/* Scrollable Tracks + Timeline Grid */}
        <div className="flex flex-1 min-h-0 overflow-auto">
          <div className="flex flex-col" style={{ minWidth: 224 + TOTAL_BARS * zoomBarWidth }}>
            {/* Bar Ruler Row */}
            <div className="sticky top-0 z-20 flex h-6 border-b border-[var(--wl-border)]/70 bg-[var(--wl-surface)]">
              <div className="sticky left-0 z-30 w-44 md:w-56 shrink-0 border-r border-[var(--wl-border)]/70 bg-[var(--wl-surface)] px-2.5 flex items-center text-[10px] font-mono text-[var(--wl-text-dim)]">
                {tracks.length} {tracks.length === 1 ? "TRACK" : "TRACKS"}
              </div>
              <div
                className="relative flex cursor-pointer"
                style={{ width: TOTAL_BARS * zoomBarWidth }}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const clickedBar = Math.max(0, Math.min(TOTAL_BARS, (e.clientX - rect.left) / zoomBarWidth));
                  const nextBar = snapEnabled ? Math.round(clickedBar * 4) / 4 : clickedBar;
                  playheadBarRef.current = nextBar;
                  setPlayheadBar(nextBar);
                  if (isPlaying) scheduleAllAudioFromBar(nextBar);
                }}
              >
                {loopEnabled && (
                  <div
                    className="pointer-events-none absolute top-0 bottom-0 bg-[var(--wl-accent)]/20 border-b-2 border-[var(--wl-accent)]"
                    style={{ left: 0, width: loopBars * zoomBarWidth }}
                  />
                )}
                {Array.from({ length: TOTAL_BARS }, (_, bar) => (
                  <div
                    key={bar}
                    className="shrink-0 border-l border-[var(--wl-grid-bar)] pl-1 text-[10px] font-mono text-[var(--wl-text-dim)]"
                    style={{ width: zoomBarWidth }}
                  >
                    {bar + 1}
                  </div>
                ))}
                {/* Playhead Triangle */}
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-20 w-0.5 bg-[var(--wl-accent)]"
                  style={{ left: playheadBar * zoomBarWidth }}
                >
                  <div className="h-2.5 w-2.5 -translate-x-[4px] bg-[var(--wl-accent)] rotate-45" />
                </div>
              </div>
            </div>

            {/* Track Rows */}
            <div className="relative flex-1">
              {tracks.map((trk, idx) => {
                const isSelected = selectedTrack?.id === trk.id;
                return (
                  <div
                    key={trk.id}
                    onClick={() => setSelectedTrackId(trk.id)}
                    className={`flex h-20 border-b border-[var(--wl-border)]/50 ${
                      isSelected ? "bg-[var(--wl-panel)]/35" : "bg-transparent"
                    }`}
                  >
                    {/* Sticky Left Track Header */}
                    <div
                      className={`sticky left-0 z-20 flex w-44 md:w-56 shrink-0 flex-col justify-between border-r border-[var(--wl-border)]/70 p-2 ${
                        isSelected ? "bg-[var(--wl-panel)]" : "bg-[var(--wl-surface)]"
                      }`}
                      style={{ borderLeft: `3px solid ${trk.color}` }}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono text-[10px] text-[var(--wl-text-dim)]">
                            {String(idx + 1).padStart(2, "0")}.
                          </span>
                          <span className="truncate text-[12px] font-bold">{trk.name}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              mutateTracks((prev) => prev.map((t) => (t.id === trk.id ? { ...t, muted: !t.muted } : t)), false);
                            }}
                            className={`h-5 w-5 rounded text-[10px] font-bold border cursor-pointer ${
                              trk.muted
                                ? "border-amber-400 bg-amber-500 text-black"
                                : "border-[var(--wl-border)] bg-[var(--wl-surface)] text-[var(--wl-text-muted)]"
                            }`}
                          >
                            M
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              mutateTracks((prev) => prev.map((t) => (t.id === trk.id ? { ...t, solo: !t.solo } : t)), false);
                            }}
                            className={`h-5 w-5 rounded text-[10px] font-bold border cursor-pointer ${
                              trk.solo
                                ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                                : "border-[var(--wl-border)] bg-[var(--wl-surface)] text-[var(--wl-text-muted)]"
                            }`}
                          >
                            S
                          </button>
                          {tracks.length > 1 && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                mutateTracks((prev) => prev.filter((t) => t.id !== trk.id));
                              }}
                              title="Delete track"
                              className="h-5 w-5 flex items-center justify-center rounded text-[var(--wl-text-dim)] hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTrackId(trk.id);
                            setDockTab("fx");
                          }}
                          className="rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--wl-text-muted)] hover:border-[var(--wl-accent)] hover:text-[var(--wl-accent)] cursor-pointer"
                        >
                          + Fx {(trk.fxChain?.length ?? 0) > 0 ? `(${trk.fxChain!.length})` : ""}
                        </button>
                        <input
                          type="range"
                          min={0}
                          max={1.2}
                          step={0.01}
                          value={trk.volume}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => {
                            const vol = Number(e.target.value);
                            setTracks((prev) => prev.map((t) => (t.id === trk.id ? { ...t, volume: vol } : t)));
                            yartAudio.updateTrackMix(trk.id, vol, trk.pan, !trk.muted);
                          }}
                          className="wl-slider flex-1"
                        />
                        <span className="w-9 text-right font-mono text-[9px] text-[var(--wl-text-dim)]">
                          {gainToDbLabel(trk.volume)}
                        </span>
                      </div>
                    </div>

                    {/* Right Track Lane with Grid + Draggable Clips */}
                    <div
                      className="relative flex-1"
                      style={{
                        width: TOTAL_BARS * zoomBarWidth,
                        backgroundImage: `linear-gradient(to right, var(--wl-grid-bar) 1px, transparent 1px), linear-gradient(to right, var(--wl-grid-line) 1px, transparent 1px)`,
                        backgroundSize: `${zoomBarWidth}px 100%, ${zoomBarWidth / 4}px 100%`,
                      }}
                    >
                      {trk.clips.map((clip) => {
                        const isClipSel = selectedClipId === clip.id;
                        const peaks = peaksByClip[clip.id];
                        return (
                          <div
                            key={clip.id}
                            onMouseDown={(e) => {
                              e.stopPropagation();
                              setSelectedTrackId(trk.id);
                              setSelectedClipId(clip.id);
                              const startX = e.clientX;
                              const origStart = clip.startBar;
                              const onMove = (me: MouseEvent) => {
                                const deltaBars = (me.clientX - startX) / zoomBarWidth;
                                const rawNext = Math.max(0, Math.min(TOTAL_BARS - clip.lengthBars, origStart + deltaBars));
                                const nextStart = snapEnabled ? Math.round(rawNext * 4) / 4 : Number(rawNext.toFixed(3));
                                setTracks((prev) =>
                                  prev.map((t) =>
                                    t.id === trk.id
                                      ? { ...t, clips: t.clips.map((c) => (c.id === clip.id ? { ...c, startBar: nextStart } : c)) }
                                      : t,
                                  ),
                                );
                              };
                              const onUp = () => {
                                window.removeEventListener("mousemove", onMove);
                                window.removeEventListener("mouseup", onUp);
                              };
                              window.addEventListener("mousemove", onMove);
                              window.addEventListener("mouseup", onUp);
                            }}
                            style={{
                              left: clip.startBar * zoomBarWidth,
                              width: Math.max(18, clip.lengthBars * zoomBarWidth),
                              backgroundColor: `${trk.color}28`,
                              borderColor: isClipSel ? "#ffffff" : trk.color,
                            }}
                            className="absolute top-1.5 bottom-1.5 rounded-md border overflow-hidden cursor-grab active:cursor-grabbing flex flex-col"
                          >
                            <div
                              className="px-1.5 py-0.5 text-[10px] font-bold truncate"
                              style={{ backgroundColor: `${trk.color}55`, color: "#ffffff" }}
                            >
                              {clip.name}
                            </div>
                            {/* Real Waveform Bars */}
                            <div className="flex flex-1 items-center gap-[1px] px-1 overflow-hidden">
                              {(peaks ?? Array.from({ length: 36 }, (_, k) => 0.25 + ((k * 17) % 10) * 0.06)).map(
                                (pk, i) => (
                                  <div
                                    key={i}
                                    className="flex-1 rounded-full"
                                    style={{
                                      height: `${Math.max(12, Math.min(95, pk * 100))}%`,
                                      backgroundColor: trk.color,
                                      opacity: 0.9,
                                    }}
                                  />
                                ),
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Empty Timeline Dropzone Prompt (Matches WitAnE-Studio dashed cyan box!) */}
              {tracks.every((t) => t.clips.length === 0) && (
                <div className="pointer-events-none sticky left-56 mt-4 ml-4 mr-4 flex max-w-2xl items-center justify-between rounded-lg border border-dashed border-[var(--wl-accent)]/70 bg-[var(--wl-surface)]/50 px-6 py-5">
                  <div className="space-y-1">
                    <div className="text-[13px] font-bold text-[var(--wl-text)]">
                      Press R to record, or drop audio files here
                    </div>
                    <div className="text-[11px] text-[var(--wl-text-muted)]">
                      Coming from BandLab? File → Import from BandLab brings your full songs in.
                    </div>
                  </div>
                  <img
                    src="/images/yartlab-mark.png"
                    alt="YartLab"
                    className="h-14 w-14 rounded-xl object-contain opacity-90"
                  />
                </div>
              )}

              {/* Full-height Playhead Line */}
              <div
                className="pointer-events-none absolute top-0 bottom-0 z-30 w-[2px] bg-[var(--wl-accent)] shadow-[0_0_8px_var(--wl-accent)]"
                style={{ left: 224 + playheadBar * zoomBarWidth }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* ============================================================
          4. BOTTOM DOCKED STUDIO WORKSPACE (Exact WitAnE Panels)
      ============================================================ */}
      <div
        className={`flex shrink-0 flex-col border-t border-[var(--wl-border)] bg-[var(--wl-surface)] ${
          mobileSection === "tracks" ? "hidden md:flex h-64" : "flex flex-1"
        }`}
      >
        {/* Active Panel Content */}
        <div className="flex-1 min-h-0 overflow-auto p-3">
          {/* IN TUNE PANEL (Matches WitAnE step_62_shot_5.png) */}
          {dockTab === "intune" && selectedTrack && (
            <div className="flex flex-wrap lg:flex-nowrap h-full items-center justify-between gap-4">
              {/* Left controls */}
              <div className="flex flex-col gap-2 w-52 shrink-0">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[var(--wl-accent)]">IN TUNE</span>
                  <button
                    type="button"
                    onClick={() =>
                      mutateTracks((prev) =>
                        prev.map((t) =>
                          t.id === selectedTrack.id
                            ? {
                                ...t,
                                autoPitch: {
                                  ...(t.autoPitch ?? DEFAULT_AUTOPITCH),
                                  enabled: !(t.autoPitch?.enabled ?? false),
                                },
                              }
                            : t,
                        ),
                      )
                    }
                    className={`rounded px-2.5 py-0.5 text-[11px] font-bold cursor-pointer ${
                      selectedTrack.autoPitch?.enabled
                        ? "bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                        : "border border-[var(--wl-border)] bg-[var(--wl-panel)] text-[var(--wl-text-muted)]"
                    }`}
                  >
                    {selectedTrack.autoPitch?.enabled ? "ON" : "OFF"}
                  </button>
                </div>
                <select
                  value={selectedTrack.autoPitch?.effectName ?? "Classic"}
                  onChange={(e) =>
                    mutateTracks((prev) =>
                      prev.map((t) =>
                        t.id === selectedTrack.id
                          ? {
                              ...t,
                              autoPitch: {
                                ...(t.autoPitch ?? DEFAULT_AUTOPITCH),
                                enabled: true,
                                effectName: e.target.value as NonNullable<DawTrack["autoPitch"]>["effectName"],
                              },
                            }
                          : t,
                      ),
                    )
                  }
                  className="rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2.5 py-1.5 text-[12px] outline-none"
                >
                  {["Classic", "Modern Rap", "Natural", "Robot", "Duet", "Big Harmony", "Telephone", "Chip", "Gorgon"].map(
                    (style) => (
                      <option key={style} value={style}>
                        Style: {style}
                      </option>
                    ),
                  )}
                </select>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void toggleRecord()}
                    className="flex-1 rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] py-1.5 text-[11px] font-semibold hover:border-[var(--wl-accent)] cursor-pointer"
                  >
                    {isRecording ? "Stop Rec" : "Record"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMetronomeOn((v) => !v)}
                    className={`flex-1 rounded border py-1.5 text-[11px] font-semibold cursor-pointer ${
                      metronomeOn
                        ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                        : "border-[var(--wl-border)] bg-[var(--wl-panel)]"
                    }`}
                  >
                    Count in
                  </button>
                </div>
              </div>

              {/* Center Big Circular Dial */}
              <div className="flex flex-col items-center gap-2">
                <div className="relative flex h-28 w-28 items-center justify-center rounded-full border-4 border-[var(--wl-border)] bg-[var(--wl-panel)] shadow-[0_0_24px_rgba(31,216,238,0.2)]">
                  <div className="text-center">
                    <div className="text-xl font-bold font-mono text-[var(--wl-accent)]">
                      {selectedTrack.autoPitch?.strength ?? 85}%
                    </div>
                    <div className="text-[10px] text-[var(--wl-text-muted)]">
                      {(selectedTrack.autoPitch?.strength ?? 85) >= 75 ? "Hard" : (selectedTrack.autoPitch?.strength ?? 85) >= 40 ? "Medium" : "Natural"}
                    </div>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={selectedTrack.autoPitch?.strength ?? 85}
                  onChange={(e) => {
                    const strength = Number(e.target.value);
                    setTracks((prev) =>
                      prev.map((t) =>
                        t.id === selectedTrack.id
                          ? { ...t, autoPitch: { ...(t.autoPitch ?? DEFAULT_AUTOPITCH), enabled: true, strength } }
                          : t,
                      ),
                    );
                  }}
                  className="wl-slider w-36"
                />
              </div>

              {/* Right Scale + 12-Note Selector */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[var(--wl-text-muted)]">Key / Scale</span>
                  <select
                    value={selectedTrack.autoPitch?.key ?? "C"}
                    onChange={(e) =>
                      mutateTracks((prev) =>
                        prev.map((t) =>
                          t.id === selectedTrack.id
                            ? { ...t, autoPitch: { ...(t.autoPitch ?? DEFAULT_AUTOPITCH), key: e.target.value } }
                            : t,
                        ),
                      )
                    }
                    className="rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2 py-1 text-[11px]"
                  >
                    {KEYS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                  <select
                    value={selectedTrack.autoPitch?.scale ?? "Minor"}
                    onChange={(e) =>
                      mutateTracks((prev) =>
                        prev.map((t) =>
                          t.id === selectedTrack.id
                            ? {
                                ...t,
                                autoPitch: {
                                  ...(t.autoPitch ?? DEFAULT_AUTOPITCH),
                                  scale: e.target.value as NonNullable<DawTrack["autoPitch"]>["scale"],
                                },
                              }
                            : t,
                        ),
                      )
                    }
                    className="rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2 py-1 text-[11px]"
                  >
                    {SCALES.map((sc) => (
                      <option key={sc} value={sc}>
                        {sc}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-wrap gap-1">
                  {KEYS.map((n) => {
                    const active = (selectedTrack.autoPitch?.key ?? "C") === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() =>
                          mutateTracks((prev) =>
                            prev.map((t) =>
                              t.id === selectedTrack.id
                                ? { ...t, autoPitch: { ...(t.autoPitch ?? DEFAULT_AUTOPITCH), enabled: true, key: n } }
                                : t,
                            ),
                          )
                        }
                        className={`h-8 w-8 rounded border text-[11px] font-bold cursor-pointer ${
                          active
                            ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                            : "border-[var(--wl-border)] bg-[var(--wl-panel)] hover:border-[var(--wl-accent)]"
                        }`}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* INSTRUMENT KEYBOARD (Matches WitAnE step_30_shot_1.png) */}
          {dockTab === "instrument" && (
            <div className="flex h-full flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-[var(--wl-accent)]">Studio Piano</span>
                  <div className="flex items-center gap-1 rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2 py-0.5">
                    <span>Octave</span>
                    <button type="button" onClick={() => setOctaveOffset((o) => Math.max(-2, o - 1))} className="px-1 font-bold hover:text-[var(--wl-accent)] cursor-pointer">−</button>
                    <span className="font-mono">{3 + octaveOffset}</span>
                    <button type="button" onClick={() => setOctaveOffset((o) => Math.min(2, o + 1))} className="px-1 font-bold hover:text-[var(--wl-accent)] cursor-pointer">+</button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTypingKbdOn((v) => !v)}
                  className={`rounded border px-2.5 py-0.5 font-semibold cursor-pointer ${
                    typingKbdOn
                      ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                      : "border-[var(--wl-border)] bg-[var(--wl-panel)]"
                  }`}
                >
                  Play by typing
                </button>
              </div>
              <div className="relative flex flex-1 min-h-[120px] rounded border border-[var(--wl-border)] bg-[#010716] overflow-x-auto">
                {KEYBOARD_NOTES.filter((n) => !n.black).map((n) => (
                  <button
                    key={n.midi}
                    type="button"
                    onMouseDown={() => yartAudio.triggerInstrumentNote(n.midi + octaveOffset * 12, "piano", 0.85, 0)}
                    className="relative flex-1 min-w-[34px] border-r border-[#08205A] bg-[#E8F0FF] hover:bg-[#CFF7FF] active:bg-[var(--wl-accent)] flex flex-col justify-end items-center pb-2 text-[#02122B] font-bold text-[10px] cursor-pointer"
                  >
                    {n.kbd && <span className="mb-1 rounded bg-[#08205A]/15 px-1">{n.kbd}</span>}
                    <span className="text-[9px] text-[#3B527A]">{n.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* DRUM MACHINE (Matches WitAnE step_51_shot_1.png) */}
          {dockTab === "drums" && (
            <div className="flex h-full flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-[var(--wl-accent)]">Kit: Eight-O</span>
                  {(["trap", "boombap", "house"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => {
                        const target = tracks.find((t) => t.kind === "drums") ?? selectedTrack;
                        if (!target) return;
                        mutateTracks((prev) =>
                          prev.map((t) => (t.id === target.id ? { ...t, kind: "drums", drumPattern: starterDrumPattern(st) } : t)),
                        );
                      }}
                      className="rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2 py-0.5 capitalize hover:border-[var(--wl-accent)] cursor-pointer"
                    >
                      {st}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      const target = tracks.find((t) => t.kind === "drums") ?? selectedTrack;
                      if (!target) return;
                      mutateTracks((prev) =>
                        prev.map((t) => (t.id === target.id ? { ...t, drumPattern: emptyDrumPattern() } : t)),
                      );
                    }}
                    className="rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2 py-0.5 text-rose-300 hover:border-rose-400 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="flex-1 space-y-1 overflow-y-auto">
                {(() => {
                  const drumTrk = tracks.find((t) => t.kind === "drums") ?? selectedTrack;
                  const pat = drumTrk?.drumPattern ?? starterDrumPattern("trap");
                  return DRUM_LANES.map((lane) => (
                    <div key={lane.key} className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => yartAudio.triggerVoice(lane.inst, 0, 0.85, false, 0)}
                        className="flex w-24 shrink-0 items-center justify-between rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2 py-1 text-[11px] font-semibold hover:border-[var(--wl-accent)] cursor-pointer"
                      >
                        <span>{lane.label}</span>
                        <span className="font-mono text-[9px] text-[var(--wl-text-dim)]">{lane.kbd}</span>
                      </button>
                      <div className="grid flex-1 grid-cols-16 gap-1">
                        {Array.from({ length: 16 }, (_, step) => {
                          const on = pat[lane.key][step];
                          const beatTint = Math.floor(step / 4) % 2 === 0;
                          return (
                            <button
                              key={step}
                              type="button"
                              onClick={() => {
                                if (!drumTrk) return;
                                const nextPat: DrumRows = {
                                  ...pat,
                                  [lane.key]: pat[lane.key].map((v, idx) => (idx === step ? !v : v)),
                                };
                                mutateTracks((prev) =>
                                  prev.map((t) => (t.id === drumTrk.id ? { ...t, kind: "drums", drumPattern: nextPat } : t)),
                                );
                                if (!on) yartAudio.triggerVoice(lane.inst, step, 0.85, false, 0);
                              }}
                              className={`h-6 rounded-sm border transition cursor-pointer ${
                                on
                                  ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] shadow-[0_0_8px_rgba(31,216,238,0.5)]"
                                  : beatTint
                                    ? "border-[var(--wl-border)]/70 bg-[var(--wl-panel)]"
                                    : "border-[var(--wl-border)]/40 bg-[var(--wl-bar)]"
                              }`}
                            />
                          );
                        })}
                      </div>
                    </div>
                  ));
                })()}
              </div>
            </div>
          )}

          {/* SAMPLER 16-PAD GRID */}
          {dockTab === "sampler" && (
            <div className="grid h-full grid-cols-4 sm:grid-cols-8 gap-2">
              {Array.from({ length: 16 }, (_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onMouseDown={() => yartAudio.triggerSamplerPad(idx % 8, { gain: 0.9 })}
                  className="flex flex-col items-center justify-center rounded-lg border border-[var(--wl-border)] bg-[var(--wl-panel)] hover:border-[var(--wl-accent)] active:bg-[var(--wl-accent)] active:text-[var(--wl-accent-ink)] transition cursor-pointer"
                >
                  <span className="font-mono text-[10px] text-[var(--wl-accent)]">PAD {idx + 1}</span>
                </button>
              ))}
            </div>
          )}

          {/* FX EFFECTS RACK (Matches WitAnE step_40_shot_1.png) */}
          {dockTab === "fx" && selectedTrack && (
            <div className="flex h-full gap-3 overflow-x-auto">
              {/* Left Track Chain Controls */}
              <div className="flex w-44 shrink-0 flex-col justify-between rounded-lg border border-[var(--wl-border)]/70 bg-[var(--wl-panel)]/70 p-2.5 text-[11px]">
                <div className="font-bold truncate">{selectedTrack.name}</div>
                <div className="space-y-1.5">
                  <div className="flex justify-between text-[10px] text-[var(--wl-text-muted)]">
                    <span>Track gain</span>
                    <span className="font-mono">{gainToDbLabel(selectedTrack.volume)}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1.2}
                    step={0.01}
                    value={selectedTrack.volume}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setTracks((prev) => prev.map((t) => (t.id === selectedTrack.id ? { ...t, volume: v } : t)));
                      yartAudio.updateTrackMix(selectedTrack.id, v, selectedTrack.pan, !selectedTrack.muted);
                    }}
                    className="wl-slider w-full"
                  />
                </div>
                <div className="text-[10px] text-[var(--wl-text-dim)]">
                  {(selectedTrack.fxChain?.length ?? 0)} active modules
                </div>
              </div>

              {/* Tall "+ Add effect" Blue Button */}
              <button
                type="button"
                onClick={() => setFxPickerOpen(true)}
                className="flex w-28 shrink-0 flex-col items-center justify-center gap-1.5 rounded-lg border border-[var(--wl-border)] bg-[var(--wl-panel)] hover:border-[var(--wl-accent)] hover:bg-[var(--wl-panel-alt)] transition cursor-pointer"
              >
                <Plus className="h-5 w-5 text-[var(--wl-accent)]" />
                <span className="text-[11px] font-bold">Add effect</span>
              </button>

              {/* Loaded FX Module Cards */}
              {(selectedTrack.fxChain ?? []).length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center text-center text-[var(--wl-text-muted)]">
                  <div className="text-[13px] font-bold text-[var(--wl-text)]">Nothing on this track yet</div>
                  <div className="text-[11px]">Click + Add effect to load compressors, EQ, reverb, delay & more.</div>
                </div>
              ) : (
                (selectedTrack.fxChain ?? []).map((mod) => (
                  <div
                    key={mod.instanceId}
                    className="flex w-52 shrink-0 flex-col justify-between rounded-lg border border-[var(--wl-border)] bg-[var(--wl-panel)] p-2.5 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold truncate text-[var(--wl-accent)]">
                        {allPlugins.find((p) => p.id === mod.pluginId)?.name ?? mod.pluginId}
                      </span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            mutateTracks((prev) =>
                              prev.map((t) =>
                                t.id === selectedTrack.id
                                  ? {
                                      ...t,
                                      fxChain: (t.fxChain ?? []).map((m) =>
                                        m.instanceId === mod.instanceId ? { ...m, enabled: !m.enabled } : m,
                                      ),
                                    }
                                  : t,
                              ),
                            )
                          }
                          className={`rounded px-1.5 py-0.5 text-[9px] font-bold cursor-pointer ${
                            mod.enabled ? "bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]" : "bg-[var(--wl-surface)] text-[var(--wl-text-dim)]"
                          }`}
                        >
                          {mod.enabled ? "ON" : "OFF"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            mutateTracks((prev) =>
                              prev.map((t) =>
                                t.id === selectedTrack.id
                                  ? { ...t, fxChain: (t.fxChain ?? []).filter((m) => m.instanceId !== mod.instanceId) }
                                  : t,
                              ),
                            )
                          }
                          className="text-[var(--wl-text-dim)] hover:text-rose-400 cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="space-y-1.5 mt-2 overflow-y-auto">
                      {Object.entries(mod.params).slice(0, 3).map(([pKey, pVal]) => (
                        <div key={pKey} className="space-y-0.5">
                          <div className="flex justify-between text-[10px]">
                            <span className="capitalize text-[var(--wl-text-muted)]">{pKey}</span>
                            <span className="font-mono">{Math.round(pVal)}</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={pVal}
                            onChange={(e) => {
                              const nextVal = Number(e.target.value);
                              setTracks((prev) =>
                                prev.map((t) =>
                                  t.id === selectedTrack.id
                                    ? {
                                        ...t,
                                        fxChain: (t.fxChain ?? []).map((m) =>
                                          m.instanceId === mod.instanceId
                                            ? { ...m, params: { ...m.params, [pKey]: nextVal } }
                                            : m,
                                        ),
                                      }
                                    : t,
                                ),
                              );
                            }}
                            className="wl-slider w-full"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* CLIP EDITOR */}
          {dockTab === "clip" && (
            <div className="flex h-full items-center gap-6 text-[12px]">
              {!selectedClip || !selectedTrack ? (
                <div className="text-[var(--wl-text-muted)]">Select a clip on the timeline to edit gain, pitch, speed, fades, or reverse.</div>
              ) : (
                <>
                  <div>
                    <div className="font-bold text-[var(--wl-accent)]">{selectedClip.name}</div>
                    <div className="text-[11px] font-mono text-[var(--wl-text-dim)]">
                      Bar {selectedClip.startBar.toFixed(2)} · Len {selectedClip.lengthBars.toFixed(2)} bars
                    </div>
                  </div>
                  <label className="space-y-1 w-36">
                    <div className="flex justify-between text-[11px]">
                      <span>Gain</span>
                      <span className="font-mono">{(selectedClip.gainDb ?? 0).toFixed(1)} dB</span>
                    </div>
                    <input
                      type="range"
                      min={-18}
                      max={12}
                      step={0.5}
                      value={selectedClip.gainDb ?? 0}
                      onChange={(e) => {
                        const gainDb = Number(e.target.value);
                        setTracks((prev) =>
                          prev.map((t) =>
                            t.id === selectedTrack.id
                              ? { ...t, clips: t.clips.map((c) => (c.id === selectedClip.id ? { ...c, gainDb } : c)) }
                              : t,
                          ),
                        );
                      }}
                      className="wl-slider w-full"
                    />
                  </label>
                  <label className="space-y-1 w-36">
                    <div className="flex justify-between text-[11px]">
                      <span>Pitch</span>
                      <span className="font-mono">{selectedClip.pitchShift ?? 0} st</span>
                    </div>
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={1}
                      value={selectedClip.pitchShift ?? 0}
                      onChange={(e) => {
                        const pitchShift = Number(e.target.value);
                        setTracks((prev) =>
                          prev.map((t) =>
                            t.id === selectedTrack.id
                              ? { ...t, clips: t.clips.map((c) => (c.id === selectedClip.id ? { ...c, pitchShift } : c)) }
                              : t,
                          ),
                        );
                      }}
                      className="wl-slider w-full"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      mutateTracks((prev) =>
                        prev.map((t) =>
                          t.id === selectedTrack.id
                            ? { ...t, clips: t.clips.map((c) => (c.id === selectedClip.id ? { ...c, reversed: !c.reversed } : c)) }
                            : t,
                        ),
                      )
                    }
                    className={`rounded border px-3 py-1.5 text-[11px] font-bold cursor-pointer ${
                      selectedClip.reversed
                        ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                        : "border-[var(--wl-border)] bg-[var(--wl-panel)]"
                    }`}
                  >
                    Reverse
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      mutateTracks((prev) =>
                        prev.map((t) =>
                          t.id === selectedTrack.id
                            ? {
                                ...t,
                                clips: [
                                  ...t.clips,
                                  {
                                    ...selectedClip,
                                    id: `clip-dup-${Date.now()}`,
                                    startBar: Number((selectedClip.startBar + selectedClip.lengthBars).toFixed(3)),
                                  },
                                ],
                              }
                            : t,
                        ),
                      )
                    }
                    className="inline-flex items-center gap-1 rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-3 py-1.5 text-[11px] font-semibold hover:border-[var(--wl-accent)] cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" /> Duplicate
                  </button>
                </>
              )}
            </div>
          )}

          {/* MIXER CONSOLE (Matches WitAnE step_40_shot_3.png) */}
          {dockTab === "mixer" && (
            <div className="flex h-full items-stretch justify-between gap-2 overflow-x-auto">
              <div className="flex items-stretch gap-2">
                {tracks.map((t) => (
                  <div
                    key={t.id}
                    className="flex w-24 shrink-0 flex-col justify-between rounded-md border border-[var(--wl-border)] bg-[var(--wl-panel)] p-1.5 text-[10px]"
                  >
                    <div
                      className="rounded px-1.5 py-0.5 font-bold truncate text-black"
                      style={{ backgroundColor: t.color }}
                    >
                      {t.name}
                    </div>
                    <div className="flex justify-center gap-1 my-1">
                      <button
                        type="button"
                        onClick={() => mutateTracks((prev) => prev.map((x) => (x.id === t.id ? { ...x, muted: !x.muted } : x)), false)}
                        className={`h-5 w-6 rounded border font-bold cursor-pointer ${t.muted ? "bg-amber-500 text-black border-amber-400" : "border-[var(--wl-border)] bg-[var(--wl-surface)]"}`}
                      >
                        M
                      </button>
                      <button
                        type="button"
                        onClick={() => mutateTracks((prev) => prev.map((x) => (x.id === t.id ? { ...x, solo: !x.solo } : x)), false)}
                        className={`h-5 w-6 rounded border font-bold cursor-pointer ${t.solo ? "bg-[var(--wl-accent)] text-black border-[var(--wl-accent)]" : "border-[var(--wl-border)] bg-[var(--wl-surface)]"}`}
                      >
                        S
                      </button>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1.2}
                      step={0.01}
                      value={t.volume}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setTracks((prev) => prev.map((x) => (x.id === t.id ? { ...x, volume: v } : x)));
                        yartAudio.updateTrackMix(t.id, v, t.pan, !t.muted);
                      }}
                      className="wl-slider w-full"
                    />
                    <div className="text-center font-mono text-[9px] text-[var(--wl-text-muted)]">
                      {gainToDbLabel(t.volume)}
                    </div>
                  </div>
                ))}
              </div>

              {/* Pinned Right Buses: Reverb (Green) · Delay (Pink) · Master (Magenta) */}
              <div className="flex items-stretch gap-2 shrink-0">
                {[
                  { name: "Reverb", color: "#84CC16", sub: "Studio Plate" },
                  { name: "Delay", color: "#F472B6", sub: "Tape Echo" },
                  { name: "Master", color: "#EC4899", sub: masteringOn ? "Mastered" : "Stereo Out" },
                ].map((bus) => (
                  <div
                    key={bus.name}
                    className="flex w-24 shrink-0 flex-col justify-between rounded-md border border-[var(--wl-border)] bg-[var(--wl-panel)] p-1.5 text-[10px]"
                  >
                    <div className="rounded px-1.5 py-0.5 font-bold text-black" style={{ backgroundColor: bus.color }}>
                      {bus.name}
                    </div>
                    <div className="rounded bg-[var(--wl-surface)] px-1.5 py-1 text-[9px] text-[var(--wl-text-muted)] truncate">
                      {bus.sub}
                    </div>
                    {bus.name === "Master" ? (
                      <input
                        type="range"
                        min={0}
                        max={1.2}
                        step={0.01}
                        value={masterVol}
                        onChange={(e) => setMasterVol(Number(e.target.value))}
                        className="wl-slider w-full"
                      />
                    ) : (
                      <div className="h-1.5 rounded-full bg-[var(--wl-surface)] overflow-hidden">
                        <div className="h-full w-2/3" style={{ backgroundColor: bus.color }} />
                      </div>
                    )}
                    <div className="text-center font-mono text-[9px] text-[var(--wl-text-muted)]">
                      {bus.name === "Master" ? gainToDbLabel(masterVol) : "0 dB"}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* MASTERING PANEL (Matches WitAnE step_40_shot_4.png) */}
          {(dockTab === "mastering" || mobileSection === "mastering") && (
            <div className="flex flex-wrap lg:flex-nowrap h-full gap-4">
              <div className="flex-1 min-w-[280px] space-y-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setMasteringOn((v) => !v)}
                    className={`rounded border px-3 py-1 text-[11px] font-bold cursor-pointer ${
                      masteringOn
                        ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                        : "border-[var(--wl-border)] bg-[var(--wl-panel)]"
                    }`}
                  >
                    {masteringOn ? "Mastering on" : "Mastering off"}
                  </button>
                  <span className="text-[11px] text-[var(--wl-text-dim)]">Runs last, after the master fader effects.</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {MASTERING_CARDS.map((card) => {
                    const active = masteringCardId === card.id;
                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() => {
                          setMasteringCardId(card.id);
                          setMasteringOn(true);
                        }}
                        className={`rounded-md border p-2 text-left transition cursor-pointer ${
                          active
                            ? "border-[var(--wl-accent)] bg-[var(--wl-panel-alt)]"
                            : "border-[var(--wl-border)]/70 bg-[var(--wl-panel)] hover:border-[var(--wl-accent)]/70"
                        }`}
                      >
                        <div className={`text-[12px] font-bold ${active ? "text-amber-300" : "text-[var(--wl-text)]"}`}>
                          {card.name}
                        </div>
                        <div className="mt-0.5 text-[10px] text-[var(--wl-text-muted)] leading-snug line-clamp-2">
                          {card.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col items-center justify-center gap-2 w-44 shrink-0 border-l border-[var(--wl-border)]/50 pl-4">
                <span className="text-[11px] font-semibold">Intensity</span>
                <div className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-[var(--wl-accent)] bg-[var(--wl-panel)] font-mono text-sm font-bold">
                  {masteringIntensity}%
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={masteringIntensity}
                  onChange={(e) => setMasteringIntensity(Number(e.target.value))}
                  className="wl-slider w-32"
                />
              </div>
            </div>
          )}
        </div>

        {/* Bottom Tab Strip (Exact WitAnE Dock Bar) */}
        <div className="hidden md:flex h-9 shrink-0 items-center justify-between border-t border-[var(--wl-border)]/80 bg-[var(--wl-bar)] px-2 text-[11px]">
          <div className="flex items-center gap-1">
            {[
              { id: "intune" as const, label: "In Tune", icon: Sparkles },
              { id: "instrument" as const, label: "Instrument", icon: Piano },
              { id: "drums" as const, label: "Drum machine", icon: Disc3 },
              { id: "sampler" as const, label: "Sampler", icon: Grid2x2 },
              { id: "fx" as const, label: "Fx Effects", icon: Sliders },
              { id: "clip" as const, label: "Clip editor", icon: AudioLines },
              { id: "mixer" as const, label: "Mixer", icon: Layers },
              { id: "mastering" as const, label: "Mastering", icon: Sparkles },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = dockTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setDockTab(tab.id)}
                  className={`inline-flex h-7 items-center gap-1.5 rounded border px-2.5 font-semibold transition cursor-pointer ${
                    active
                      ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                      : "border-[var(--wl-border)] bg-[var(--wl-panel)] text-[var(--wl-text)] hover:border-[var(--wl-accent)]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] text-[var(--wl-text-dim)]">48 kHz, 12 ms · CPU 2%</span>
            <button
              type="button"
              onClick={() => setNotesOpen((v) => !v)}
              className="inline-flex h-7 items-center gap-1 rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2.5 font-semibold hover:border-[var(--wl-accent)] cursor-pointer"
            >
              <StickyNote className="h-3.5 w-3.5 text-[var(--wl-accent)]" /> Notes
            </button>
            <button
              type="button"
              onClick={() => setSettingsModal("shortcuts")}
              className="inline-flex h-7 items-center gap-1 rounded border border-[var(--wl-border)] bg-[var(--wl-panel)] px-2.5 font-semibold hover:border-[var(--wl-accent)] cursor-pointer"
            >
              <Keyboard className="h-3.5 w-3.5 text-[var(--wl-accent)]" /> Shortcuts
            </button>
          </div>
        </div>
      </div>

      {/* MOBILE BOTTOM TRANSPORT (390px layout matching WitAnE mobile) */}
      <div className="flex md:hidden items-center justify-around border-t border-[var(--wl-border)] bg-[var(--wl-bar)] px-4 py-2.5">
        <button type="button" onClick={() => { playheadBarRef.current = 0; setPlayheadBar(0); }} className="p-2">
          <SkipBack className="h-5 w-5" />
        </button>
        <button type="button" onClick={togglePlayback} className="p-2 text-[var(--wl-accent)]">
          {isPlaying ? <Pause className="h-6 w-6 fill-current" /> : <Play className="h-6 w-6 fill-current" />}
        </button>
        <button
          type="button"
          onClick={() => void toggleRecord()}
          className={`flex h-12 w-12 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg ${
            isRecording ? "animate-pulse ring-4 ring-rose-400/50" : ""
          }`}
        >
          {isRecording ? <Square className="h-5 w-5 fill-current" /> : <Mic className="h-5 w-5" />}
        </button>
        <button type="button" onClick={() => setLoopEnabled((v) => !v)} className={`p-2 ${loopEnabled ? "text-[var(--wl-accent)]" : ""}`}>
          <Repeat className="h-5 w-5" />
        </button>
        <button type="button" onClick={() => setSettingsMenuOpen(true)} className="p-2">
          <Settings className="h-5 w-5" />
        </button>
      </div>

      {/* FX PICKER MODAL */}
      {fxPickerOpen && (
        <div className="fixed inset-0 z-[145] flex items-center justify-center bg-black/70 p-4" onClick={() => setFxPickerOpen(false)}>
          <div className="w-full max-w-lg rounded-xl border border-[var(--wl-border)] bg-[var(--wl-panel)] p-4 shadow-2xl space-y-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold">Add Effect to {selectedTrack?.name}</span>
              <button type="button" onClick={() => setFxPickerOpen(false)} className="cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-80 overflow-y-auto">
              {allPlugins.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => handleAddFxModule(pl.id)}
                  className="rounded-lg border border-[var(--wl-border)] bg-[var(--wl-surface)] p-2.5 text-left hover:border-[var(--wl-accent)] hover:bg-[var(--wl-panel-alt)] cursor-pointer"
                >
                  <div className="text-[12px] font-bold text-[var(--wl-text)] truncate">{pl.name}</div>
                  <div className="text-[10px] text-[var(--wl-text-dim)]">{pl.category}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* NOTES DRAWER */}
      {notesOpen && (
        <div className="fixed right-3 bottom-12 z-[130] w-72 rounded-xl border border-[var(--wl-border)] bg-[var(--wl-panel)] p-3 shadow-2xl space-y-2">
          <div className="flex items-center justify-between text-xs font-bold">
            <span>Song Notes & Lyrics</span>
            <button type="button" onClick={() => setNotesOpen(false)} className="cursor-pointer"><X className="h-3.5 w-3.5" /></button>
          </div>
          <textarea
            rows={8}
            value={notesText}
            onChange={(e) => setNotesText(e.target.value)}
            placeholder="Write lyrics, mix notes, or chord progressions..."
            className="w-full rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] p-2 text-xs outline-none focus:border-[var(--wl-accent)]"
          />
        </div>
      )}

      <WitaneSettingsMenu
        open={settingsMenuOpen}
        onClose={() => setSettingsMenuOpen(false)}
        prefs={prefs}
        onUpdatePrefs={setPrefs}
        onOpenModal={(m) => setSettingsModal(m)}
      />

      <WitaneSettingsModalHost
        modal={settingsModal}
        onClose={() => setSettingsModal(null)}
        prefs={prefs}
        onUpdatePrefs={setPrefs}
        onOpenBandLabImport={() => setBandLabOpen(true)}
      />

      <BandLabImportModal
        open={bandLabOpen}
        onClose={() => setBandLabOpen(false)}
        onImportComplete={handleBandLabImport}
      />

      <InviteCollaboratorsModal
        open={collabOpen}
        onClose={() => setCollabOpen(false)}
        projectId={projectId}
        projectName={projectName}
        collabCode={collabCode}
        bpm={bpm}
        musicalKey={musicalKey}
        tracks={tracks}
      />

      {banner && (
        <div className="fixed bottom-12 left-1/2 -translate-x-1/2 z-[160] rounded-lg border border-[var(--wl-accent)] bg-[var(--wl-panel)] px-4 py-1.5 text-xs font-semibold shadow-xl">
          {banner}
        </div>
      )}
    </div>
  );
}

function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numCh = buffer.numberOfChannels;
  const length = buffer.length * numCh * 2;
  const ab = new ArrayBuffer(44 + length);
  const view = new DataView(ab);
  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
  };
  writeStr(0, "RIFF");
  view.setUint32(4, 36 + length, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numCh, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * numCh * 2, true);
  view.setUint16(32, numCh * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, length, true);
  let pos = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let ch = 0; ch < numCh; ch++) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
      view.setInt16(pos, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      pos += 2;
    }
  }
  return new Blob([ab], { type: "audio/wav" });
}

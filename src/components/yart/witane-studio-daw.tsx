/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AudioLines,
  CloudUpload,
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
import { useAuth } from "@/components/yart/auth-provider";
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
  mergeTrackDelta,
  openCollabTransport,
  type CollabSyncEvent,
  type CollabTransportHandle,
  type RemotePeerPresence,
} from "@/lib/collab-sync";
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
import { WitaneKnob } from "@/components/yart/witane-knob";
import {
  DRUM_LANES,
  DrumMachinePanel,
  FxEffectsPanel,
  InTunePanel,
  InstrumentPanel,
  MASTERING_CARDS,
  MasteringPanel,
  MixerConsolePanel,
  NoteEditorPanel,
  starterDrumPattern,
} from "@/components/yart/witane-bottom-panels";
import { BandLabImportModal } from "@/components/yart/studio/bandlab-import-modal";
import { InviteCollaboratorsModal } from "@/components/yart/invite-collaborators-modal";

type DockTab = "intune" | "instrument" | "drums" | "sampler" | "fx" | "note" | "mixer" | "mastering";
type TopMenu = null | "file" | "edit" | "track" | "tools";

const TOTAL_BARS = 128;
const TRACK_COLORS = ["#1FD8EE", "#F59E0B", "#F97316", "#C084FC", "#22C55E", "#EC4899", "#38BDF8"];
const KEYS = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

const KEY_TO_MIDI: Record<string, number> = {
  a: 48, w: 49, s: 50, e: 51, d: 52, f: 53, t: 54, g: 55, y: 56, h: 57, u: 58, j: 59,
  k: 60, o: 61, l: 62, p: 63, ";": 64,
};

function computeBufferPeaks(buffer: AudioBuffer, bars = 160): number[] {
  const ch = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(ch.length / bars));
  const out: number[] = [];
  for (let i = 0; i < bars; i++) {
    const start = i * blockSize;
    let peak = 0;
    const stride = Math.max(1, Math.floor(blockSize / 32));
    for (let j = 0; j < blockSize && start + j < ch.length; j += stride) {
      const v = Math.abs(ch[start + j]);
      if (v > peak) peak = v;
    }
    out.push(Math.min(1, Math.max(0.06, peak)));
  }
  return out;
}

function createTrack(kind: TrackKind, index: number, customName?: string): DawTrack {
  const defaultName =
    customName ||
    (kind === "audio"
      ? `Voice ${index + 1}`
      : kind === "drums"
        ? "Drums"
        : kind === "sampler"
          ? "Sampler"
          : kind === "bass"
            ? "808 Bass"
            : kind === "guitar"
              ? "Guitar / Bass"
              : "Studio Piano");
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
    instrumentPatchId: kind === "bass" ? "bass" : kind === "guitar" ? "guitar" : "piano",
    drumPattern: kind === "drums" ? starterDrumPattern("trap") : undefined,
    midiNotes: [],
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
  const { user } = useAuth();

  const [prefs, setPrefs] = useState<WitanePrefs>(DEFAULT_WITANE_PREFS);
  const [projectId, setProjectId] = useState<string>(() => `proj-${Date.now()}`);
  const [projectName, setProjectName] = useState("New project");
  const [lastSavedLabel, setLastSavedLabel] = useState("Never");
  const [bpm, setBpm] = useState(120);
  const [timeSig, setTimeSig] = useState("4 / 4");
  const [musicalKey, setMusicalKey] = useState("C Minor");
  const [collabCode, setCollabCode] = useState("YART-LIVE");
  const [tracks, setTracks] = useState<DawTrack[]>(() => [createTrack("audio", 0, "Voice 1")]);
  const [selectedTrackId, setSelectedTrackId] = useState<string>("");
  const [armedTrackId, setArmedTrackId] = useState<string>("");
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
  const [remotePeers, setRemotePeers] = useState<RemotePeerPresence[]>([]);

  // Undo/Redo history
  const [undoStack, setUndoStack] = useState<DawTrack[][]>([]);
  const [redoStack, setRedoStack] = useState<DawTrack[][]>([]);

  // Refs for rock-solid audio clock & live collab
  const tracksRef = useRef<DawTrack[]>(tracks);
  const bpmRef = useRef(bpm);
  const loopEnabledRef = useRef(loopEnabled);
  const loopBarsRef = useRef(loopBars);
  const metronomeRef = useRef(metronomeOn);
  const playheadBarRef = useRef(playheadBar);
  const fxIdCounterRef = useRef(1);
  const clientTabIdRef = useRef<string>("tab-local");
  const collabHandleRef = useRef<CollabTransportHandle | null>(null);
  const localRecTrackIdRef = useRef<string | null>(null);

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

  const myHandle = user?.handle ? `@${user.handle}` : "@you";

  const flashBanner = useCallback((msg: string) => {
    setBanner(msg);
    setTimeout(() => setBanner((cur) => (cur === msg ? null : cur)), 3200);
  }, []);

  const pushUndo = useCallback((snapshot: DawTrack[]) => {
    setUndoStack((prev) => [...prev.slice(-24), snapshot]);
    setRedoStack([]);
  }, []);

  const broadcastTrackUpsert = useCallback(
    (track: DawTrack) => {
      collabHandleRef.current?.send({
        type: "track-upsert",
        senderId: clientTabIdRef.current,
        collabCode,
        sentAt: Date.now(),
        track: { ...track, updatedAtMs: Date.now(), lastEditedBy: myHandle },
      });
    },
    [collabCode, myHandle],
  );

  const mutateTracks = useCallback(
    (updater: (prev: DawTrack[]) => DawTrack[], recordUndo = true) => {
      setTracks((prev) => {
        if (recordUndo) pushUndo(prev);
        return updater(prev);
      });
    },
    [pushUndo],
  );

  // =========================================================================
  // LIVE MULTIPLAYER COLLAB TRANSPORT (Supabase Realtime + BroadcastChannel)
  // =========================================================================
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (clientTabIdRef.current === "tab-local") {
      clientTabIdRef.current = `tab-${Math.random().toString(36).slice(2, 8)}`;
    }
    const handle = openCollabTransport(collabCode, clientTabIdRef.current, (ev: CollabSyncEvent) => {
      if (ev.type === "track-upsert") {
        setTracks((prev) => mergeTrackDelta(prev, ev.track, localRecTrackIdRef.current));
        flashBanner(`Synced ${ev.track.lastEditedBy ?? "collab"} → ${ev.track.name}`);
      } else if (ev.type === "track-delete") {
        if (localRecTrackIdRef.current === ev.trackId) return;
        setTracks((prev) => prev.filter((t) => t.id !== ev.trackId));
      } else if (ev.type === "live-rec-start") {
        setTracks((prev) =>
          mergeTrackDelta(
            prev,
            {
              ...ev.track,
              isLiveRecording: true,
              recordingBy: ev.authorHandle,
              livePeaks: ev.track.livePeaks ?? [],
              liveProgressBars: 0.15,
            },
            localRecTrackIdRef.current,
          ),
        );
        flashBanner(`${ev.authorHandle} is laying vocals live (silent until you play)`);
      } else if (ev.type === "live-rec-chunk") {
        setTracks((prev) =>
          prev.map((t) =>
            t.id === ev.trackId
              ? {
                  ...t,
                  isLiveRecording: true,
                  recordingBy: ev.authorHandle,
                  livePeaks: ev.peaks,
                  liveProgressBars: ev.progressBars,
                  clips: t.clips.map((c, idx) =>
                    idx === 0 ? { ...c, lengthBars: Math.max(0.25, ev.progressBars) } : c,
                  ),
                }
              : t,
          ),
        );
      } else if (ev.type === "live-rec-finish") {
        setTracks((prev) =>
          prev.map((t) =>
            t.id === ev.trackId
              ? {
                  ...t,
                  isLiveRecording: false,
                  recordingBy: undefined,
                  audioDataUrl: ev.audioDataUrl ?? t.audioDataUrl,
                  audioUrl: ev.audioDataUrl ?? t.audioUrl,
                  clips: t.clips.map((c, idx) =>
                    idx === 0
                      ? { ...c, lengthBars: Math.max(0.25, ev.lengthBars), audioUrl: ev.audioDataUrl ?? c.audioUrl }
                      : c,
                  ),
                }
              : t,
          ),
        );
        flashBanner(`${ev.authorHandle} finished vocal take — hit Play to listen`);
      } else if (ev.type === "presence") {
        setRemotePeers((prev) => {
          const filtered = prev.filter((p) => p.senderId !== ev.senderId && Date.now() - p.lastSeen < 14000);
          return [
            ...filtered,
            {
              senderId: ev.senderId,
              handle: ev.handle,
              name: ev.name,
              color: ev.color,
              editingTrackId: ev.editingTrackId,
              isRecording: ev.isRecording,
              lastSeen: Date.now(),
            },
          ];
        });
      }
    });
    collabHandleRef.current = handle;

    const ping = () => {
      handle.send({
        type: "presence",
        senderId: clientTabIdRef.current,
        collabCode,
        handle: myHandle,
        name: user?.displayName || myHandle,
        color: "#1FD8EE",
        editingTrackId: null,
        isRecording: Boolean(localRecTrackIdRef.current),
        sentAt: Date.now(),
      });
    };
    ping();
    const timer = window.setInterval(ping, 4500);
    return () => {
      window.clearInterval(timer);
      handle.close();
      collabHandleRef.current = null;
    };
  }, [collabCode, flashBanner, myHandle]);

  // Load theme & project from URL query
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
        setArmedTrackId(firstTrack.id);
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
          const loadedTracks = localFound.tracks.length > 0 ? localFound.tracks : [createTrack("audio", 0)];
          setTracks(loadedTracks);
          setSelectedTrackId(loadedTracks[0]?.id ?? "");
          setArmedTrackId(loadedTracks[0]?.id ?? "");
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
          const loadedTracks = cloud.tracks.length > 0 ? cloud.tracks : [createTrack("audio", 0)];
          setTracks(loadedTracks);
          setSelectedTrackId(loadedTracks[0]?.id ?? "");
          setArmedTrackId(loadedTracks[0]?.id ?? "");
          setLastSavedLabel(cloud.updatedAt || "Cloud synced");
        });
      }
    } else {
      void Promise.resolve().then(() => {
        if (!active) return;
        const firstId = tracksRef.current[0]?.id || "";
        setSelectedTrackId((cur) => cur || firstId);
        setArmedTrackId((cur) => cur || firstId);
      });
    }

    return () => {
      active = false;
    };
  }, [searchParams]);

  // Hydrate all clip & track audio buffers in parallel batches of 6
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
              // ignore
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
  // SAMPLE-ACCURATE WEB AUDIO SCHEDULER (ZERO DROPOUTS)
  // =========================================================================
  const scheduleAllAudioFromBar = useCallback(async (fromBar: number) => {
    const ctx = yartAudio.ensureContext();
    if (!ctx) return;
    if (ctx.state === "suspended") {
      try {
        await ctx.resume();
      } catch {
        // ignore
      }
    }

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
      if (track.kind !== "audio" || track.isLiveRecording) continue;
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
          yartAudio.playAudioBufferClip(
            buf,
            effVol,
            track.pan,
            track.fxChain,
            sampleBase + (fromSec - clipStartSec),
            clipEndSec - fromSec,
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
          yartAudio.playAudioBufferClip(
            buf,
            effVol,
            track.pan,
            track.fxChain,
            sampleBase,
            clipEndSec - clipStartSec,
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
            originCtx + (clipStartSec - fromSec),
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
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  }, []);

  const startPlayback = useCallback(
    async (startAtBar?: number) => {
      const targetBar = startAtBar ?? playheadBarRef.current;
      playheadBarRef.current = targetBar;
      setPlayheadBar(targetBar);
      await scheduleAllAudioFromBar(targetBar);
      setIsPlaying(true);
    },
    [scheduleAllAudioFromBar],
  );

  const togglePlayback = useCallback(() => {
    if (isPlaying) stopPlayback();
    else void startPlayback();
  }, [isPlaying, startPlayback, stopPlayback]);

  // 60fps audio-clock-locked playhead + Drum + MIDI Note playback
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
            const audible = anySolo ? trk.solo : !trk.muted;
            if (!audible) continue;
            if (trk.kind === "drums" && trk.drumPattern) {
              const hasClip =
                trk.clips.length === 0 ||
                trk.clips.some((c) => barIdx >= c.startBar && barIdx < c.startBar + c.lengthBars);
              if (!hasClip) continue;
              for (const lane of DRUM_LANES) {
                if (trk.drumPattern[lane.key][stepInBar]) {
                  yartAudio.triggerVoice(lane.inst, stepInBar, trk.volume, false, trk.pan);
                }
              }
            } else if ((trk.kind === "synth" || trk.kind === "bass" || trk.kind === "guitar") && trk.midiNotes?.length) {
              const voice =
                trk.instrumentPatchId === "bass"
                  ? "bass808"
                  : trk.instrumentPatchId === "guitar"
                    ? "guitar"
                    : trk.instrumentPatchId === "synth"
                      ? "synthLead"
                      : trk.instrumentPatchId === "pad"
                        ? "pad"
                        : "piano";
              for (const n of trk.midiNotes) {
                if (n.step === stepInBar) {
                  yartAudio.triggerInstrumentNote(n.midi, voice, trk.volume, trk.pan, trk.fxChain, trk.autoPitch);
                }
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

  // Apply master volume, mastering preset, and live track Mute/Solo/Vol/Pan buses
  useEffect(() => {
    yartAudio.setMasterVolume(masterVol);
  }, [masterVol]);

  useEffect(() => {
    const anySolo = tracks.some((t) => t.solo);
    const gainScale = tracks.length > 10 ? 6 / tracks.length : 1;
    for (const t of tracks) {
      const audible = anySolo ? t.solo : !t.muted;
      yartAudio.updateTrackMix(t.id, t.volume * gainScale, t.pan, audible);
    }
  }, [tracks]);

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
    if (!selectedTrack) return null;
    return selectedTrack.clips.find((c) => c.id === selectedClipId) ?? selectedTrack.clips[0] ?? null;
  }, [selectedTrack, selectedClipId]);

  const updateTrackAndSync = useCallback(
    (trackId: string, patch: Partial<DawTrack>, recordUndo = false) => {
      let updated: DawTrack | null = null;
      mutateTracks(
        (prev) =>
          prev.map((t) => {
            if (t.id !== trackId) return t;
            updated = { ...t, ...patch };
            return updated;
          }),
        recordUndo,
      );
      if (updated) broadcastTrackUpsert(updated);
    },
    [broadcastTrackUpsert, mutateTracks],
  );

  // Live Vocal Recording + Silent Live Collab Broadcast
  const toggleRecord = useCallback(async () => {
    if (isRecording) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      setIsRecording(false);
      localRecTrackIdRef.current = null;
      stopPlayback();
      return;
    }

    const armed = tracksRef.current.find((t) => t.id === armedTrackId && t.kind === "audio");
    const targetTrack =
      armed ??
      (selectedTrack && selectedTrack.kind === "audio"
        ? selectedTrack
        : tracksRef.current.find((t) => t.kind === "audio"));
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
      localRecTrackIdRef.current = targetTrack.id;

      // Broadcast live-rec-start to collaborators (silent to them until played!)
      collabHandleRef.current?.send({
        type: "live-rec-start",
        senderId: clientTabIdRef.current,
        collabCode,
        sentAt: Date.now(),
        authorHandle: myHandle,
        startBar,
        track: {
          ...targetTrack,
          clips: [...targetTrack.clips, { id: clipId, name: `${myHandle} Live`, startBar, lengthBars: 0.25 }],
        },
      });

      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) recChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const meta = recMetaRef.current;
        recMetaRef.current = null;
        localRecTrackIdRef.current = null;
        setIsRecording(false);
        if (!meta || recChunksRef.current.length === 0) return;

        const blob = new Blob(recChunksRef.current, { type: rec.mimeType || "audio/webm" });
        await saveAudioBlob(meta.clipId, blob);
        const ctx = yartAudio.ensureContext();
        let lengthBars = Math.max(0.5, (performance.now() - meta.startedAt) / 1000 / ((60 / bpmRef.current) * 4));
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
        collabHandleRef.current?.send({
          type: "live-rec-finish",
          senderId: clientTabIdRef.current,
          collabCode,
          sentAt: Date.now(),
          trackId: meta.trackId,
          authorHandle: myHandle,
          lengthBars,
          finalPeaks: [],
        });
        flashBanner(`Recorded take onto ${targetTrack.name}`);
      };

      mediaRecorderRef.current = rec;
      rec.start(120);
      setIsRecording(true);
      startPlayback(startBar);
    } catch {
      flashBanner("Microphone access denied. Allow mic permission to record.");
    }
  }, [armedTrackId, flashBanner, isRecording, mutateTracks, myHandle, selectedTrack, startPlayback, stopPlayback]);

  // Save project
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

  // Slice clip at playhead (S)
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

    const nextClips = selectedTrack.clips.flatMap((c) =>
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
    );
    updateTrackAndSync(selectedTrack.id, { clips: nextClips }, true);
    flashBanner("Sliced clip at playhead");
  }, [bpm, flashBanner, peaksByClip, selectedClip, selectedTrack, updateTrackAndSync]);

  // Import local audio files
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
      broadcastTrackUpsert(newTrack);
      setSelectedTrackId(newTrack.id);
      setSelectedClipId(clipId);
    }
    flashBanner(`Imported ${files.length} audio file${files.length === 1 ? "" : "s"}`);
  };

  // Global keyboard shortcuts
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
        updateTrackAndSync(
          selectedTrack.id,
          { clips: selectedTrack.clips.filter((c) => c.id !== selectedClip.id) },
          true,
        );
        setSelectedClipId(null);
        return;
      }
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
    octaveOffset,
    scheduleAllAudioFromBar,
    selectedClip,
    selectedTrack,
    togglePlayback,
    toggleRecord,
    typingKbdOn,
    updateTrackAndSync,
  ]);

  const handleAddTrack = (kind: TrackKind, label?: string) => {
    const newTrk = createTrack(kind, tracks.length, label);
    mutateTracks((prev) => [...prev, newTrk]);
    broadcastTrackUpsert(newTrk);
    setSelectedTrackId(newTrk.id);
    if (kind === "audio") setArmedTrackId(newTrk.id);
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
    updateTrackAndSync(selectedTrack.id, { fxChain: [...(selectedTrack.fxChain ?? []), mod] }, true);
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
  const currentStepInBar = Math.floor(playheadBar * 16) % 16;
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

      {/* 1. TOP MENU BAR (Exact WitAnE-Studio Bar) */}
      <header className="relative z-40 flex h-9 shrink-0 items-center justify-between border-b border-[var(--wl-border)]/80 bg-[var(--wl-bar)] px-2 text-[12px]">
        <div className="flex items-center gap-1">
          <Link href="/" className="flex items-center gap-1.5 pr-2 font-bold">
            <img src="/images/yartlab-mark.png" alt="YartLab" className="h-6 w-6 rounded object-contain" />
            <span className="hidden sm:inline text-[14px]">
              Yart<span className="text-[var(--wl-accent)]">Lab</span>
            </span>
          </Link>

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
                            <button
                              type="button"
                              onClick={() => {
                                setOpenTopMenu(null);
                                mutateTracks((prev) => prev.filter((t) => t.id !== selectedTrack.id));
                                collabHandleRef.current?.send({
                                  type: "track-delete",
                                  senderId: clientTabIdRef.current,
                                  collabCode,
                                  sentAt: Date.now(),
                                  trackId: selectedTrack.id,
                                });
                              }}
                              className="flex w-full px-3 py-1.5 text-left text-rose-300 hover:bg-rose-950/50 cursor-pointer"
                            >
                              Delete selected track
                            </button>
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

        {/* Center Project Name + Live Collab Peer Count */}
        <div className="hidden md:flex items-center gap-2">
          <input
            type="text"
            value={projectName}
            onChange={(e) => setProjectName(e.target.value)}
            className="w-48 rounded border border-transparent bg-transparent px-2 py-0.5 text-center text-[12px] font-semibold text-[var(--wl-text)] hover:border-[var(--wl-border)] focus:border-[var(--wl-accent)] focus:bg-[var(--wl-surface)] outline-none"
          />
          {hydratingCount > 0 && (
            <span className="rounded bg-[var(--wl-panel-alt)] px-2 py-0.5 text-[10px] font-mono text-[var(--wl-accent)] animate-pulse">
              Loading {hydratingCount} stems…
            </span>
          )}
          {remotePeers.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/50 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              {remotePeers.length + 1} Live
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

      {/* 2. TRANSPORT BAR (Desktop) */}
      <div className="hidden md:flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[var(--wl-border)]/80 bg-[var(--wl-surface)] px-2.5">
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
              className="w-12 bg-transparent px-1.5 text-center font-mono font-bold outline-none"
            />
            <span className="pr-2 text-[10px] text-[var(--wl-text-muted)]">bpm</span>
            <select
              value={timeSig}
              onChange={(e) => setTimeSig(e.target.value)}
              className="h-full border-l border-[var(--wl-border)] bg-[var(--wl-panel)] px-1.5 font-mono text-[11px] outline-none cursor-pointer"
            >
              {["2 / 4", "3 / 4", "4 / 4", "6 / 8", "7 / 4"].map((sig) => (
                <option key={sig} value={sig}>
                  {sig}
                </option>
              ))}
            </select>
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

        {/* Center Transport */}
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
            <Users className="h-3.5 w-3.5 text-[var(--wl-accent)]" />
            <span>Collab</span>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
          </button>
        </div>

        {/* Right Master Volume */}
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

      {/* 3. TRACKS & TIMELINE AREA */}
      <div className={`flex flex-1 min-h-0 flex-col ${mobileSection !== "tracks" ? "hidden md:flex" : "flex"}`}>
        <div className="flex h-8 shrink-0 items-center border-b border-[var(--wl-border)]/70 bg-[var(--wl-bar)]/80">
          <div className="relative flex w-48 md:w-60 shrink-0 items-center gap-1.5 border-r border-[var(--wl-border)]/70 px-2">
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
                        else if (opt.id === "drums") handleAddTrack("drums", "Drums");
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
              Auto {snapEnabled ? "Snap" : "Off"}
            </button>
            <button type="button" onClick={() => setZoomBarWidth((w) => Math.max(24, w - 12))} className="px-1.5 font-bold hover:text-[var(--wl-accent)] cursor-pointer">−</button>
            <input type="range" min={24} max={180} value={zoomBarWidth} onChange={(e) => setZoomBarWidth(Number(e.target.value))} className="wl-slider w-20" />
            <button type="button" onClick={() => setZoomBarWidth((w) => Math.min(180, w + 12))} className="px-1.5 font-bold hover:text-[var(--wl-accent)] cursor-pointer">+</button>
            <button type="button" onClick={() => setZoomBarWidth(64)} className="text-[var(--wl-text-muted)] hover:text-white cursor-pointer">Fit</button>
          </div>
        </div>

        {/* Scrollable Track Rows + Timeline Grid (Pinch/Ctrl-wheel zooms tracks!) */}
        <div
          className="flex flex-1 min-h-0 overflow-auto"
          onWheel={(e) => {
            if (e.ctrlKey || e.metaKey) {
              e.preventDefault();
              setZoomBarWidth((w) => Math.max(24, Math.min(180, Math.round(w - e.deltaY * 0.15))));
            }
          }}
        >
          <div className="flex flex-col" style={{ minWidth: 240 + TOTAL_BARS * zoomBarWidth }}>
            {/* Bar Ruler */}
            <div className="sticky top-0 z-20 flex h-6 border-b border-[var(--wl-border)]/70 bg-[var(--wl-surface)]">
              <div className="sticky left-0 z-30 w-48 md:w-60 shrink-0 border-r border-[var(--wl-border)]/70 bg-[var(--wl-surface)] px-2.5 flex items-center text-[10px] font-mono text-[var(--wl-text-dim)]">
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
                const isArmed = armedTrackId === trk.id;
                return (
                  <div
                    key={trk.id}
                    onClick={() => setSelectedTrackId(trk.id)}
                    className={`flex h-[84px] border-b border-[var(--wl-border)]/50 ${
                      isSelected ? "bg-[var(--wl-panel)]/35" : "bg-transparent"
                    }`}
                  >
                    {/* Sticky Left Track Header (Exact WitAnE Strip: M/S, +Fx, Rec Arm, Pan Knob, Vol Slider) */}
                    <div
                      className={`sticky left-0 z-20 flex w-48 md:w-60 shrink-0 flex-col justify-between border-r border-[var(--wl-border)]/70 p-2 ${
                        isSelected ? "bg-[var(--wl-panel)]" : "bg-[var(--wl-surface)]"
                      }`}
                      style={{ borderLeft: `3px solid ${trk.color}` }}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <div className="flex items-center gap-1 min-w-0">
                          <span className="font-mono text-[10px] text-[var(--wl-text-dim)]">
                            {String(idx + 1).padStart(2, "0")}.
                          </span>
                          <span className="truncate text-[12px] font-bold">{trk.name}</span>
                          {trk.isLiveRecording && (
                            <span className="rounded bg-rose-600/80 px-1 text-[8px] font-bold text-white animate-pulse">
                              LIVE
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateTrackAndSync(trk.id, { muted: !trk.muted });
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
                              updateTrackAndSync(trk.id, { solo: !trk.solo });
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
                                collabHandleRef.current?.send({
                                  type: "track-delete",
                                  senderId: clientTabIdRef.current,
                                  collabCode,
                                  sentAt: Date.now(),
                                  trackId: trk.id,
                                });
                              }}
                              title="Delete track"
                              className="h-5 w-5 flex items-center justify-center rounded text-[var(--wl-text-dim)] hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex flex-1 flex-col gap-1">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedTrackId(trk.id);
                                setDockTab("fx");
                              }}
                              className="flex-1 rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--wl-text-muted)] hover:border-[var(--wl-accent)] hover:text-[var(--wl-accent)] cursor-pointer"
                            >
                              + Fx {(trk.fxChain?.length ?? 0) > 0 ? `(${trk.fxChain!.length})` : ""}
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setArmedTrackId(trk.id);
                                setSelectedTrackId(trk.id);
                              }}
                              title="Arm track for recording"
                              className={`flex h-5 w-5 items-center justify-center rounded border cursor-pointer ${
                                isArmed
                                  ? "border-rose-400 bg-rose-600/30"
                                  : "border-[var(--wl-border)] bg-[var(--wl-surface)]"
                              }`}
                            >
                              <span
                                className={`h-2.5 w-2.5 rounded-full ${
                                  isArmed ? "bg-rose-500 shadow-[0_0_6px_#f43f5e]" : "bg-rose-900"
                                }`}
                              />
                            </button>
                          </div>
                          <div className="flex items-center gap-1">
                            <input
                              type="range"
                              min={0}
                              max={1.2}
                              step={0.01}
                              value={trk.volume}
                              onClick={(e) => e.stopPropagation()}
                              onChange={(e) => {
                                const vol = Number(e.target.value);
                                updateTrackAndSync(trk.id, { volume: vol });
                                yartAudio.updateTrackMix(trk.id, vol, trk.pan, !trk.muted);
                              }}
                              className="wl-slider flex-1"
                            />
                            <span className="w-8 text-right font-mono text-[9px] text-[var(--wl-text-dim)]">
                              {gainToDbLabel(trk.volume)}
                            </span>
                          </div>
                        </div>

                        {/* Rotary Pan Knob (L / R) */}
                        <WitaneKnob
                          size={28}
                          value={trk.pan}
                          min={-1}
                          max={1}
                          defaultValue={0}
                          onChange={(pan) => {
                            updateTrackAndSync(trk.id, { pan });
                            yartAudio.updateTrackMix(trk.id, trk.volume, pan, !trk.muted);
                          }}
                        />
                      </div>
                    </div>

                    {/* Right Track Lane with Grid + Draggable & Edge-Resizable Clips + Aligned Playhead */}
                    <div
                      className="relative flex-1 cursor-crosshair"
                      style={{
                        width: TOTAL_BARS * zoomBarWidth,
                        backgroundImage: `linear-gradient(to right, var(--wl-grid-bar) 1px, transparent 1px), linear-gradient(to right, var(--wl-grid-line) 1px, transparent 1px)`,
                        backgroundSize: `${zoomBarWidth}px 100%, ${zoomBarWidth / 4}px 100%`,
                      }}
                      onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const clickedBar = Math.max(0, Math.min(TOTAL_BARS, (e.clientX - rect.left) / zoomBarWidth));
                        const nextBar = snapEnabled ? Math.round(clickedBar * 4) / 4 : clickedBar;
                        playheadBarRef.current = nextBar;
                        setPlayheadBar(nextBar);
                        if (isPlaying) void scheduleAllAudioFromBar(nextBar);
                      }}
                    >
                      {/* Live growing red recording region when recording on this track */}
                      {isRecording && armedTrackId === trk.id && (
                        <div
                          className="pointer-events-none absolute top-1.5 bottom-1.5 rounded-md border border-rose-400 bg-rose-600/35 animate-pulse flex items-center px-2 text-[10px] font-bold text-rose-100"
                          style={{
                            left: Math.min(playheadBar, Math.max(0, playheadBar - 0.1)) * zoomBarWidth,
                            width: Math.max(24, zoomBarWidth * 0.5),
                          }}
                        >
                          REC…
                        </div>
                      )}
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
                                const curTrk = tracksRef.current.find((t) => t.id === trk.id);
                                if (curTrk) broadcastTrackUpsert(curTrk);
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
                            className="group/clip absolute top-1.5 bottom-1.5 rounded-md border overflow-hidden cursor-grab active:cursor-grabbing flex flex-col"
                          >
                            <div
                              className="px-1.5 py-0.5 text-[10px] font-bold truncate"
                              style={{ backgroundColor: `${trk.color}55`, color: "#ffffff" }}
                            >
                              {clip.name}
                            </div>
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
                            {/* Right-edge trim/resize handle */}
                            <div
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                const startX = e.clientX;
                                const origLen = clip.lengthBars;
                                const onMove = (me: MouseEvent) => {
                                  const deltaBars = (me.clientX - startX) / zoomBarWidth;
                                  const rawLen = Math.max(0.25, Math.min(TOTAL_BARS - clip.startBar, origLen + deltaBars));
                                  const nextLen = snapEnabled ? Math.max(0.25, Math.round(rawLen * 4) / 4) : Number(rawLen.toFixed(3));
                                  setTracks((prev) =>
                                    prev.map((t) =>
                                      t.id === trk.id
                                        ? { ...t, clips: t.clips.map((c) => (c.id === clip.id ? { ...c, lengthBars: nextLen } : c)) }
                                        : t,
                                    ),
                                  );
                                };
                                const onUp = () => {
                                  window.removeEventListener("mousemove", onMove);
                                  window.removeEventListener("mouseup", onUp);
                                  const curTrk = tracksRef.current.find((t) => t.id === trk.id);
                                  if (curTrk) broadcastTrackUpsert(curTrk);
                                };
                                window.addEventListener("mousemove", onMove);
                                window.addEventListener("mouseup", onUp);
                              }}
                              className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize bg-white/0 hover:bg-white/40"
                            />
                          </div>
                        );
                      })}

                      {/* Per-lane aligned playhead line (never drifts over sticky track headers!) */}
                      <div
                        className="pointer-events-none absolute top-0 bottom-0 z-20 w-[2px] bg-[var(--wl-accent)] shadow-[0_0_8px_var(--wl-accent)]"
                        style={{ left: playheadBar * zoomBarWidth }}
                      />
                    </div>
                  </div>
                );
              })}

              {/* Empty Timeline Dropzone */}
              {tracks.every((t) => t.clips.length === 0) && (
                <div className="pointer-events-none sticky left-64 mt-4 ml-4 mr-4 flex max-w-2xl items-center justify-between rounded-lg border border-dashed border-[var(--wl-accent)]/70 bg-[var(--wl-surface)]/50 px-6 py-5">
                  <div className="space-y-1">
                    <div className="text-[13px] font-bold text-[var(--wl-text)]">
                      Press R to record, or drop audio files here
                    </div>
                    <div className="text-[11px] text-[var(--wl-text-muted)]">
                      Coming from BandLab? File → Import from BandLab brings your full songs in.
                    </div>
                  </div>
                  <img src="/images/yartlab-mark.png" alt="YartLab" className="h-14 w-14 rounded-xl object-contain opacity-90" />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 4. BOTTOM DOCKED STUDIO WORKSPACE (Exact 1:1 WitAnE Panels) */}
      <div
        className={`flex shrink-0 flex-col border-t border-[var(--wl-border)] bg-[var(--wl-surface)] ${
          mobileSection === "tracks" ? "hidden md:flex h-[270px]" : "flex flex-1"
        }`}
      >
        <div className="flex-1 min-h-0 overflow-auto p-3">
          {dockTab === "intune" && selectedTrack && (
            <InTunePanel
              track={selectedTrack}
              metronomeOn={metronomeOn}
              onToggleMetronome={() => setMetronomeOn((v) => !v)}
              onUpdateTrack={(patch) => updateTrackAndSync(selectedTrack.id, patch)}
              onFlash={flashBanner}
            />
          )}

          {dockTab === "instrument" && (
            <InstrumentPanel
              track={selectedTrack}
              octaveOffset={octaveOffset}
              onChangeOctave={setOctaveOffset}
              typingOn={typingKbdOn}
              onToggleTyping={() => setTypingKbdOn((v) => !v)}
              onChangePatch={(patchId) => {
                if (selectedTrack) updateTrackAndSync(selectedTrack.id, { instrumentPatchId: patchId });
              }}
              onNotePlay={(midi, vel, chords) => {
                const voice =
                  selectedTrack?.instrumentPatchId === "bass"
                    ? "bass808"
                    : selectedTrack?.instrumentPatchId === "guitar"
                      ? "guitar"
                      : selectedTrack?.instrumentPatchId === "synth"
                        ? "synthLead"
                        : selectedTrack?.instrumentPatchId === "pad"
                          ? "pad"
                          : "piano";
                yartAudio.triggerInstrumentNote(midi, voice, vel, selectedTrack?.pan ?? 0, selectedTrack?.fxChain);
                if (chords) {
                  yartAudio.triggerInstrumentNote(midi + 3, voice, vel * 0.85, selectedTrack?.pan ?? 0, selectedTrack?.fxChain);
                  yartAudio.triggerInstrumentNote(midi + 7, voice, vel * 0.85, selectedTrack?.pan ?? 0, selectedTrack?.fxChain);
                }
              }}
            />
          )}

          {dockTab === "drums" && (
            <DrumMachinePanel
              drumTrack={tracks.find((t) => t.kind === "drums") ?? selectedTrack}
              currentStepInBar={currentStepInBar}
              isPlaying={isPlaying}
              onUpdatePattern={(nextPat: DrumRows) => {
                const target = tracks.find((t) => t.kind === "drums") ?? selectedTrack;
                if (!target) return;
                updateTrackAndSync(target.id, { kind: "drums", drumPattern: nextPat }, true);
              }}
              onAddPatternToSong={(letter) => {
                const target = tracks.find((t) => t.kind === "drums") ?? selectedTrack;
                if (!target) return;
                const endBar = target.clips.reduce((acc, c) => Math.max(acc, c.startBar + c.lengthBars), 0);
                const clip: TimelineClip = {
                  id: `drum-pat-${Date.now()}`,
                  name: `Pattern ${letter}`,
                  startBar: endBar,
                  lengthBars: 4,
                };
                updateTrackAndSync(target.id, { kind: "drums", clips: [...target.clips, clip] }, true);
                flashBanner(`Added Drum Pattern ${letter} at bar ${endBar + 1}`);
              }}
            />
          )}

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

          {dockTab === "fx" && selectedTrack && (
            <FxEffectsPanel
              track={selectedTrack}
              onOpenPicker={() => setFxPickerOpen(true)}
              onUpdateTrack={(patch) => updateTrackAndSync(selectedTrack.id, patch)}
              onFlash={flashBanner}
            />
          )}

          {dockTab === "note" && (
            <NoteEditorPanel
              track={selectedTrack}
              selectedClip={selectedClip}
              onUpdateTrack={(patch) => {
                if (selectedTrack) updateTrackAndSync(selectedTrack.id, patch, true);
              }}
              onDuplicateClip={() => {
                if (!selectedTrack || !selectedClip) return;
                const dup: TimelineClip = {
                  ...selectedClip,
                  id: `clip-dup-${Date.now()}`,
                  startBar: Number((selectedClip.startBar + selectedClip.lengthBars).toFixed(3)),
                };
                updateTrackAndSync(selectedTrack.id, { clips: [...selectedTrack.clips, dup] }, true);
              }}
            />
          )}

          {dockTab === "mixer" && (
            <MixerConsolePanel
              tracks={tracks}
              masterVol={masterVol}
              masteringOn={masteringOn}
              isPlaying={isPlaying}
              onChangeMasterVol={setMasterVol}
              onUpdateTrack={(id, patch) => updateTrackAndSync(id, patch)}
              onOpenFxForTrack={(id) => {
                setSelectedTrackId(id);
                setDockTab("fx");
              }}
            />
          )}

          {(dockTab === "mastering" || mobileSection === "mastering") && (
            <MasteringPanel
              masteringOn={masteringOn}
              cardId={masteringCardId}
              intensity={masteringIntensity}
              isPlaying={isPlaying}
              onToggle={() => setMasteringOn((v) => !v)}
              onSelectCard={(id) => {
                setMasteringCardId(id);
                setMasteringOn(true);
              }}
              onChangeIntensity={setMasteringIntensity}
            />
          )}
        </div>

        {/* Bottom Dock Tab Strip */}
        <div className="hidden md:flex h-9 shrink-0 items-center justify-between border-t border-[var(--wl-border)]/80 bg-[var(--wl-bar)] px-2 text-[11px]">
          <div className="flex items-center gap-1">
            {[
              { id: "intune" as const, label: "In Tune", icon: Sparkles },
              { id: "instrument" as const, label: "Instrument", icon: Piano },
              { id: "drums" as const, label: "Drum machine", icon: Disc3 },
              { id: "sampler" as const, label: "Sampler", icon: Grid2x2 },
              { id: "fx" as const, label: "Fx Effects", icon: Sliders },
              { id: "note" as const, label: selectedTrack?.kind === "audio" ? "Clip editor" : "Note editor", icon: AudioLines },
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

      {/* MOBILE BOTTOM TRANSPORT */}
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

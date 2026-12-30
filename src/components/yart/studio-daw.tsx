"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Play,
  Square,
  SkipBack,
  Repeat,
  Circle,
  Plus,
  Download,
  Sliders,
  Disc3,
  Music,
  Mic,
  Volume2,
  Trash2,
  Copy,
  Scissors,
  X,
  ChevronDown,
  ChevronUp,
  Menu,
  Drum,
  Piano,
  Wand2,
  Upload,
  Users,
  History,
  Save,
  UserPlus,
  Check,
  Send,
  RotateCcw,
  FileText,
  Sparkles,
  Grid,
  Radio,
  Cpu,
  Activity,
  Guitar,
  ZoomIn,
  ZoomOut,
  Magnet,
} from "lucide-react";
import { yartAudio, type InstrumentType } from "@/lib/audio-engine";
import { generateSamples } from "@/lib/catalog-data";
import {
  DEFAULT_COLLABORATORS,
  DEFAULT_COMMENTS,
  DEFAULT_FX,
  createStarterTracks,
  fetchCloudProjectById,
  loadSavedProjects,
  saveProjectToStore,
  syncProjectToCloud,
  type CollabComment,
  type Collaborator,
  type DawTrack,
  type DrumRows,
  type ProjectRevision,
  type TrackKind,
} from "@/lib/projects-store";
import { saveAudioBlob, loadAudioBlob } from "@/lib/audio-storage";
import {
  BUILTIN_FX_PRESETS,
  DEFAULT_AUTOPITCH,
  VIRTUAL_INSTRUMENTS,
  createModuleInstance,
  getAllFxPlugins,
  loadUserPlugins,
  loadUserPresets,
  type AutoPitchSettings,
  type FxModuleInstance,
  type FxPluginDef,
  type FxPreset,
} from "@/lib/plugins-and-presets";
import dynamic from "next/dynamic";
import { BrandLogo } from "@/components/yart/brand-logo";
import { NotificationsBell } from "@/components/yart/notifications-bell";
import { useAuth } from "@/components/yart/auth-provider";
import {
  MidiClipCanvas,
  WaveformCanvas,
  computeDrumClipPeaks,
  computeGroovePeaks,
  extractAudioBufferPeaks,
} from "@/components/yart/real-waveform";
import { FxPedalboard } from "@/components/yart/studio/fx-pedalboard";
import { AutoPitchPanel } from "@/components/yart/studio/autopitch-panel";
import { AudioRegionEditor } from "@/components/yart/studio/audio-region-editor";

const InviteCollaboratorsModal = dynamic(
  () => import("@/components/yart/invite-collaborators-modal").then((m) => m.InviteCollaboratorsModal),
  { ssr: false },
);
const SamplerPanel = dynamic(
  () => import("@/components/yart/studio/sampler-panel").then((m) => m.SamplerPanel),
  { ssr: false },
);
const TunerPanel = dynamic(
  () => import("@/components/yart/studio/tuner-panel").then((m) => m.TunerPanel),
  { ssr: false },
);
const PluginImporterPanel = dynamic(
  () => import("@/components/yart/studio/plugin-importer-modal").then((m) => m.PluginImporterPanel),
  { ssr: false },
);
const BandLabImportModal = dynamic(
  () => import("@/components/yart/studio/bandlab-import-modal").then((m) => m.BandLabImportModal),
  { ssr: false },
);
import {
  blobToDataUrl,
  mergeTrackDelta,
  nowMs,
  openCollabTransport,
  sampleVocalPhrasePeak,
  type CollabSyncEvent,
  type CollabTransportHandle,
  type RemotePeerPresence,
} from "@/lib/collab-sync";

type EditorTab = "editor" | "fx" | "autopitch" | "sampler" | "tuner" | "lyrics";
type RightDrawer = "none" | "lyrics";

const TOTAL_BARS = 128;

const PIANO_KEYS = [
  { midi: 67, label: "G4", black: false, kbd: "u" },
  { midi: 66, label: "F#4", black: true, kbd: "7" },
  { midi: 65, label: "F4", black: false, kbd: "y" },
  { midi: 64, label: "E4", black: false, kbd: "t" },
  { midi: 63, label: "D#4", black: true, kbd: "5" },
  { midi: 62, label: "D4", black: false, kbd: "r" },
  { midi: 61, label: "C#4", black: true, kbd: "4" },
  { midi: 60, label: "C4", black: false, kbd: "k" },
  { midi: 59, label: "B3", black: false, kbd: "j" },
  { midi: 58, label: "A#3", black: true, kbd: "u" },
  { midi: 57, label: "A3", black: false, kbd: "h" },
  { midi: 55, label: "G3", black: false, kbd: "g" },
  { midi: 53, label: "F3", black: false, kbd: "f" },
  { midi: 52, label: "E3", black: false, kbd: "d" },
  { midi: 50, label: "D3", black: false, kbd: "s" },
  { midi: 48, label: "C3", black: false, kbd: "a" },
];

const KEYBOARD_MAP: Record<string, number> = {
  a: 48,
  w: 49,
  s: 50,
  e: 51,
  d: 52,
  f: 53,
  t: 54,
  g: 55,
  y: 56,
  h: 57,
  u: 58,
  j: 59,
  k: 60,
  o: 61,
  l: 62,
};

const DRUM_ROWS: Array<{ key: keyof DrumRows; label: string; inst: InstrumentType }> = [
  { key: "kick", label: "Kick 808", inst: "kick" },
  { key: "snare", label: "Snare", inst: "snare" },
  { key: "hihat", label: "Closed Hat", inst: "hihat" },
  { key: "openhat", label: "Open Hat", inst: "openhat" },
  { key: "clap", label: "Clap", inst: "clap" },
  { key: "perc", label: "Rim / Perc", inst: "perc" },
];

export function StudioDaw() {
  const { user } = useAuth();
  const activeHandle = user ? `@${user.handle}` : "@yart_creator";
  const activeDisplayName = user ? user.displayName : "You";

  const [projectId, setProjectId] = useState("proj-new");
  const [projectName, setProjectName] = useState("New Project");
  const [collabCode, setCollabCode] = useState("YART-NEW");
  const [tracks, setTracks] = useState<DawTrack[]>(() => [
    {
      id: "trk-1",
      name: "Voice/Audio",
      kind: "audio",
      color: "#a855f7",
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
  ]);
  const [audioPeaksByTrack, setAudioPeaksByTrack] = useState<Record<string, Float32Array>>({});
  const [selectedTrackId, setSelectedTrackId] = useState<string>("trk-1");
  const [selectedClipRef, setSelectedClipRef] = useState<{ trackId: string; clipId: string } | null>(null);

  const [collaborators, setCollaborators] = useState<Collaborator[]>(() => [
    { id: "col-owner", name: "You", handle: "@you", role: "Owner", color: "#a855f7", online: true },
  ]);
  const [comments, setComments] = useState<CollabComment[]>([]);
  const [revisions, setRevisions] = useState<ProjectRevision[]>([]);

  const [bpm, setBpm] = useState(120);
  const [musicalKey, setMusicalKey] = useState("C min");
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [loopBars, setLoopBars] = useState(4);
  const [metronomeOn, setMetronomeOn] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [playheadStep, setPlayheadStep] = useState(0);
  const [smoothStep, setSmoothStep] = useState(0);
  const [masterVol, setMasterVol] = useState(0.82);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [snapToGrid, setSnapToGrid] = useState(false);
  const barWidth = Math.round(140 * zoomLevel);
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const zoomLevelRef = useRef(zoomLevel);
  const isScrubbingRef = useRef(false);

  useEffect(() => {
    zoomLevelRef.current = zoomLevel;
  }, [zoomLevel]);

  // Native non-passive trackpad pinch-to-zoom: zooms the DAW timeline around the cursor instead of browser-zooming the page
  useEffect(() => {
    const el = workspaceRef.current;
    if (!el) return;

    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const prevZoom = zoomLevelRef.current;
      const factor = Math.exp(-e.deltaY * 0.008);
      const nextZoom = Math.max(0.35, Math.min(16, Number((prevZoom * factor).toFixed(3))));
      if (nextZoom === prevZoom) return;

      const rect = el.getBoundingClientRect();
      const cursorInTimeline = Math.max(0, e.clientX - rect.left + el.scrollLeft - 248);
      const ratio = nextZoom / prevZoom;
      zoomLevelRef.current = nextZoom;
      setZoomLevel(nextZoom);

      window.requestAnimationFrame(() => {
        el.scrollLeft = Math.max(0, cursorInTimeline * ratio - (e.clientX - rect.left - 248));
      });
    };

    const preventGesture = (e: Event) => {
      e.preventDefault();
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    el.addEventListener("gesturestart", preventGesture, { passive: false });
    el.addEventListener("gesturechange", preventGesture, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("gesturestart", preventGesture);
      el.removeEventListener("gesturechange", preventGesture);
    };
  }, []);

  const [editorOpen, setEditorOpen] = useState(true);
  const [editorTab, setEditorTab] = useState<EditorTab>("fx");
  const [rightDrawer, setRightDrawer] = useState<RightDrawer>("none");
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [bandLabImportOpen, setBandLabImportOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [countInBars, setCountInBars] = useState<0 | 1 | 2>(0);
  const [followPlayhead, setFollowPlayhead] = useState(true);
  const [midiOverdub, setMidiOverdub] = useState(true);
  const [quantizeMidi, setQuantizeMidi] = useState(false);
  const undoStackRef = useRef<DawTrack[][]>([]);
  const redoStackRef = useRef<DawTrack[][]>([]);
  const clipDragRef = useRef<{
    mode: "move" | "resize";
    trackId: string;
    clipId: string;
    startX: number;
    startY: number;
    origStartBar: number;
    origLengthBars: number;
  } | null>(null);
  const [addTrackOpen, setAddTrackOpen] = useState(false);
  const [showAutomation, setShowAutomation] = useState(false);
  const [automationParam, setAutomationParam] = useState<"Volume" | "Pan" | "FX Mix">("Volume");
  const [automationPoints, setAutomationPoints] = useState<
    Record<string, Array<{ bar: number; value: number }>>
  >({});
  const [lyricsText, setLyricsText] = useState(
    "[Verse 1]\nLate night lights across the glass\nKick hits low, the shadows pass\n\n[Hook]\nKeep the signal running clean\nEvery frequency in between",
  );

  const [inviteHandle, setInviteHandle] = useState("");
  const [inviteRole, setInviteRole] = useState<Collaborator["role"]>("Vocalist");
  const [commentText, setCommentText] = useState("");
  const [revisionNote, setRevisionNote] = useState("");
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [lastSavedLabel, setLastSavedLabel] = useState("Auto-saved · Live Sync");
  const [autoSaveState, setAutoSaveState] = useState<"synced" | "saving">("synced");
  const [syncMode, setSyncMode] = useState<"supabase-realtime" | "local-mesh">("local-mesh");
  const [remotePeers, setRemotePeers] = useState<Record<string, RemotePeerPresence>>({});
  const [simulatingRemoteRec, setSimulatingRemoteRec] = useState(false);
  const [activeKbdMidi, setActiveKbdMidi] = useState<number | null>(null);
  const [userPlugins, setUserPlugins] = useState<FxPluginDef[]>([]);
  const [userPresets, setUserPresets] = useState<FxPreset[]>([]);
  const [importerOpen, setImporterOpen] = useState(false);
  const [importerTab, setImporterTab] = useState<"bandlab" | "vst" | "builder">("bandlab");
  const [automationOpen, setAutomationOpen] = useState(false);
  const [previewLoopId, setPreviewLoopId] = useState<string | null>(null);

  const audioBuffersRef = useRef<Record<string, AudioBuffer>>({});
  const clipBuffersRef = useRef<Record<string, AudioBuffer>>({});
  const tracksRef = useRef(tracks);
  const loopEnabledRef = useRef(loopEnabled);
  const loopBarsRef = useRef(loopBars);
  const metronomeRef = useRef(metronomeOn);
  const stepRef = useRef(0);
  const lastStepTimestampRef = useRef(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const localRecordingTrackIdRef = useRef<string | null>(null);
  const localRecordingClipIdRef = useRef<string | null>(null);
  const localRecTimerRef = useRef<number | null>(null);
  const localRecStreamRef = useRef<MediaStream | null>(null);
  const remoteSimTimerRef = useRef<number | null>(null);
  const hydratedRef = useRef(false);
  const idCounterRef = useRef(200);
  const clientTabIdRef = useRef("tab-init");
  const transportRef = useRef<CollabTransportHandle | null>(null);

  const nextId = useCallback((prefix: string) => {
    idCounterRef.current += 1;
    return `${prefix}-${idCounterRef.current}`;
  }, []);

  const flashBanner = useCallback((msg: string) => {
    setStatusBanner(msg);
    window.setTimeout(() => {
      setStatusBanner((cur) => (cur === msg ? null : cur));
    }, 3400);
  }, []);

  useEffect(() => {
    tracksRef.current = tracks;
  }, [tracks]);
  useEffect(() => {
    loopEnabledRef.current = loopEnabled;
  }, [loopEnabled]);
  useEffect(() => {
    loopBarsRef.current = loopBars;
  }, [loopBars]);
  useEffect(() => {
    metronomeRef.current = metronomeOn;
  }, [metronomeOn]);
  useEffect(() => {
    yartAudio.setMasterVolume(masterVol);
  }, [masterVol]);

  // Query param + user plugins/presets bootstrap
  useEffect(() => {
    if (typeof window === "undefined") return;
    clientTabIdRef.current = `tab-${Math.random().toString(36).slice(2, 8)}`;

    const raf = window.requestAnimationFrame(() => {
      const loadedPlugs = loadUserPlugins();
      const loadedPresets = loadUserPresets();
      setUserPlugins(loadedPlugs);
      setUserPresets(loadedPresets);

      const params = new URLSearchParams(window.location.search);
      const paramProj = params.get("project");
      const paramCollab = params.get("collab");
      const paramFork = params.get("fork");
      const paramBpm = Number(params.get("bpm"));
      const paramPreset = params.get("preset");
      const paramImporter = params.get("openImporter");

      const stored = loadSavedProjects();
      const matched =
        (paramProj ? stored.find((p) => p.id === paramProj) : undefined) ??
        (paramCollab ? stored.find((p) => p.collabCode.toUpperCase() === paramCollab.toUpperCase()) : undefined);

      if (matched) {
        setProjectId(matched.id);
        setProjectName(matched.name);
        setCollabCode(matched.collabCode);
        setBpm(matched.bpm);
        setMusicalKey(matched.musicalKey);
        setTracks(matched.tracks);
        setCollaborators(matched.collaborators);
        setComments(matched.comments);
        setRevisions(matched.revisions);
        setLastSavedLabel(`Auto-saved · v${matched.revisions[0]?.version ?? 1}`);
        if (matched.tracks[0]) setSelectedTrackId(matched.tracks[0].id);
        if (paramCollab) {
          setInviteModalOpen(true);
          flashBanner(`Joined live collab session ${matched.collabCode}`);
        }
      } else {
        const randNum = Math.floor(Math.random() * 9000 + 1000);
        if (paramCollab) {
          const cleanCode = paramCollab.toUpperCase();
          setCollabCode(cleanCode);
          setProjectId(`proj-${cleanCode.toLowerCase()}`);
          setProjectName(`Collab Session ${cleanCode}`);
          setInviteModalOpen(true);
          flashBanner(`Opened live collab session ${cleanCode}`);
        } else if (paramFork) {
          const starter = createStarterTracks();
          setProjectId(`proj-fork-${randNum}`);
          setProjectName(`${paramFork} (Fork)`);
          setCollabCode(`YART-${randNum}`);
          setTracks(starter);
          if (starter[0]) setSelectedTrackId(starter[0].id);
          flashBanner(`Forked "${paramFork}" into Studio`);
        } else if (paramProj) {
          setProjectId(paramProj);
          setProjectName("Loading shared project…");
          void fetchCloudProjectById(paramProj).then((cloudProj) => {
            if (!cloudProj) {
              setProjectName("New Project");
              return;
            }
            setProjectId(cloudProj.id);
            setProjectName(cloudProj.name);
            setCollabCode(cloudProj.collabCode);
            setBpm(cloudProj.bpm);
            setMusicalKey(cloudProj.musicalKey);
            setTracks(cloudProj.tracks);
            setCollaborators(cloudProj.collaborators);
            setComments(cloudProj.comments);
            setRevisions(cloudProj.revisions);
            if (cloudProj.tracks[0]) setSelectedTrackId(cloudProj.tracks[0].id);
            saveProjectToStore(cloudProj);
            flashBanner(`Opened shared project "${cloudProj.name}"`);
          });
        } else {
          setProjectId(`proj-${randNum}`);
          setCollabCode(`YART-${randNum}`);
          setProjectName("New Project");
          if (!paramPreset && !paramImporter) {
            setAddTrackOpen(true);
          }
        }
        if (paramBpm >= 70 && paramBpm <= 180) setBpm(paramBpm);
      }

      if (paramPreset) {
        const allPr = [...loadedPresets, ...BUILTIN_FX_PRESETS];
        const foundPreset = allPr.find((p) => p.id === paramPreset);
        if (foundPreset) {
          const allPl = getAllFxPlugins();
          const instances = foundPreset.modules
            .map((m, idx) => {
              const def = allPl.find((p) => p.id === m.pluginId);
              return def ? { ...createModuleInstance(def, `imp-${idx}`, m.params), enabled: m.enabled } : null;
            })
            .filter((x): x is FxModuleInstance => x !== null);
          setTracks((prev) =>
            prev.map((t, i) =>
              i === prev.length - 1 ? { ...t, fxChain: instances, activePresetName: foundPreset.name } : t,
            ),
          );
          setEditorOpen(true);
          setEditorTab("fx");
          flashBanner(`Applied FX preset "${foundPreset.name}"`);
        }
      }

      if (paramImporter) {
        setImporterTab(paramImporter === "vst" ? "vst" : "bandlab");
        setImporterOpen(true);
      }
      hydratedRef.current = true;
    });
    return () => window.cancelAnimationFrame(raf);
  }, [flashBanner]);

  // Real-time live mixer bus sync (Volume, Pan, Mute, Solo update playing audio with 0ms latency!)
  useEffect(() => {
    const anySolo = tracks.some((t) => t.solo);
    const gainScale = tracks.length > 10 ? 6 / tracks.length : 1;
    for (const t of tracks) {
      const audible = anySolo ? t.solo : !t.muted;
      yartAudio.updateTrackMix(t.id, t.volume * gainScale, t.pan, audible && !t.isLiveRecording);
    }
  }, [tracks]);

  // Hydrate saved recordings & imported stems from IndexedDB (unlimited size) or audioDataUrl
  useEffect(() => {
    const missing = tracks.filter(
      (t) =>
        t.kind === "audio" &&
        (!audioBuffersRef.current[t.id] || t.clips.some((c) => !clipBuffersRef.current[c.id])),
    );
    if (missing.length === 0) return;
    let cancelled = false;
    (async () => {
      const ctx = yartAudio.ensureContext();
      if (!ctx) return;
      const urlCache = new Map<string, Promise<AudioBuffer | null>>();
      const decodeUrl = (url: string): Promise<AudioBuffer | null> => {
        const existing = urlCache.get(url);
        if (existing) return existing;
        const p = (async () => {
          try {
            const res = await fetch(url);
            if (!res.ok) return null;
            const buf = await res.arrayBuffer();
            return await ctx.decodeAudioData(buf);
          } catch {
            return null;
          }
        })();
        urlCache.set(url, p);
        return p;
      };

      // Flatten all clips needing hydration and decode in parallel batches of 6
      const clipJobs: Array<{ trkId: string; clipId: string; clipAudioUrl?: string }> = [];
      for (const trk of missing) {
        for (const clip of trk.clips) {
          if (!clipBuffersRef.current[clip.id]) {
            clipJobs.push({ trkId: trk.id, clipId: clip.id, clipAudioUrl: clip.audioUrl });
          }
        }
      }
      const BATCH_SIZE = 6;
      for (let i = 0; i < clipJobs.length; i += BATCH_SIZE) {
        if (cancelled) return;
        const batch = clipJobs.slice(i, i + BATCH_SIZE);
        await Promise.all(
          batch.map(async ({ trkId, clipId, clipAudioUrl }) => {
            if (cancelled || clipBuffersRef.current[clipId]) return;
            try {
              const blob = await loadAudioBlob(clipId);
              let decoded: AudioBuffer | null = null;
              if (blob && !cancelled) {
                decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
              } else if (clipAudioUrl && !cancelled) {
                decoded = await decodeUrl(clipAudioUrl);
              }
              if (decoded && !cancelled) {
                clipBuffersRef.current[clipId] = decoded;
                if (!audioBuffersRef.current[trkId]) {
                  audioBuffersRef.current[trkId] = decoded;
                  const peaks = extractAudioBufferPeaks(decoded, 1024);
                  setAudioPeaksByTrack((prev) => (prev[trkId] ? prev : { ...prev, [trkId]: peaks }));
                }
              }
            } catch {
              // ignore
            }
          }),
        );
      }

      for (const trk of missing) {
        if (cancelled) return;
        // 2. Fallback to track-level IndexedDB blob or audioDataUrl
        if (!audioBuffersRef.current[trk.id]) {
          try {
            const trackBlob = await loadAudioBlob(trk.id);
            let decoded: AudioBuffer | null = null;
            if (trackBlob && !cancelled) {
              decoded = await ctx.decodeAudioData(await trackBlob.arrayBuffer());
            } else if (trk.audioDataUrl && !cancelled) {
              decoded = await decodeUrl(trk.audioDataUrl);
            }
            if (decoded && !cancelled) {
              audioBuffersRef.current[trk.id] = decoded;
              const peaks = extractAudioBufferPeaks(decoded, 1024);
              setAudioPeaksByTrack((prev) => (prev[trk.id] ? prev : { ...prev, [trk.id]: peaks }));
              // If track has a single placeholder-length clip (e.g. BandLab mixdown/stem fallback), match real audio duration
              const barSec = (60 / Math.max(40, bpm)) * 4;
              const realBars = Math.max(1, Math.round((decoded.duration / barSec) * 100) / 100);
              if (trk.clips.length === 1 && Math.abs(trk.clips[0].lengthBars - 16) < 0.01 && Math.abs(realBars - 16) > 0.5) {
                setTracks((prev) =>
                  prev.map((t) =>
                    t.id === trk.id && t.clips.length === 1
                      ? { ...t, clips: [{ ...t.clips[0], lengthBars: realBars }] }
                      : t,
                  ),
                );
              }
            }
          } catch {
            // ignore undecodable stored audio
          }
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tracks]);

  // Real-time dual-layer conflict-free collab transport (BroadcastChannel + Supabase Realtime)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const handle = openCollabTransport(collabCode, clientTabIdRef.current, (ev: CollabSyncEvent) => {
      if (ev.type === "track-upsert") {
        setTracks((prev) => mergeTrackDelta(prev, ev.track, localRecordingTrackIdRef.current));
        flashBanner(`Synced ${ev.track.lastEditedBy ?? "collab"} → ${ev.track.name}`);
      } else if (ev.type === "track-delete") {
        if (localRecordingTrackIdRef.current === ev.trackId) return;
        setTracks((prev) => prev.filter((t) => t.id !== ev.trackId));
      } else if (ev.type === "live-rec-start") {
        // Instantly display collaborator's live vocal lane — 100% silent until observer plays it!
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
            localRecordingTrackIdRef.current,
          ),
        );
        flashBanner(`${ev.authorHandle} is laying vocals live (silent to you until played)`);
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
        const peakArr = new Float32Array(ev.finalPeaks);
        setAudioPeaksByTrack((prev) => ({ ...prev, [ev.trackId]: peakArr }));
        setTracks((prev) =>
          prev.map((t) =>
            t.id === ev.trackId
              ? {
                  ...t,
                  isLiveRecording: false,
                  recordingBy: undefined,
                  livePeaks: undefined,
                  liveProgressBars: undefined,
                  audioDataUrl: ev.audioDataUrl,
                  clips: t.clips.map((c, idx) =>
                    idx === 0 ? { ...c, lengthBars: Math.max(1, Math.min(TOTAL_BARS - c.startBar, Math.ceil(ev.lengthBars))) } : c,
                  ),
                }
              : t,
          ),
        );
        if (ev.audioDataUrl) {
          void (async () => {
            try {
              const res = await fetch(ev.audioDataUrl!);
              const buf = await res.arrayBuffer();
              const ctx = yartAudio.ensureContext();
              if (ctx) {
                audioBuffersRef.current[ev.trackId] = await ctx.decodeAudioData(buf);
              }
            } catch {
              // ignore decode issue on unsupported codec
            }
          })();
        }
        flashBanner(`${ev.authorHandle} finished vocal take — hit Play when ready to hear it`);
      } else if (ev.type === "meta-sync") {
        setProjectName(ev.projectName);
        setBpm(ev.bpm);
        setMusicalKey(ev.musicalKey);
        setCollaborators(ev.collaborators);
        setComments(ev.comments);
        setRevisions(ev.revisions);
      } else if (ev.type === "full-restore") {
        setTracks(ev.tracks);
        setBpm(ev.bpm);
        setMusicalKey(ev.musicalKey);
        flashBanner("Collaborator restored a revision");
      } else if (ev.type === "presence") {
        setRemotePeers((prev) => ({
          ...prev,
          [ev.senderId]: {
            senderId: ev.senderId,
            handle: ev.handle,
            name: ev.name,
            color: ev.color,
            editingTrackId: ev.editingTrackId,
            isRecording: ev.isRecording,
            lastSeen: nowMs(),
          },
        }));
      }
    });

    transportRef.current = handle;
    const modeRaf = window.requestAnimationFrame(() => setSyncMode(handle.mode));
    return () => {
      window.cancelAnimationFrame(modeRaf);
      handle.close();
      transportRef.current = null;
    };
  }, [collabCode, flashBanner]);

  // Live collaborator presence heartbeat + stale peer pruning
  useEffect(() => {
    const ping = () => {
      transportRef.current?.send({
        type: "presence",
        senderId: clientTabIdRef.current,
        collabCode,
        handle: activeHandle,
        name: activeDisplayName,
        color: "#a855f7",
        editingTrackId: selectedTrackId,
        isRecording,
        sentAt: nowMs(),
      });
      const cutoff = nowMs() - 9000;
      setRemotePeers((prev) => {
        const next: Record<string, RemotePeerPresence> = {};
        let changed = false;
        for (const [k, v] of Object.entries(prev)) {
          if (v.lastSeen >= cutoff) next[k] = v;
          else changed = true;
        }
        return changed ? next : prev;
      });
    };
    ping();
    const timer = window.setInterval(ping, 2400);
    return () => window.clearInterval(timer);
  }, [collabCode, activeHandle, activeDisplayName, selectedTrackId, isRecording]);

  // Instant debounced Auto-Save (400ms) — never interrupts playback or recording
  useEffect(() => {
    if (!hydratedRef.current) return;
    const raf = window.requestAnimationFrame(() => setAutoSaveState("saving"));
    const timer = window.setTimeout(() => {
      const cleanTracks = tracks.map((t) => ({
        ...t,
        isLiveRecording: false,
        recordingBy: undefined,
      }));
      saveProjectToStore({
        id: projectId,
        name: projectName,
        collabCode,
        bpm,
        musicalKey,
        genre: "Studio Mix",
        updatedAt: "Auto-saved just now",
        collaborators,
        comments,
        revisions,
        tracks: cleanTracks,
      });
      setAutoSaveState("synced");
      setLastSavedLabel(`Auto-saved · v${revisions[0]?.version ?? 2}`);
    }, 400);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [projectId, projectName, collabCode, bpm, musicalKey, tracks, collaborators, comments, revisions]);

  const broadcastTrackDelta = useCallback(
    (track: DawTrack) => {
      transportRef.current?.send({
        type: "track-upsert",
        senderId: clientTabIdRef.current,
        collabCode,
        track: { ...track, updatedAtMs: nowMs(), lastEditedBy: activeHandle },
        sentAt: nowMs(),
      });
    },
    [collabCode, activeHandle],
  );

  const broadcastTrackDelete = useCallback(
    (trackId: string) => {
      transportRef.current?.send({
        type: "track-delete",
        senderId: clientTabIdRef.current,
        collabCode,
        trackId,
        sentAt: nowMs(),
      });
    },
    [collabCode],
  );

  const broadcastMeta = useCallback(
    (overrides?: {
      projectName?: string;
      bpm?: number;
      musicalKey?: string;
      collaborators?: Collaborator[];
      comments?: CollabComment[];
      revisions?: ProjectRevision[];
    }) => {
      transportRef.current?.send({
        type: "meta-sync",
        senderId: clientTabIdRef.current,
        collabCode,
        projectName: overrides?.projectName ?? projectName,
        bpm: overrides?.bpm ?? bpm,
        musicalKey: overrides?.musicalKey ?? musicalKey,
        collaborators: overrides?.collaborators ?? collaborators,
        comments: overrides?.comments ?? comments,
        revisions: overrides?.revisions ?? revisions,
        sentAt: nowMs(),
      });
    },
    [collabCode, projectName, bpm, musicalKey, collaborators, comments, revisions],
  );

  const selectedTrack = useMemo(
    () => tracks.find((t) => t.id === selectedTrackId) ?? tracks[0],
    [tracks, selectedTrackId],
  );

  const libraryLoops = useMemo(() => generateSamples(16), []);

  const getTrackVoice = useCallback((t: DawTrack) => {
    const patch = VIRTUAL_INSTRUMENTS.find((v) => v.id === t.instrumentPatchId);
    if (patch) return patch.engineVoice;
    if (t.kind === "bass") return "bass808" as const;
    if (t.kind === "guitar") return "guitar" as const;
    return "rhodes" as const;
  }, []);

  // Live QWERTY keyboard piano playback
  const dawActionsRef = useRef<{
    togglePlay: () => void;
    rewind: () => void;
    toggleRecord: () => void;
    splitAtPlayhead: () => void;
    deleteClip: () => void;
    duplicateClip: () => void;
    undo: () => void;
    redo: () => void;
    save: () => void;
  } | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      const key = e.key.toLowerCase();
      const mod = e.metaKey || e.ctrlKey;

      // Cmd/Ctrl shortcuts (always active)
      if (mod) {
        if (key === "z" && !e.shiftKey) {
          e.preventDefault();
          dawActionsRef.current?.undo();
          return;
        }
        if ((key === "z" && e.shiftKey) || key === "y") {
          e.preventDefault();
          dawActionsRef.current?.redo();
          return;
        }
        if (key === "d") {
          e.preventDefault();
          dawActionsRef.current?.duplicateClip();
          return;
        }
        if (key === "s") {
          e.preventDefault();
          dawActionsRef.current?.save();
          return;
        }
        return;
      }

      if (e.repeat) return;

      // Single-key BandLab DAW shortcuts
      if (e.code === "Space") {
        e.preventDefault();
        dawActionsRef.current?.togglePlay();
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        dawActionsRef.current?.rewind();
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        dawActionsRef.current?.deleteClip();
        return;
      }
      if (key === "s") {
        e.preventDefault();
        dawActionsRef.current?.splitAtPlayhead();
        return;
      }
      if (key === "r") {
        e.preventDefault();
        dawActionsRef.current?.toggleRecord();
        return;
      }
      if (key === "l") {
        e.preventDefault();
        setLoopEnabled((prev) => !prev);
        return;
      }
      if (key === "m") {
        e.preventDefault();
        setMetronomeOn((prev) => !prev);
        return;
      }
      if (key === "g") {
        e.preventDefault();
        setSnapToGrid((prev) => !prev);
        return;
      }
      if (key === "a") {
        e.preventDefault();
        setShowAutomation((prev) => !prev);
        return;
      }
      if (e.key === "=" || e.key === "+") {
        e.preventDefault();
        setZoomLevel((z) => Math.min(6, Number((z + 0.25).toFixed(2))));
        return;
      }
      if (e.key === "-") {
        e.preventDefault();
        setZoomLevel((z) => Math.max(0.25, Number((z - 0.25).toFixed(2))));
        return;
      }
      if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen((prev) => !prev);
        return;
      }

      // MIDI typing keyboard only when MIDI Editor tab is open
      if (editorTab !== "editor") return;
      const midi = KEYBOARD_MAP[key];
      if (!midi) return;
      const cur = tracksRef.current.find((t) => t.id === selectedTrackId);
      if (!cur) return;
      yartAudio.triggerInstrumentNote(
        midi,
        getTrackVoice(cur),
        cur.volume,
        cur.pan,
        cur.fxChain,
        cur.autoPitch,
      );
      setActiveKbdMidi(midi);
    };
    const onKeyUp = () => setActiveKbdMidi(null);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [selectedTrackId, editorTab, getTrackVoice]);

  const resyncAudioOnNextTickRef = useRef(false);

  // Step audio scheduler
  useEffect(() => {
    if (!isPlaying) return;
    yartAudio.ensureContext();
    const stepMs = (60 / bpm / 4) * 1000;
    let justStartedPlayback = true;

    const tick = () => {
      const maxSteps = (loopEnabledRef.current ? loopBarsRef.current : TOTAL_BARS) * 16;
      const step = stepRef.current % maxSteps;
      lastStepTimestampRef.current = performance.now();
      setPlayheadStep(step);

      const exactBar = step / 16;
      const currentBar = Math.floor(exactBar);
      const stepInBar = step % 16;
      const shouldStartMidClip = justStartedPlayback || resyncAudioOnNextTickRef.current;

      if (metronomeRef.current && stepInBar % 4 === 0) {
        yartAudio.triggerMetronome(stepInBar === 0);
      }

      const list = tracksRef.current;
      const anySolo = list.some((t) => t.solo);
      const gainScale = list.length > 10 ? 6 / list.length : 1;
      const secPerBar = (60 / bpm) * 4;

      for (let i = 0; i < list.length; i++) {
        const track = list[i];
        // Never emit sound for a track that someone is currently recording live — silent until you play it yourself
        if (track.isLiveRecording) continue;
        const audible = anySolo ? track.solo : !track.muted;
        if (!audible) continue;
        const activeClip = track.clips.find(
          (c) => exactBar >= c.startBar - 0.001 && exactBar < c.startBar + c.lengthBars - 0.001,
        );
        if (!activeClip) continue;

        const autoMult = track.automationVolume?.[currentBar] ?? 1;
        const effVol = track.volume * gainScale * autoMult;

        if (track.kind === "drums" && track.drumPattern) {
          for (const row of DRUM_ROWS) {
            if (track.drumPattern[row.key][stepInBar]) {
              yartAudio.triggerVoice(row.inst, stepInBar, effVol, false, track.pan);
            }
          }
        } else if ((track.kind === "synth" || track.kind === "bass" || track.kind === "guitar") && track.midiNotes) {
          const voice = getTrackVoice(track);
          for (const n of track.midiNotes) {
            if (n.step === stepInBar) {
              yartAudio.triggerInstrumentNote(
                n.midi,
                voice,
                effVol,
                track.pan,
                track.fxChain,
                track.autoPitch,
              );
            }
          }
        } else if (track.kind === "sampler" && stepInBar % 4 === 0) {
          yartAudio.triggerSamplerPad((stepInBar / 4) % 8, { gain: effVol, fxChain: track.fxChain });
        } else if (track.kind === "audio") {
          const decoded = clipBuffersRef.current[activeClip.id] ?? audioBuffersRef.current[track.id];
          const clipStartStep = Math.round(activeClip.startBar * 16);
          const clipEndStep = Math.max(
            clipStartStep + 1,
            Math.round((activeClip.startBar + activeClip.lengthBars) * 16),
          );
          if (
            decoded &&
            (step === clipStartStep || (shouldStartMidClip && step >= clipStartStep && step < clipEndStep))
          ) {
            const offsetSec =
              (activeClip.sampleOffsetSec ?? 0) + Math.max(0, ((step - clipStartStep) / 16) * secPerBar);
            const remainingSec = Math.max(0.05, ((clipEndStep - step) / 16) * secPerBar);
            yartAudio.playAudioBufferClip(
              decoded,
              effVol,
              track.pan,
              track.fxChain,
              offsetSec,
              remainingSec,
              track.autoPitch,
              track.id,
              {
                gainDb: activeClip.gainDb,
                pitchShift: activeClip.pitchShift,
                playbackRate: activeClip.playbackRate,
                reversed: activeClip.reversed,
                fadeInSec: activeClip.fadeInSec,
                fadeOutSec: activeClip.fadeOutSec,
              },
            );
          }
        }
      }

      justStartedPlayback = false;
      resyncAudioOnNextTickRef.current = false;
      stepRef.current = (step + 1) % maxSteps;
    };

    tick();
    const timer = window.setInterval(tick, stepMs);
    return () => {
      window.clearInterval(timer);
      yartAudio.stopAllAudioClips();
    };
  }, [isPlaying, bpm, getTrackVoice]);

  // Smooth 60fps playhead interpolation (yields to exact wall-clock recording sync while recording)
  useEffect(() => {
    let rafId = 0;

    const frame = (now: number) => {
      if (isPlaying && !localRecordingTrackIdRef.current) {
        const stepMs = (60 / bpm / 4) * 1000;
        const frac = Math.min(0.99, Math.max(0, (now - lastStepTimestampRef.current) / stepMs));
        const maxSteps = (loopEnabledRef.current ? loopBarsRef.current : TOTAL_BARS) * 16;
        const prevStep = (stepRef.current - 1 + maxSteps) % maxSteps;
        setSmoothStep(prevStep + frac);
      }

      rafId = window.requestAnimationFrame(frame);
    };
    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [isPlaying, bpm]);

  // Cleanup any live recording timers on unmount
  useEffect(() => {
    return () => {
      if (localRecTimerRef.current) window.clearInterval(localRecTimerRef.current);
      if (remoteSimTimerRef.current) window.clearInterval(remoteSimTimerRef.current);
      localRecStreamRef.current?.getTracks().forEach((t) => t.stop());
      yartAudio.stopAllAudioClips();
    };
  }, []);

  const handleStop = () => {
    if (isRecording) {
      stopActiveLocalRecording();
    }
    yartAudio.stopAllAudioClips();
    setIsPlaying(false);
    stepRef.current = 0;
    setPlayheadStep(0);
    setSmoothStep(0);
  };

  const seekFromClientX = (clientX: number, forceFree = false) => {
    const el = rulerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const rawStep = (x / barWidth) * 16;
    const exactStep =
      snapToGrid && !forceFree
        ? Math.round(rawStep)
        : Math.max(0, Math.min(TOTAL_BARS * 16, rawStep));
    yartAudio.stopAllAudioClips();
    resyncAudioOnNextTickRef.current = true;
    stepRef.current = Math.floor(exactStep);
    setPlayheadStep(Math.floor(exactStep));
    setSmoothStep(exactStep);
  };

  const handleSaveRevision = (customNote?: string, overrideTracks?: DawTrack[]) => {
    const activeTracks = overrideTracks ?? tracks;
    const nextVer = (revisions[0]?.version ?? 0) + 1;
    const note = customNote?.trim() || revisionNote.trim() || `Saved arrangement (${activeTracks.length} tracks)`;
    const rev: ProjectRevision = {
      id: nextId("rev"),
      version: nextVer,
      note,
      author: activeHandle,
      createdAt: "Just now",
      bpm,
      musicalKey,
      tracks: JSON.parse(JSON.stringify(activeTracks)) as DawTrack[],
    };
    const nextRevs = [rev, ...revisions];
    setRevisions(nextRevs);
    setRevisionNote("");
    setLastSavedLabel(`Auto-saved · v${nextVer}`);

    const updatedCollabs = collaborators.map((c) =>
      c.role === "Owner" ? { ...c, name: activeDisplayName, handle: activeHandle } : c,
    );
    setCollaborators(updatedCollabs);

    const projectPayload = {
      id: projectId,
      name: projectName,
      collabCode,
      bpm,
      musicalKey,
      genre: "Studio Mix",
      updatedAt: "Just now",
      collaborators: updatedCollabs,
      comments,
      revisions: nextRevs,
      tracks: activeTracks,
    };
    saveProjectToStore(projectPayload);
    void syncProjectToCloud(projectPayload);
    broadcastMeta({ revisions: nextRevs, collaborators: updatedCollabs });
    flashBanner(`Saved Revision v${nextVer}`);
  };

  const handleRestoreRevision = (rev: ProjectRevision) => {
    const cloned = JSON.parse(JSON.stringify(rev.tracks)) as DawTrack[];
    setTracks(cloned);
    setBpm(rev.bpm);
    setMusicalKey(rev.musicalKey);
    if (cloned[0]) setSelectedTrackId(cloned[0].id);
    transportRef.current?.send({
      type: "full-restore",
      senderId: clientTabIdRef.current,
      collabCode,
      tracks: cloned,
      bpm: rev.bpm,
      musicalKey: rev.musicalKey,
      sentAt: nowMs(),
    });
    flashBanner(`Restored v${rev.version}`);
  };

  const handleInviteCollaborator = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = inviteHandle.trim().replace(/^@/, "");
    if (!raw) return;
    const colors = ["#a855f7", "#8b5cf6", "#10b981", "#f59e0b", "#ec4899"];
    const nextCol: Collaborator = {
      id: nextId("col"),
      name: raw.replace(/[_-]/g, " "),
      handle: `@${raw.toLowerCase()}`,
      role: inviteRole,
      color: colors[collaborators.length % colors.length],
      online: true,
    };
    const nextList = [...collaborators, nextCol];
    setCollaborators(nextList);
    setInviteHandle("");
    broadcastMeta({ collaborators: nextList });
    flashBanner(`${nextCol.handle} joined session`);
  };

  const handleCopyInviteLink = () => {
    if (typeof window === "undefined") return;
    const url = `${window.location.origin}/studio?collab=${encodeURIComponent(collabCode)}`;
    if (navigator.clipboard?.writeText) void navigator.clipboard.writeText(url);
    setCopiedInvite(true);
    flashBanner(`Copied ${collabCode} live sync invite link`);
    window.setTimeout(() => setCopiedInvite(false), 2200);
  };

  const handleAddBarComment = (e: React.FormEvent) => {
    e.preventDefault();
    const text = commentText.trim();
    if (!text) return;
    const bar = Math.floor(playheadStep / 16) + 1;
    const nextList = [{ id: nextId("cm"), author: activeHandle, bar, text, time: "Just now" }, ...comments];
    setComments(nextList);
    setCommentText("");
    broadcastMeta({ comments: nextList });
  };

  // Watch a remote collaborator lay down vocals LIVE bar-by-bar (completely silent until you hit Play!)
  const handleSimulateRemoteVocalistLive = () => {
    if (simulatingRemoteRec) return;
    setSimulatingRemoteRec(true);
    const guestHandle = "@soralind";
    const remoteTrackId = nextId("trk-livevox");
    const startBar = 0;
    const totalBarsToRecord = 4;
    const liveTrack: DawTrack = {
      id: remoteTrackId,
      name: "Sora's Live Vocal Take",
      kind: "audio",
      color: "#ec4899",
      volume: 0.84,
      pan: 0,
      muted: false,
      solo: false,
      fx: { ...DEFAULT_FX },
      autoPitch: { ...DEFAULT_AUTOPITCH, enabled: true, strength: 76, mode: "Modern Rap", key: "C", scale: "Minor" },
      activePresetName: "Clean Pop Lead",
      fxChain: [
        { instanceId: nextId("fx"), pluginId: "noise-gate", enabled: true, params: { threshold: -45, release: 70 } },
        { instanceId: nextId("fx"), pluginId: "yart-1176", enabled: true, params: { threshold: -20, ratio: 5, attack: 8, makeup: 3.5 } },
        { instanceId: nextId("fx"), pluginId: "studio-reverb", enabled: true, params: { mix: 24, size: 1.6, tone: 6200 } },
      ],
      addedBy: guestHandle,
      lastEditedBy: guestHandle,
      isLiveRecording: true,
      recordingBy: guestHandle,
      livePeaks: [],
      liveProgressBars: 0.2,
      clips: [{ id: nextId("clip-lv"), name: "Live Vocal Take (@soralind)", startBar, lengthBars: 0.25 }],
    };

    // Add to timeline WITHOUT changing your selected track, playhead, or interrupting your edits!
    setTracks((prev) => [...prev, liveTrack]);
    transportRef.current?.send({
      type: "live-rec-start",
      senderId: clientTabIdRef.current,
      collabCode,
      track: liveTrack,
      authorHandle: guestHandle,
      startBar,
      sentAt: nowMs(),
    });
    flashBanner(`${guestHandle} started recording vocals live — silent to you while you keep editing`);

    const streamedPeaks: number[] = [];
    let tickIdx = 0;
    const totalTicks = 48;

    remoteSimTimerRef.current = window.setInterval(() => {
      tickIdx += 1;
      streamedPeaks.push(sampleVocalPhrasePeak(tickIdx), sampleVocalPhrasePeak(tickIdx + 3));
      const progressBars = Math.min(totalBarsToRecord, (tickIdx / totalTicks) * totalBarsToRecord);

      setTracks((prev) =>
        prev.map((t) =>
          t.id === remoteTrackId
            ? {
                ...t,
                isLiveRecording: true,
                recordingBy: guestHandle,
                livePeaks: [...streamedPeaks],
                liveProgressBars: progressBars,
                clips: t.clips.map((c, idx) => (idx === 0 ? { ...c, lengthBars: Math.max(0.25, progressBars) } : c)),
              }
            : t,
        ),
      );

      transportRef.current?.send({
        type: "live-rec-chunk",
        senderId: clientTabIdRef.current,
        collabCode,
        trackId: remoteTrackId,
        peaks: [...streamedPeaks],
        progressBars,
        authorHandle: guestHandle,
        sentAt: nowMs(),
      });

      if (tickIdx >= totalTicks) {
        if (remoteSimTimerRef.current) {
          window.clearInterval(remoteSimTimerRef.current);
          remoteSimTimerRef.current = null;
        }
        const finalPeaksArr = new Float32Array(streamedPeaks);
        setAudioPeaksByTrack((prev) => ({ ...prev, [remoteTrackId]: finalPeaksArr }));
        setTracks((prev) =>
          prev.map((t) =>
            t.id === remoteTrackId
              ? {
                  ...t,
                  isLiveRecording: false,
                  recordingBy: undefined,
                  livePeaks: undefined,
                  liveProgressBars: undefined,
                  clips: t.clips.map((c, idx) => (idx === 0 ? { ...c, lengthBars: totalBarsToRecord } : c)),
                }
              : t,
          ),
        );
        transportRef.current?.send({
          type: "live-rec-finish",
          senderId: clientTabIdRef.current,
          collabCode,
          trackId: remoteTrackId,
          finalPeaks: streamedPeaks,
          lengthBars: totalBarsToRecord,
          authorHandle: guestHandle,
          sentAt: nowMs(),
        });
        setSimulatingRemoteRec(false);
        flashBanner(`${guestHandle}'s vocal take locked & auto-saved — hit Play whenever you want to hear it!`);
      }
    }, 95);
  };

  const handleSimulateCollabTake = () => {
    const guest = collaborators.find((c) => c.role !== "Owner") ?? collaborators[0];
    const newTrackId = nextId("trk-collab");
    const collabTrack: DawTrack = {
      id: newTrackId,
      name: `${guest.name.split(" ")[0]}'s Harmony Lead`,
      kind: "synth",
      color: guest.color,
      volume: 0.72,
      pan: -0.2,
      muted: false,
      solo: false,
      fx: { ...DEFAULT_FX, highDb: 2.5, delayMix: 0.4 },
      addedBy: guest.handle,
      lastEditedBy: guest.handle,
      updatedAtMs: nowMs(),
      clips: [{ id: nextId("clip-c"), name: `Collab Take (${guest.handle})`, startBar: 2, lengthBars: 4 }],
      midiNotes: [
        { step: 0, midi: 64 },
        { step: 4, midi: 67 },
        { step: 8, midi: 65 },
        { step: 12, midi: 62 },
      ],
    };
    const nextTracks = [...tracks, collabTrack];
    const nextComments = [
      { id: nextId("cm"), author: guest.handle, bar: 3, text: "Dropped a harmony lead on Bars 3–6.", time: "Just now" },
      ...comments,
    ];
    setTracks(nextTracks);
    setComments(nextComments);
    broadcastTrackDelta(collabTrack);
    handleSaveRevision(`${guest.handle} added Harmony Lead take`, nextTracks);
  };

  const stopActiveLocalRecording = useCallback(() => {
    if (localRecTimerRef.current) {
      window.clearInterval(localRecTimerRef.current);
      localRecTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    } else if (localRecordingTrackIdRef.current) {
      // Fallback simulated local capture finish
      const recId = localRecordingTrackIdRef.current;
      const curTrack = tracksRef.current.find((t) => t.id === recId);
      const finalPeaks = curTrack?.livePeaks && curTrack.livePeaks.length > 0 ? curTrack.livePeaks : [0.2, 0.5, 0.7, 0.4];
      const lenBars = Math.max(1, Math.min(4, Math.ceil(curTrack?.liveProgressBars ?? 2)));
      setAudioPeaksByTrack((prev) => ({ ...prev, [recId]: new Float32Array(finalPeaks) }));
      setTracks((prev) =>
        prev.map((t) =>
          t.id === recId
            ? {
                ...t,
                isLiveRecording: false,
                recordingBy: undefined,
                livePeaks: undefined,
                liveProgressBars: undefined,
                clips: t.clips.map((c, idx) => (idx === 0 ? { ...c, lengthBars: lenBars } : c)),
              }
            : t,
        ),
      );
      transportRef.current?.send({
        type: "live-rec-finish",
        senderId: clientTabIdRef.current,
        collabCode,
        trackId: recId,
        finalPeaks,
        lengthBars: lenBars,
        authorHandle: activeHandle,
        sentAt: nowMs(),
      });
      localRecordingTrackIdRef.current = null;
      flashBanner("Vocal take saved & synced to collaborators");
    }
    setIsRecording(false);
  }, [collabCode, activeHandle, flashBanner]);

  const handleToggleRecord = async () => {
    if (isRecording) {
      stopActiveLocalRecording();
      setIsPlaying(false);
      return;
    }

    const secPerBar = (60 / bpm) * 4;
    const msPerBar = secPerBar * 1000;
    const startBar = Number(Math.max(0, Math.min(TOTAL_BARS - 0.25, smoothStep / 16)).toFixed(3));
    const currentSelected = tracksRef.current.find((t) => t.id === selectedTrackId);
    const reuseSelectedAudio = Boolean(currentSelected && currentSelected.kind === "audio");
    const recId = reuseSelectedAudio && currentSelected ? currentSelected.id : nextId("trk-mic");
    const recClipId = nextId("clip-rec");
    const newClip = { id: recClipId, name: "Voice/Audio", startBar, lengthBars: 0.05 };

    let liveTrack: DawTrack;
    if (reuseSelectedAudio && currentSelected) {
      liveTrack = {
        ...currentSelected,
        lastEditedBy: activeHandle,
        updatedAtMs: nowMs(),
        isLiveRecording: true,
        recordingBy: activeHandle,
        livePeaks: [],
        liveProgressBars: 0.05,
        clips: [...currentSelected.clips, newClip],
      };
      setTracks((prev) => prev.map((t) => (t.id === recId ? liveTrack : t)));
    } else {
      liveTrack = {
        id: recId,
        name: "Voice/Audio",
        kind: "audio",
        color: "#3b82f6",
        volume: 0.85,
        pan: 0,
        muted: false,
        solo: false,
        fx: { ...DEFAULT_FX },
        autoPitch: { ...DEFAULT_AUTOPITCH },
        voiceCleaner: false,
        addedBy: activeHandle,
        lastEditedBy: activeHandle,
        updatedAtMs: nowMs(),
        isLiveRecording: true,
        recordingBy: activeHandle,
        livePeaks: [],
        liveProgressBars: 0.05,
        clips: [newClip],
      };
      setTracks((prev) => [...prev, liveTrack]);
      setSelectedTrackId(recId);
    }

    localRecordingTrackIdRef.current = recId;
    localRecordingClipIdRef.current = recClipId;
    setSelectedClipRef({ trackId: recId, clipId: recClipId });
    transportRef.current?.send({
      type: "live-rec-start",
      senderId: clientTabIdRef.current,
      collabCode,
      track: liveTrack,
      authorHandle: activeHandle,
      startBar,
      sentAt: nowMs(),
    });

    const livePeaksBuf: number[] = [];
    let tickCount = 0;

    const startSimulatedPeakStream = () => {
      const recStartWall = performance.now();
      setIsRecording(true);
      setIsPlaying(true);
      flashBanner("Recording live — collaborators see your waveform draw silently in real time");
      localRecTimerRef.current = window.setInterval(() => {
        tickCount += 1;
        livePeaksBuf.push(sampleVocalPhrasePeak(tickCount));
        const progBars = Number(
          Math.min(TOTAL_BARS - startBar, Math.max(0.05, (performance.now() - recStartWall) / msPerBar)).toFixed(3),
        );
        const exactStep = (startBar + progBars) * 16;
        stepRef.current = Math.floor(exactStep);
        setPlayheadStep(Math.floor(exactStep));
        setSmoothStep(exactStep);
        setTracks((prev) =>
          prev.map((t) =>
            t.id === recId
              ? {
                  ...t,
                  livePeaks: [...livePeaksBuf],
                  liveProgressBars: progBars,
                  clips: t.clips.map((c, idx) => (idx === 0 ? { ...c, lengthBars: progBars } : c)),
                }
              : t,
          ),
        );
        transportRef.current?.send({
          type: "live-rec-chunk",
          senderId: clientTabIdRef.current,
          collabCode,
          trackId: recId,
          peaks: [...livePeaksBuf],
          progressBars: progBars,
          authorHandle: activeHandle,
          sentAt: nowMs(),
        });
      }, 60);
    };

    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      startSimulatedPeakStream();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      localRecStreamRef.current = stream;
      const ctx = yartAudio.ensureContext();
      let analyser: AnalyserNode | null = null;
      let timeData: Uint8Array<ArrayBuffer> | null = null;
      if (ctx) {
        const src = ctx.createMediaStreamSource(stream);
        analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        timeData = new Uint8Array(new ArrayBuffer(analyser.fftSize));
      }

      const chunks: BlobPart[] = [];
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      let recStartWall = performance.now();
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = async () => {
        if (localRecTimerRef.current) {
          window.clearInterval(localRecTimerRef.current);
          localRecTimerRef.current = null;
        }
        const elapsedBars = Math.max(0.1, (performance.now() - recStartWall) / msPerBar);
        stream.getTracks().forEach((t) => t.stop());
        localRecStreamRef.current = null;
        const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        void saveAudioBlob(recClipId, blob);
        void saveAudioBlob(recId, blob);
        const url = URL.createObjectURL(blob);
        let finalPeaks = livePeaksBuf.length > 0 ? livePeaksBuf : [0.2, 0.5, 0.4];
        let audioDataUrl: string | undefined;
        let exactBars = elapsedBars;

        if (blob.size > 0 && blob.size < 3_500_000) {
          try {
            audioDataUrl = await blobToDataUrl(blob);
          } catch {
            // ignore
          }
        }
        if (ctx) {
          try {
            const arrBuf = await blob.arrayBuffer();
            const decoded = await ctx.decodeAudioData(arrBuf);
            audioBuffersRef.current[recId] = decoded;
            clipBuffersRef.current[recClipId] = decoded;
            // Exact clip length from real decoded audio duration so visual waveform matches playback 1-to-1!
            exactBars = decoded.duration / secPerBar;
            const peaks = extractAudioBufferPeaks(decoded, 1024);
            finalPeaks = Array.from(peaks);
            setAudioPeaksByTrack((prev) => ({ ...prev, [recId]: peaks }));
          } catch {
            setAudioPeaksByTrack((prev) => ({ ...prev, [recId]: new Float32Array(finalPeaks) }));
          }
        }
        const finalBars = Number(Math.max(0.1, Math.min(TOTAL_BARS - startBar, exactBars)).toFixed(3));
        setTracks((prev) =>
          prev.map((t) =>
            t.id === recId
              ? {
                  ...t,
                  isLiveRecording: false,
                  recordingBy: undefined,
                  livePeaks: undefined,
                  liveProgressBars: undefined,
                  audioUrl: url,
                  audioDataUrl,
                  clips: t.clips.map((c) => (c.id === recClipId ? { ...c, lengthBars: finalBars } : c)),
                }
              : t,
          ),
        );
        transportRef.current?.send({
          type: "live-rec-finish",
          senderId: clientTabIdRef.current,
          collabCode,
          trackId: recId,
          finalPeaks,
          lengthBars: finalBars,
          audioDataUrl,
          authorHandle: activeHandle,
          sentAt: nowMs(),
        });
        localRecordingTrackIdRef.current = null;
        localRecordingClipIdRef.current = null;
        flashBanner("Mic take saved on current track!");
      };

      recStartWall = performance.now();
      recorder.start(200);
      setIsRecording(true);
      setIsPlaying(true);
      flashBanner("Recording mic live on selected track");

      localRecTimerRef.current = window.setInterval(() => {
        tickCount += 1;
        let amp = sampleVocalPhrasePeak(tickCount) * 0.35;
        if (analyser && timeData) {
          analyser.getByteTimeDomainData(timeData);
          let sumSq = 0;
          for (let i = 0; i < timeData.length; i++) {
            const v = (timeData[i] - 128) / 128;
            sumSq += v * v;
          }
          const rms = Math.sqrt(sumSq / timeData.length);
          amp = Math.min(0.98, Math.max(0.06, rms * 3.8));
        }
        livePeaksBuf.push(amp);
        const progBars = Number(
          Math.min(TOTAL_BARS - startBar, Math.max(0.05, (performance.now() - recStartWall) / msPerBar)).toFixed(3),
        );
        const exactStep = (startBar + progBars) * 16;
        stepRef.current = Math.floor(exactStep);
        setPlayheadStep(Math.floor(exactStep));
        setSmoothStep(exactStep);
        setTracks((prev) =>
          prev.map((t) =>
            t.id === recId
              ? {
                  ...t,
                  livePeaks: [...livePeaksBuf],
                  liveProgressBars: progBars,
                  clips: t.clips.map((c) => (c.id === recClipId ? { ...c, lengthBars: progBars } : c)),
                }
              : t,
          ),
        );
        transportRef.current?.send({
          type: "live-rec-chunk",
          senderId: clientTabIdRef.current,
          collabCode,
          trackId: recId,
          peaks: [...livePeaksBuf],
          progressBars: progBars,
          authorHandle: activeHandle,
          sentAt: nowMs(),
        });
      }, 60);
    } catch {
      startSimulatedPeakStream();
    }
  };

  const handleImportAudioFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const trackId = nextId("trk-imp");
    void saveAudioBlob(trackId, file);
    const ctx = yartAudio.ensureContext();
    let importedBars = 4;
    if (ctx) {
      try {
        const arrBuf = await file.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrBuf);
        audioBuffersRef.current[trackId] = decoded;
        importedBars = Number(
          Math.max(0.25, Math.min(TOTAL_BARS, decoded.duration / ((60 / bpm) * 4))).toFixed(3),
        );
        const peaks = extractAudioBufferPeaks(decoded, 1024);
        setAudioPeaksByTrack((prev) => ({ ...prev, [trackId]: peaks }));
      } catch {
        // fallback handled cleanly
      }
    }
    const cleanName = file.name.replace(/\.[^.]+$/, "");
    const importedTrack: DawTrack = {
      id: trackId,
      name: cleanName,
      kind: "audio",
      color: "#06b6d4",
      volume: 0.82,
      pan: 0,
      muted: false,
      solo: false,
      fx: { ...DEFAULT_FX },
      autoPitch: { ...DEFAULT_AUTOPITCH },
      addedBy: activeHandle,
      lastEditedBy: activeHandle,
      updatedAtMs: nowMs(),
      clips: [{ id: nextId("clip-imp"), name: cleanName, startBar: 0, lengthBars: importedBars }],
    };
    setTracks((prev) => [...prev, importedTrack]);
    setSelectedTrackId(trackId);
    setAddTrackOpen(false);
    broadcastTrackDelta(importedTrack);
    flashBanner(`Imported audio waveform: ${cleanName}`);
  };

  const handleExportWav = async () => {
    setExportStatus("Rendering...");
    try {
      const bars = loopEnabled ? loopBars : TOTAL_BARS;
      const events: Array<{ step: number; instrument: InstrumentType; midi?: number; volume: number; pan: number }> = [];
      const anySolo = tracks.some((t) => t.solo);

      for (let bar = 0; bar < bars; bar++) {
        for (const track of tracks) {
          if (track.isLiveRecording) continue;
          const audible = anySolo ? track.solo : !track.muted;
          if (!audible) continue;
          const active = track.clips.some((c) => bar >= c.startBar && bar < c.startBar + c.lengthBars);
          if (!active) continue;

          if (track.kind === "drums" && track.drumPattern) {
            for (let s = 0; s < 16; s++) {
              for (const row of DRUM_ROWS) {
                if (track.drumPattern[row.key][s]) {
                  events.push({ step: bar * 16 + s, instrument: row.inst, volume: track.volume, pan: track.pan });
                }
              }
            }
          } else if ((track.kind === "synth" || track.kind === "bass" || track.kind === "guitar") && track.midiNotes) {
            for (const n of track.midiNotes) {
              events.push({
                step: bar * 16 + n.step,
                instrument: track.kind === "bass" ? "bass" : "synth",
                midi: n.midi,
                volume: track.volume,
                pan: track.pan,
              });
            }
          }
        }
      }

      const audioClips: Array<{
        buffer: AudioBuffer;
        startSec: number;
        durationSec: number;
        volume: number;
        pan: number;
        fxChain?: FxModuleInstance[];
        autoPitch?: AutoPitchSettings;
      }> = [];
      const secPerBar = (60 / bpm) * 4;

      for (const track of tracks) {
        if (track.kind !== "audio" || track.isLiveRecording) continue;
        const audible = anySolo ? track.solo : !track.muted;
        if (!audible) continue;
        for (const clip of track.clips) {
          const buf = clipBuffersRef.current[clip.id] ?? audioBuffersRef.current[track.id];
          if (!buf) continue;
          audioClips.push({
            buffer: buf,
            startSec: clip.startBar * secPerBar,
            durationSec: clip.lengthBars * secPerBar,
            volume: track.volume,
            pan: track.pan,
            fxChain: track.fxChain,
            autoPitch: track.autoPitch,
          });
        }
      }

      const blob = await yartAudio.renderOfflineWav(bpm, bars, events, audioClips);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${projectName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.wav`;
      a.click();
      URL.revokeObjectURL(url);
      setExportStatus("Exported");
      window.setTimeout(() => setExportStatus(null), 2400);
    } catch {
      setExportStatus("Failed");
      window.setTimeout(() => setExportStatus(null), 2400);
    }
  };

  const addNewTrack = (kind: TrackKind, customName?: string) => {
    const palette = ["#a855f7", "#8b5cf6", "#10b981", "#ec4899", "#06b6d4", "#f59e0b"];
    const id = nextId("trk");
    const color = palette[tracks.length % palette.length];
    const defaultName =
      kind === "drums"
        ? `Drum Machine ${tracks.length + 1}`
        : kind === "bass"
          ? `Bass / 808 ${tracks.length + 1}`
          : kind === "guitar"
            ? `Electric Guitar ${tracks.length + 1}`
            : kind === "sampler"
              ? `16-Pad Sampler ${tracks.length + 1}`
              : kind === "audio"
                ? `Voice / Audio ${tracks.length + 1}`
                : `Virtual Instruments ${tracks.length + 1}`;

    const newTrack: DawTrack = {
      id,
      name: customName ?? defaultName,
      kind,
      color,
      volume: 0.78,
      pan: 0,
      muted: false,
      solo: false,
      fx: { ...DEFAULT_FX },
      autoPitch: { ...DEFAULT_AUTOPITCH },
      instrumentPatchId:
        kind === "bass"
          ? "spinz-808"
          : kind === "guitar"
            ? "clean-strat"
            : kind === "synth"
              ? "grand-piano"
              : undefined,
      fxChain:
        kind === "guitar"
          ? [
              { instanceId: nextId("fx"), pluginId: "tube-amp", enabled: true, params: { drive: 50, tone: 3800, mix: 100 } },
              { instanceId: nextId("fx"), pluginId: "spring-reverb", enabled: true, params: { mix: 26, size: 1.5, tone: 4600 } },
            ]
          : kind === "audio"
            ? [
                { instanceId: nextId("fx"), pluginId: "noise-gate", enabled: true, params: { threshold: -45, release: 75 } },
                { instanceId: nextId("fx"), pluginId: "yart-1176", enabled: true, params: { threshold: -20, ratio: 5, attack: 8, makeup: 3 } },
                { instanceId: nextId("fx"), pluginId: "studio-reverb", enabled: true, params: { mix: 20, size: 1.5, tone: 6000 } },
              ]
            : [],
      addedBy: activeHandle,
      lastEditedBy: activeHandle,
      updatedAtMs: nowMs(),
      clips: kind === "audio" ? [] : [{ id: nextId("clip"), name: customName ?? "Region 1", startBar: 0, lengthBars: 4 }],
      drumPattern:
        kind === "drums"
          ? {
              kick: [true, false, false, false, true, false, false, false, true, false, false, false, true, false, false, false],
              snare: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
              hihat: [true, false, true, false, true, false, true, false, true, false, true, false, true, false, true, false],
              openhat: Array(16).fill(false),
              clap: Array(16).fill(false),
              perc: Array(16).fill(false),
            }
          : undefined,
      midiNotes:
        kind === "bass"
          ? [
              { step: 0, midi: 48 },
              { step: 8, midi: 53 },
            ]
          : kind === "synth" || kind === "guitar"
            ? [
                { step: 0, midi: 60 },
                { step: 4, midi: 64 },
                { step: 8, midi: 67 },
              ]
            : undefined,
    };
    setTracks((prev) => [...prev, newTrack]);
    setSelectedTrackId(id);
    setAddTrackOpen(false);
    setEditorOpen(true);
    setEditorTab(kind === "sampler" ? "sampler" : kind === "audio" ? "autopitch" : "editor");
    broadcastTrackDelta(newTrack);
  };

  const updateTrack = useCallback(
    (trackId: string, updater: (t: DawTrack) => DawTrack) => {
      setTracks((prev) => {
        let changedTrack: DawTrack | null = null;
        const next = prev.map((t) => {
          if (t.id !== trackId) return t;
          changedTrack = { ...updater(t), updatedAtMs: nowMs(), lastEditedBy: activeHandle };
          return changedTrack;
        });
        if (changedTrack) {
          broadcastTrackDelta(changedTrack);
        }
        return next;
      });
    },
    [broadcastTrackDelta, activeHandle],
  );

  const toggleDrumCell = (trackId: string, row: keyof DrumRows, stepIdx: number) => {
    updateTrack(trackId, (t) => {
      if (!t.drumPattern) return t;
      const nextVal = !t.drumPattern[row][stepIdx];
      if (nextVal) {
        const found = DRUM_ROWS.find((r) => r.key === row);
        if (found) yartAudio.triggerVoice(found.inst, stepIdx, t.volume, false, t.pan);
      }
      return {
        ...t,
        drumPattern: {
          ...t.drumPattern,
          [row]: t.drumPattern[row].map((v, i) => (i === stepIdx ? nextVal : v)),
        },
      };
    });
  };

  const toggleMidiNote = (trackId: string, midi: number, step: number) => {
    updateTrack(trackId, (t) => {
      const notes = t.midiNotes ?? [];
      const exists = notes.some((n) => n.midi === midi && n.step === step);
      if (!exists) {
        yartAudio.triggerMidiNote(midi, t.kind === "bass" ? "bass" : "synth", t.volume, t.pan, t.fx);
      }
      return {
        ...t,
        midiNotes: exists
          ? notes.filter((n) => !(n.midi === midi && n.step === step))
          : [...notes, { midi, step }],
      };
    });
  };

  const addClipAtBar = (trackId: string, bar: number) => {
    const clipId = nextId(`clip-b${bar}`);
    updateTrack(trackId, (t) => {
      if (t.clips.some((c) => bar >= c.startBar && bar < c.startBar + c.lengthBars)) return t;
      return {
        ...t,
        clips: [
          ...t.clips,
          { id: clipId, name: `${t.name.split(" ")[0]} Clip`, startBar: bar, lengthBars: Math.min(2, TOTAL_BARS - bar) },
        ],
      };
    });
    setSelectedTrackId(trackId);
    setSelectedClipRef({ trackId, clipId });
  };

  const pushUndo = () => {
    undoStackRef.current = [...undoStackRef.current.slice(-29), JSON.parse(JSON.stringify(tracksRef.current)) as DawTrack[]];
    redoStackRef.current = [];
  };

  const handleUndo = () => {
    const prev = undoStackRef.current.pop();
    if (!prev) return;
    redoStackRef.current.push(JSON.parse(JSON.stringify(tracksRef.current)) as DawTrack[]);
    setTracks(prev);
    flashBanner("Undid last edit");
  };

  const handleRedo = () => {
    const next = redoStackRef.current.pop();
    if (!next) return;
    undoStackRef.current.push(JSON.parse(JSON.stringify(tracksRef.current)) as DawTrack[]);
    setTracks(next);
    flashBanner("Redid edit");
  };

  const moveTrack = (trackId: string, dir: -1 | 1) => {
    pushUndo();
    setTracks((prev) => {
      const idx = prev.findIndex((t) => t.id === trackId);
      const target = idx + dir;
      if (idx < 0 || target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  };

  const duplicateSelectedClip = () => {
    if (!selectedClipRef) return;
    pushUndo();
    const dupId = nextId("clip-dup");
    updateTrack(selectedClipRef.trackId, (t) => {
      const clip = t.clips.find((c) => c.id === selectedClipRef.clipId);
      if (!clip) return t;
      const nextStart = Number((clip.startBar + clip.lengthBars).toFixed(3));
      if (nextStart >= TOTAL_BARS) return t;
      return {
        ...t,
        clips: [
          ...t.clips,
          { ...clip, id: dupId, startBar: nextStart, lengthBars: Math.min(clip.lengthBars, TOTAL_BARS - nextStart) },
        ],
      };
    });
    setSelectedClipRef({ trackId: selectedClipRef.trackId, clipId: dupId });
    flashBanner("Duplicated clip");
  };

  const splitSelectedClip = () => {
    const playheadBar = smoothStep / 16;
    const targetTrackId = selectedClipRef?.trackId ?? selectedTrack?.id;
    if (!targetTrackId) return;
    const targetTrack = tracks.find((t) => t.id === targetTrackId);
    if (!targetTrack) return;

    // Prefer selected clip, or auto-pick clip under the playhead on the selected track
    const clip =
      (selectedClipRef ? targetTrack.clips.find((c) => c.id === selectedClipRef.clipId) : undefined) ??
      targetTrack.clips.find((c) => playheadBar > c.startBar + 0.05 && playheadBar < c.startBar + c.lengthBars - 0.05);

    if (!clip || clip.lengthBars < 0.25) {
      flashBanner("Place the playhead over a clip and press S to split");
      return;
    }

    const insideClip = playheadBar > clip.startBar + 0.06 && playheadBar < clip.startBar + clip.lengthBars - 0.06;
    const splitBar = insideClip ? Number(playheadBar.toFixed(3)) : Number((clip.startBar + clip.lengthBars / 2).toFixed(3));
    const leftLen = Number((splitBar - clip.startBar).toFixed(3));
    const rightLen = Number((clip.lengthBars - leftLen).toFixed(3));
    if (leftLen < 0.06 || rightLen < 0.06) return;

    pushUndo();
    const splitId = nextId("clip-split");
    updateTrack(targetTrackId, (t) => ({
      ...t,
      clips: t.clips.flatMap((c) =>
        c.id === clip.id
          ? [
              { ...c, lengthBars: leftLen },
              { ...c, id: splitId, startBar: splitBar, lengthBars: rightLen },
            ]
          : [c],
      ),
    }));
    setSelectedClipRef({ trackId: targetTrackId, clipId: splitId });
    flashBanner(`Split "${clip.name}" at Bar ${(splitBar + 1).toFixed(2)}`);
  };

  const deleteSelectedClip = () => {
    if (!selectedClipRef) return;
    pushUndo();
    updateTrack(selectedClipRef.trackId, (t) => ({
      ...t,
      clips: t.clips.filter((c) => c.id !== selectedClipRef.clipId),
    }));
    setSelectedClipRef(null);
    flashBanner("Deleted clip");
  };

  const handlePlayPause = () => {
    if (isRecording) {
      stopActiveLocalRecording();
      yartAudio.stopAllAudioClips();
      setIsPlaying(false);
      return;
    }
    yartAudio.ensureContext();
    setIsPlaying((p) => {
      if (p) yartAudio.stopAllAudioClips();
      return !p;
    });
  };

  useEffect(() => {
    dawActionsRef.current = {
      togglePlay: handlePlayPause,
      rewind: handleStop,
      toggleRecord: handleToggleRecord,
      splitAtPlayhead: splitSelectedClip,
      deleteClip: deleteSelectedClip,
      duplicateClip: duplicateSelectedClip,
      undo: handleUndo,
      redo: handleRedo,
      save: () => handleSaveRevision(),
    };
  });

  const elapsedSec = smoothStep * (60 / bpm / 4);
  const mins = Math.floor(elapsedSec / 60);
  const secs = (elapsedSec % 60).toFixed(1).padStart(4, "0");
  const masterDb = masterVol <= 0.01 ? "-∞ dB" : `${(20 * Math.log10(masterVol)).toFixed(1)} dB`;

  const activeRemotePeers = Object.values(remotePeers);
  const liveRecordingTracksCount = tracks.filter((t) => t.isLiveRecording).length;

  return (
    <div
      className="flex h-screen w-screen flex-col text-[#efe9ff] select-none overflow-hidden font-sans"
      style={{
        background:
          "linear-gradient(155deg, #06040a 0%, #100820 42%, #1d0e3a 78%, #090512 100%)",
      }}
    >
      {/* BANDLAB STUDIO ROW 1: COMPACT TOP PROJECT BAR (44px) — PURPLE-BLACK OMBRE */}
      <header
        className="grid h-[44px] shrink-0 grid-cols-3 items-center border-b border-[#2e1f4d] px-3"
        style={{
          background: "linear-gradient(90deg, #090611 0%, #190d31 50%, #0b0616 100%)",
        }}
      >
        <div className="relative flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            className="inline-flex h-7 w-7 items-center justify-center rounded text-[#b6a6d9] hover:bg-purple-500/15 hover:text-white cursor-pointer"
            title="Project, Edit & Settings Menu"
            aria-label="Studio Menu"
          >
            <Menu className="h-4 w-4" />
          </button>

          {menuOpen && (
            <div
              className="fixed inset-0 z-[120]"
              onClick={() => setMenuOpen(false)}
            >
              <div
                className="absolute left-3 top-[46px] w-64 rounded-xl border border-[#322059] bg-[#120b22] p-1.5 text-xs text-white shadow-2xl space-y-1"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#9b89c4]">
                  Project
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    handleSaveRevision();
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 hover:bg-white/10 cursor-pointer"
                >
                  <span>Save Project</span>
                  <span className="font-mono text-[10px] text-[#9b89c4]">⌘S</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setBandLabImportOpen(true);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 hover:bg-white/10 cursor-pointer"
                >
                  <span>Import from BandLab</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    void handleExportWav();
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 hover:bg-white/10 cursor-pointer"
                >
                  <span>Download Mixdown (WAV)</span>
                </button>

                <div className="border-t border-white/10 my-1" />
                <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#9b89c4]">
                  Settings
                </div>
                <button
                  type="button"
                  onClick={() => setSnapToGrid((s) => !s)}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 hover:bg-white/10 cursor-pointer"
                >
                  <span>Snap to Grid</span>
                  <span className="font-mono text-[10px] text-[#c084fc]">{snapToGrid ? "ON · G" : "OFF · G"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMetronomeOn((m) => !m)}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 hover:bg-white/10 cursor-pointer"
                >
                  <span>Enable Metronome</span>
                  <span className="font-mono text-[10px] text-[#c084fc]">{metronomeOn ? "ON · M" : "OFF · M"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCountInBars((c) => (c === 0 ? 1 : c === 1 ? 2 : 0))}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 hover:bg-white/10 cursor-pointer"
                >
                  <span>Count In</span>
                  <span className="font-mono text-[10px] text-[#c084fc]">
                    {countInBars === 0 ? "Off" : `${countInBars} Bar${countInBars > 1 ? "s" : ""}`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setFollowPlayhead((f) => !f)}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 hover:bg-white/10 cursor-pointer"
                >
                  <span>Follow Playhead</span>
                  <span className="font-mono text-[10px] text-[#c084fc]">{followPlayhead ? "ON" : "OFF"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMidiOverdub((v) => !v)}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 hover:bg-white/10 cursor-pointer"
                >
                  <span>MIDI Overdub</span>
                  <span className="font-mono text-[10px] text-[#c084fc]">{midiOverdub ? "ON" : "OFF"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQuantizeMidi((v) => !v)}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 hover:bg-white/10 cursor-pointer"
                >
                  <span>Quantize MIDI Recordings</span>
                  <span className="font-mono text-[10px] text-[#c084fc]">{quantizeMidi ? "ON" : "OFF"}</span>
                </button>

                <div className="border-t border-white/10 my-1" />
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setShortcutsOpen(true);
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 hover:bg-white/10 cursor-pointer"
                >
                  <span>Keyboard Shortcuts</span>
                  <span className="font-mono text-[10px] text-[#9b89c4]">?</span>
                </button>
                <Link
                  href="/library"
                  onClick={() => setMenuOpen(false)}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-rose-300 hover:bg-rose-500/15"
                >
                  <span>Exit to Library</span>
                </Link>
              </div>
            </div>
          )}

          <Link href="/" className="flex items-center" aria-label="YartLab Home">
            <BrandLogo inverted />
          </Link>
          <span className="hidden xl:inline-flex items-center gap-1.5 rounded-full border border-purple-500/30 bg-purple-500/10 px-2.5 py-0.5 text-[10px] font-medium text-purple-200">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                autoSaveState === "saving" ? "bg-amber-400 animate-pulse" : "bg-emerald-400"
              }`}
            />
            {autoSaveState === "saving"
              ? "Auto-saving..."
              : syncMode === "supabase-realtime"
                ? "Auto-Save · Cloud Live Sync"
                : "Auto-Save · Live Sync"}
          </span>
        </div>

        <div className="flex justify-center">
          <input
            type="text"
            value={projectName}
            onChange={(e) => {
              setProjectName(e.target.value);
              broadcastMeta({ projectName: e.target.value });
            }}
            aria-label="Project title"
            className="w-56 text-center truncate rounded bg-transparent px-2 py-1 text-[13px] font-medium text-white hover:bg-white/5 focus:bg-[#0c0717] focus:outline-none focus:ring-1 focus:ring-[#a855f7]"
          />
        </div>

        <div className="flex items-center justify-end gap-2">
          <span className="hidden lg:inline text-[11px] text-[#b4a4d6] mr-1 truncate max-w-[260px]">
            {statusBanner ?? lastSavedLabel}
          </span>
          <button
            type="button"
            onClick={() => handleSaveRevision()}
            className="inline-flex h-7 items-center gap-1.5 rounded-full border border-[#3d2966] bg-[#1a0f33] px-3 text-xs font-medium text-white hover:bg-[#27164a] cursor-pointer"
          >
            <Save className="h-3 w-3 text-[#c084fc]" />
            Snapshot
          </button>
          <button
            type="button"
            onClick={handleExportWav}
            className="inline-flex h-7 items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-semibold text-[#110a1f] hover:bg-[#efe6ff] cursor-pointer"
          >
            <Download className="h-3 w-3" />
            {exportStatus ?? "Export"}
          </button>
        </div>
      </header>

      {/* BANDLAB STUDIO ROW 2: FLAT INLINE TRANSPORT BAR (44px) — PURPLE-BLACK OMBRE */}
      <div
        className="flex h-[44px] shrink-0 items-center justify-between border-b border-[#2e1f4d] px-3 text-xs"
        style={{
          background: "linear-gradient(90deg, #0b0714 0%, #150b2b 52%, #0a0613 100%)",
        }}
      >
        {/* Left: Edit clip tools */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={duplicateSelectedClip}
            disabled={!selectedClipRef}
            className="inline-flex h-7 items-center gap-1 rounded px-2 text-[#b6a6d9] hover:bg-purple-500/15 hover:text-white disabled:opacity-30 cursor-pointer"
            title="Duplicate Selected Clip"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={splitSelectedClip}
            disabled={!selectedClipRef}
            className="inline-flex h-7 items-center gap-1 rounded px-2 text-[#b6a6d9] hover:bg-purple-500/15 hover:text-white disabled:opacity-30 cursor-pointer"
            title="Split Selected Clip"
          >
            <Scissors className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={deleteSelectedClip}
            disabled={!selectedClipRef}
            className="inline-flex h-7 items-center gap-1 rounded px-2 text-[#b6a6d9] hover:bg-red-500/20 hover:text-red-300 disabled:opacity-30 cursor-pointer"
            title="Delete Selected Clip"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setAutomationOpen((a) => !a)}
            className={`inline-flex h-7 items-center gap-1 rounded px-2 text-[11px] font-medium cursor-pointer ${
              automationOpen
                ? "bg-gradient-to-r from-[#7c3aed] to-[#a855f7] text-white"
                : "text-[#b6a6d9] hover:bg-purple-500/15 hover:text-white"
            }`}
            title="Toggle Track Volume Automation"
          >
            <Activity className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Auto</span>
          </button>
        </div>

        {/* Center: BandLab-style inline Metronome + BPM + Sig + Key + Transport + Time */}
        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center divide-x divide-[#322154] rounded-md border border-[#322154] bg-[#130b26] text-[11px]">
            <button
              type="button"
              onClick={() => setMetronomeOn((m) => !m)}
              className={`px-2.5 py-1 font-medium cursor-pointer ${
                metronomeOn ? "text-[#c084fc]" : "text-[#a493c9] hover:text-white"
              }`}
              title="Toggle Metronome"
            >
              Click
            </button>
            <div className="flex items-center gap-1 px-2 py-1 font-mono">
              <button
                type="button"
                onClick={() => {
                  const n = Math.max(70, bpm - 2);
                  setBpm(n);
                  broadcastMeta({ bpm: n });
                }}
                className="text-[#a493c9] hover:text-white cursor-pointer"
              >
                -
              </button>
              <span className="text-white w-12 text-center">{bpm} bpm</span>
              <button
                type="button"
                onClick={() => {
                  const n = Math.min(180, bpm + 2);
                  setBpm(n);
                  broadcastMeta({ bpm: n });
                }}
                className="text-[#a493c9] hover:text-white cursor-pointer"
              >
                +
              </button>
            </div>
            <span className="px-2.5 py-1 font-mono text-[#b6a6d9]">4/4</span>
            <select
              value={musicalKey}
              onChange={(e) => {
                setMusicalKey(e.target.value);
                broadcastMeta({ musicalKey: e.target.value });
              }}
              aria-label="Key"
              className="bg-transparent px-2 py-1 text-white focus:outline-none cursor-pointer"
            >
              {["C min", "A min", "F# min", "D min", "G maj", "C maj"].map((k) => (
                <option key={k} value={k} className="bg-[#150c2b]">
                  {k}
                </option>
              ))}
            </select>
          </div>

          {/* Flat Transport Cluster */}
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleStop}
              className="flex h-7 w-7 items-center justify-center rounded text-[#c5b6e6] hover:bg-purple-500/20 hover:text-white cursor-pointer"
              aria-label="Rewind"
            >
              <SkipBack className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handlePlayPause}
              className={`flex h-7 w-8 items-center justify-center rounded transition cursor-pointer ${
                isPlaying
                  ? "bg-gradient-to-r from-[#7c3aed] to-[#a855f7] text-white shadow-[0_0_12px_rgba(168,85,247,0.5)]"
                  : "text-white hover:bg-purple-500/20"
              }`}
              aria-label={isPlaying ? "Pause" : "Play"}
            >
              {isPlaying ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current ml-0.5" />}
            </button>
            <button
              type="button"
              onClick={handleToggleRecord}
              className={`flex h-7 w-7 items-center justify-center rounded cursor-pointer ${
                isRecording ? "bg-rose-600 text-white animate-pulse shadow-[0_0_12px_rgba(244,63,94,0.6)]" : "text-[#f43f5e] hover:bg-rose-500/15"
              }`}
              aria-label="Record"
              title="Record vocals live (collaborators see your waveform silently in real time)"
            >
              <Circle className="h-3 w-3 fill-current" />
            </button>
            <button
              type="button"
              onClick={() => setLoopEnabled((l) => !l)}
              className={`flex h-7 w-7 items-center justify-center rounded cursor-pointer ${
                loopEnabled ? "text-[#c084fc] bg-purple-500/20" : "text-[#8b7ab3] hover:text-white"
              }`}
              aria-label="Toggle Loop"
            >
              <Repeat className="h-3.5 w-3.5" />
            </button>
          </div>

          <span className="hidden sm:inline font-mono text-xs text-[#e5dbff] tabular-nums w-14">
            {String(mins).padStart(2, "0")}:{secs}
          </span>
        </div>

        {/* Right: Master Volume + Collaborator Avatars + Invite + Notifications */}
        <div className="flex items-center gap-2.5">
          <div className="hidden xl:flex items-center gap-2 text-[11px] text-[#a493c9]">
            <Volume2 className="h-3.5 w-3.5" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={masterVol}
              onChange={(e) => setMasterVol(Number(e.target.value))}
              className="w-20 h-1 accent-[#a855f7]"
              aria-label="Master Volume"
            />
            <span className="font-mono w-12 text-right">{masterDb}</span>
          </div>

          <div className="hidden sm:flex items-center -space-x-1.5">
            {collaborators.slice(0, 3).map((c) => (
              <span
                key={c.id}
                title={`${c.name} (${c.handle})`}
                className="flex h-6 w-6 items-center justify-center rounded-full border border-[#120b22] text-[10px] font-bold text-white"
                style={{ backgroundColor: c.color }}
              >
                {c.name.slice(0, 1)}
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setInviteModalOpen(true)}
            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[#38255e] bg-[#170d2e] px-3 text-xs font-semibold text-white hover:border-[#a855f7] cursor-pointer"
            title="Invite collaborators by username"
          >
            <UserPlus className="h-3.5 w-3.5 text-[#c084fc]" />
            <span className="hidden md:inline">Invite</span>
            {liveRecordingTracksCount > 0 && (
              <span className="h-2 w-2 rounded-full bg-rose-400 animate-ping" />
            )}
          </button>

          <NotificationsBell variant="dark" onOpenInvite={() => setInviteModalOpen(true)} />
        </div>
      </div>

      {/* MAIN ARRANGEMENT WORKSPACE — PURPLE-BLACK OMBRE */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <div
          ref={workspaceRef}
          className="flex-1 overflow-auto relative"
          style={{
            background: "linear-gradient(180deg, #08050e 0%, #120926 52%, #1a0d36 100%)",
            touchAction: "pan-x pan-y",
          }}
        >
          <div style={{ minWidth: 248 + TOTAL_BARS * barWidth }}>
            {/* BANDLAB RULER ROW WITH CONTINUOUS DRAGGABLE PLAYHEAD + SNAP + ZOOM */}
            <div className="sticky top-0 z-20 flex h-9 border-b border-[#2e1f4d] bg-[#110923]/95 backdrop-blur-sm select-none">
              <div className="sticky left-0 z-30 flex w-[248px] shrink-0 items-center justify-between border-r border-[#2e1f4d] bg-[#110923] px-2.5">
                <button
                  type="button"
                  onClick={() => setAddTrackOpen(true)}
                  className="inline-flex h-7 items-center gap-1.5 rounded-full border border-[#3a2566] bg-[#1a1033] px-3 text-xs font-semibold text-white hover:border-[#a855f7] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5 text-[#c084fc]" /> Add Track
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setShowAutomation((prev) => !prev)}
                    title="Toggle Automation (A)"
                    className={`inline-flex h-7 items-center rounded-full px-2.5 text-[10px] font-semibold uppercase tracking-wide transition cursor-pointer ${
                      showAutomation
                        ? "bg-gradient-to-r from-[#7c3aed] to-[#a855f7] text-white"
                        : "bg-[#1a1033] text-[#9b89c4] hover:text-white"
                    }`}
                  >
                    Auto
                  </button>
                  <div className="flex items-center gap-0.5 font-mono text-[10px] text-[#9b89c4]">
                    {[4, 8].map((b) => (
                      <button
                        key={b}
                        type="button"
                        onClick={() => setLoopBars(b)}
                        className={`rounded px-1.5 py-0.5 cursor-pointer ${
                          loopBars === b ? "bg-[#7c3aed]/50 text-white" : "hover:text-white"
                        }`}
                      >
                        {b}B
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* INTERACTIVE DRAGGABLE RULER — CLICK OR DRAG ANYWHERE TO MOVE PLAYHEAD SMOOTHLY */}
              <div
                ref={rulerRef}
                className="relative flex cursor-ew-resize touch-none"
                style={{ width: TOTAL_BARS * barWidth }}
                onPointerDown={(e) => {
                  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                  isScrubbingRef.current = true;
                  seekFromClientX(e.clientX, e.shiftKey);
                }}
                onPointerMove={(e) => {
                  if (!isScrubbingRef.current) return;
                  seekFromClientX(e.clientX, e.shiftKey);
                }}
                onPointerUp={() => {
                  isScrubbingRef.current = false;
                }}
                onWheel={(e) => {
                  if (e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    setZoomLevel((z) => Math.max(0.4, Math.min(4, Number((z + (e.deltaY < 0 ? 0.2 : -0.2)).toFixed(2)))));
                  }
                }}
              >
                {loopEnabled && (
                  <div
                    className="pointer-events-none absolute top-0 left-0 h-[3px] bg-gradient-to-r from-[#a855f7] via-[#ec4899] to-[#7c3aed]"
                    style={{ width: loopBars * barWidth }}
                  />
                )}
                {Array.from({ length: TOTAL_BARS }, (_, bar) => {
                  const hasComment = comments.some((c) => c.bar === bar + 1);
                  return (
                    <div
                      key={bar}
                      style={{ width: barWidth }}
                      className="relative grid grid-cols-4 border-r border-[#2c1e4a] pb-1 text-left font-mono text-[10px] text-[#a493c9] pointer-events-none"
                    >
                      <span className="inline-flex items-end gap-1 pl-1.5 font-semibold text-[#efe8ff]">
                        {bar + 1}
                        {hasComment && <span className="h-1.5 w-1.5 rounded-full bg-amber-400 mb-0.5" />}
                      </span>
                      <span className="flex items-end pl-1 text-[9px] text-[#7a66a8] border-l border-[#23173d]">
                        {barWidth >= 140 ? `${bar + 1}.2` : ""}
                      </span>
                      <span className="flex items-end pl-1 text-[9px] text-[#7a66a8] border-l border-[#23173d]">
                        {barWidth >= 140 ? `${bar + 1}.3` : ""}
                      </span>
                      <span className="flex items-end pl-1 text-[9px] text-[#7a66a8] border-l border-[#23173d]">
                        {barWidth >= 140 ? `${bar + 1}.4` : ""}
                      </span>
                    </div>
                  );
                })}

                {/* BANDLAB WHITE PLAYHEAD TOP HANDLE IN RULER */}
                <div
                  className="pointer-events-none absolute top-0 bottom-0 z-30"
                  style={{ left: (smoothStep / 16) * barWidth }}
                >
                  <div className=" -ml-[6px] h-3.5 w-3 rounded-b-sm bg-white shadow-[0_0_8px_rgba(255,255,255,0.85)]" />
                  <div className="w-[1.5px] h-full bg-white" />
                </div>
              </div>

              {/* STICKY TOP-RIGHT SNAP & ZOOM CONTROLS (BANDLAB s06.png / fx4.png) */}
              <div className="sticky right-0 z-30 flex items-center gap-1 border-l border-[#2e1f4d] bg-[#110923]/95 px-2 backdrop-blur-sm">
                <button
                  type="button"
                  onClick={() => setSnapToGrid((s) => !s)}
                  title={snapToGrid ? "Snap to Grid: ON (click for free scrub)" : "Snap to Grid: OFF (free smooth scrub)"}
                  className={`flex h-7 w-7 items-center justify-center rounded-md transition cursor-pointer ${
                    snapToGrid ? "bg-[#7c3aed] text-white" : "text-[#9b89c4] hover:bg-[#1e1238] hover:text-white"
                  }`}
                >
                  <Magnet className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setZoomLevel((z) => Math.max(0.35, Number((z / 1.35).toFixed(2))))}
                  title="Zoom Out"
                  aria-label="Zoom Out"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-[#c9bce8] hover:bg-[#1e1238] hover:text-white cursor-pointer"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="font-mono text-[10px] text-[#9b89c4] w-10 text-center">
                  {Math.round(zoomLevel * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoomLevel((z) => Math.min(16, Number((z * 1.35).toFixed(2))))}
                  title="Zoom In"
                  aria-label="Zoom In"
                  className="flex h-7 w-7 items-center justify-center rounded-md text-[#c9bce8] hover:bg-[#1e1238] hover:text-white cursor-pointer"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* TRACK ROWS + SMOOTH 60FPS FULL-HEIGHT WHITE PLAYHEAD */}
            <div className="relative">
              <div
                className="pointer-events-none absolute top-0 bottom-0 z-10 w-[1.5px] bg-white shadow-[0_0_8px_rgba(255,255,255,0.75)]"
                style={{ left: 248 + (smoothStep / 16) * barWidth }}
              />

              {showAutomation && selectedTrack && (() => {
                const laneKey = `${selectedTrack.id}:${automationParam}`;
                const pts = (automationPoints[laneKey] ?? [
                  { bar: 0, value: 0.72 },
                  { bar: 4, value: 0.85 },
                  { bar: 8, value: 0.6 },
                ]).sort((a, b) => a.bar - b.bar);
                const laneW = TOTAL_BARS * barWidth;
                const laneH = 44;
                const poly = pts
                  .map((p) => `${(p.bar / TOTAL_BARS) * laneW},${(1 - p.value) * laneH}`)
                  .join(" ");
                return (
                  <div className="flex h-[56px] border-b border-[#3a2566] bg-[linear-gradient(90deg,#1b0f38_0%,#0f0820_100%)]">
                    <div className="sticky left-0 z-20 flex w-[248px] shrink-0 items-center justify-between border-r border-[#2e1f4d] bg-[#140a2b] px-2.5">
                      <div className="min-w-0">
                        <div className="truncate text-[10px] font-semibold uppercase tracking-wider text-[#c084fc]">
                          {selectedTrack.name} · Auto
                        </div>
                        <select
                          value={automationParam}
                          onChange={(e) =>
                            setAutomationParam(e.target.value as "Volume" | "Pan" | "FX Mix")
                          }
                          aria-label="Automation parameter"
                          className="mt-0.5 rounded border border-[#322059] bg-[#0e081c] px-1.5 py-0.5 text-[10px] text-white"
                        >
                          <option value="Volume">Volume</option>
                          <option value="Pan">Pan</option>
                          <option value="FX Mix">FX Mix</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setAutomationPoints((prev) => {
                            const next = { ...prev };
                            delete next[laneKey];
                            return next;
                          })
                        }
                        className="rounded px-1.5 py-0.5 text-[10px] text-[#9b89c4] hover:bg-[#241645] hover:text-white cursor-pointer"
                      >
                        Reset
                      </button>
                    </div>
                    <div
                      className="relative flex-1 cursor-crosshair py-1.5"
                      title="Click to add an automation breakpoint"
                      onClick={(e) => {
                        const rect = e.currentTarget.getBoundingClientRect();
                        const bar = Math.max(
                          0,
                          Math.min(TOTAL_BARS, ((e.clientX - rect.left) / rect.width) * TOTAL_BARS),
                        );
                        const value = Math.max(
                          0,
                          Math.min(1, 1 - (e.clientY - rect.top) / rect.height),
                        );
                        setAutomationPoints((prev) => ({
                          ...prev,
                          [laneKey]: [...pts, { bar: Number(bar.toFixed(2)), value: Number(value.toFixed(2)) }],
                        }));
                      }}
                    >
                      <svg
                        viewBox={`0 0 ${laneW} ${laneH}`}
                        preserveAspectRatio="none"
                        className="h-full w-full overflow-visible"
                      >
                        <polyline
                          fill="none"
                          stroke="#a855f7"
                          strokeWidth="2"
                          points={poly}
                        />
                        {pts.map((p, idx) => (
                          <circle
                            key={`${p.bar}-${idx}`}
                            cx={(p.bar / TOTAL_BARS) * laneW}
                            cy={(1 - p.value) * laneH}
                            r="4"
                            fill="#ffffff"
                            stroke="#a855f7"
                            strokeWidth="2"
                          />
                        ))}
                      </svg>
                    </div>
                  </div>
                );
              })()}

              {tracks.map((track, trackIdx) => {
                const isSelected = track.id === selectedTrack?.id;
                const drumPeaksCache =
                  track.kind === "drums" && track.drumPattern ? track.drumPattern : null;
                const peerOnTrack = activeRemotePeers.find((p) => p.editingTrackId === track.id);
                const panAngle = track.pan * 135;

                return (
                  <div
                    key={track.id}
                    className={`flex h-[84px] border-b border-[#23173d] ${
                      track.isLiveRecording
                        ? "bg-rose-950/25"
                        : isSelected
                          ? "bg-[#1c1038]/85"
                          : "bg-transparent hover:bg-purple-950/20"
                    }`}
                  >
                    {/* BANDLAB-EXACT TRACK HEADER (s06.png) */}
                    <div
                      onClick={() => setSelectedTrackId(track.id)}
                      className={`sticky left-0 z-20 flex w-[248px] shrink-0 flex-col justify-between border-r border-[#2e1f4d] px-3 py-2 cursor-pointer ${
                        isSelected
                          ? "bg-[linear-gradient(90deg,#25144a_0%,#180d31_100%)]"
                          : "bg-[#100820]/95 hover:bg-[#170c2e]"
                      }`}
                    >
                      {/* Row 1: 01 Track Name + M / S + remove */}
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-mono text-[10px] font-semibold text-[#9b89c4] shrink-0">
                            {String(trackIdx + 1).padStart(2, "0")}
                          </span>
                          <span className="truncate text-xs font-semibold text-white">{track.name}</span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateTrack(track.id, (t) => ({ ...t, muted: !t.muted }));
                            }}
                            className={`h-5 w-5 rounded text-[10px] font-bold cursor-pointer ${
                              track.muted ? "bg-rose-600 text-white" : "bg-[#231542] text-[#a493c9] hover:text-white"
                            }`}
                          >
                            M
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              updateTrack(track.id, (t) => ({ ...t, solo: !t.solo }));
                            }}
                            className={`h-5 w-5 rounded text-[10px] font-bold cursor-pointer ${
                              track.solo ? "bg-amber-400 text-black" : "bg-[#231542] text-[#a493c9] hover:text-white"
                            }`}
                          >
                            S
                          </button>
                          {!track.isLiveRecording && (
                            <>
                              <button
                                type="button"
                                disabled={trackIdx === 0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  moveTrack(track.id, -1);
                                }}
                                title="Move track up"
                                aria-label="Move track up"
                                className="flex h-5 w-4 items-center justify-center rounded text-[#9b89c4] hover:text-white disabled:opacity-25 cursor-pointer"
                              >
                                <ChevronUp className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                disabled={trackIdx === tracks.length - 1}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  moveTrack(track.id, 1);
                                }}
                                title="Move track down"
                                aria-label="Move track down"
                                className="flex h-5 w-4 items-center justify-center rounded text-[#9b89c4] hover:text-white disabled:opacity-25 cursor-pointer"
                              >
                                <ChevronDown className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  pushUndo();
                                  setTracks((prev) => {
                                    const next = prev.filter((t) => t.id !== track.id);
                                    if (selectedTrackId === track.id) {
                                      setSelectedTrackId(next[0]?.id ?? "");
                                    }
                                    return next;
                                  });
                                  broadcastTrackDelete(track.id);
                                  flashBanner(`Deleted track "${track.name}"`);
                                }}
                                title={`Delete ${track.name}`}
                                aria-label={`Delete ${track.name}`}
                                className="flex h-5 w-5 items-center justify-center rounded text-[#9b89c4] hover:bg-rose-500/20 hover:text-rose-400 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Row 2: BandLab Colored FX Pill Badge */}
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTrackId(track.id);
                            setEditorOpen(true);
                            setEditorTab("fx");
                          }}
                          className="inline-flex max-w-[165px] items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white truncate cursor-pointer hover:brightness-110"
                          style={{
                            backgroundColor:
                              (track.fxChain?.length ?? 0) > 0 ? track.color : "#251647",
                          }}
                        >
                          <span className="italic font-bold">FX</span>
                          <span className="truncate">
                            {track.activePresetName ||
                              ((track.fxChain?.length ?? 0) > 0 ? `${track.fxChain?.length} active` : "+FX")}
                          </span>
                        </button>
                        {track.isLiveRecording ? (
                          <span className="text-[10px] text-rose-400 font-semibold animate-pulse">● REC</span>
                        ) : peerOnTrack ? (
                          <span className="text-[10px] text-[#c084fc] truncate">{peerOnTrack.handle}</span>
                        ) : null}
                      </div>

                      {/* Row 3: Horizontal Volume Slider + White Circular L/R Pan Knob */}
                      <div className="flex items-center gap-2.5">
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.02}
                          value={track.volume}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) =>
                            updateTrack(track.id, (t) => ({ ...t, volume: Number(e.target.value) }))
                          }
                          className="flex-1 h-1 accent-[#a855f7]"
                          aria-label={`${track.name} volume`}
                        />
                        <div
                          className="flex items-center gap-0.5 shrink-0 select-none"
                          title={`Pan: ${track.pan === 0 ? "Center" : track.pan < 0 ? `L${Math.round(-track.pan * 100)}` : `R${Math.round(track.pan * 100)}`} (double-click to center)`}
                          onClick={(e) => e.stopPropagation()}
                          onDoubleClick={() => updateTrack(track.id, (t) => ({ ...t, pan: 0 }))}
                        >
                          <span className="text-[8px] font-mono text-[#7c6ba3]">L</span>
                          <button
                            type="button"
                            onClick={() => {
                              const nextPan = track.pan < -0.3 ? 0 : track.pan > 0.3 ? -0.6 : 0.6;
                              updateTrack(track.id, (t) => ({ ...t, pan: nextPan }));
                            }}
                            aria-label={`${track.name} pan`}
                            className="relative flex h-5 w-5 items-center justify-center rounded-full bg-white shadow cursor-pointer"
                          >
                            <span
                              className="block h-2 w-[2px] rounded-full bg-[#120b22] origin-bottom"
                              style={{ transform: `translateY(-2px) rotate(${panAngle}deg)` }}
                            />
                          </button>
                          <span className="text-[8px] font-mono text-[#7c6ba3]">R</span>
                        </div>
                      </div>
                    </div>

                    {/* TIMELINE LANE WITH SUB-BEAT GRIDLINES & LIVE VOCAL / WAVEFORM / MIDI CLIPS */}
                    <div className="relative flex" style={{ width: TOTAL_BARS * barWidth }}>
                      {Array.from({ length: TOTAL_BARS }, (_, bar) => (
                        <div
                          key={bar}
                          onClick={() => addClipAtBar(track.id, bar)}
                          style={{ width: barWidth }}
                          className="relative h-full border-r border-[#271b42] hover:bg-purple-500/[0.04] cursor-cell flex"
                        >
                          <div className="flex-1 border-r border-[#1a1130]" />
                          <div className="flex-1 border-r border-[#1a1130]" />
                          <div className="flex-1 border-r border-[#1a1130]" />
                          <div className="flex-1" />
                        </div>
                      ))}

                      {track.clips.map((clip) => {
                        const isClipSelected =
                          selectedClipRef?.trackId === track.id && selectedClipRef?.clipId === clip.id;

                        const livePeaksArr =
                          track.isLiveRecording && track.livePeaks && track.livePeaks.length > 0
                            ? new Float32Array(track.livePeaks)
                            : null;

                        const clipPeaks =
                          livePeaksArr ??
                          (drumPeaksCache
                            ? computeDrumClipPeaks(drumPeaksCache, clip.lengthBars)
                            : audioPeaksByTrack[track.id] ?? computeGroovePeaks(clip.startBar + 3, clip.lengthBars, 200, false));

                        return (
                          <div
                            key={clip.id}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              setSelectedTrackId(track.id);
                              setSelectedClipRef({ trackId: track.id, clipId: clip.id });
                              if (track.isLiveRecording) return;
                              pushUndo();
                              (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                              clipDragRef.current = {
                                mode: "move",
                                trackId: track.id,
                                clipId: clip.id,
                                startX: e.clientX,
                                startY: e.clientY,
                                origStartBar: clip.startBar,
                                origLengthBars: clip.lengthBars,
                              };
                            }}
                            onPointerMove={(e) => {
                              const drag = clipDragRef.current;
                              if (!drag || drag.clipId !== clip.id) return;
                              e.stopPropagation();
                              const deltaBars = (e.clientX - drag.startX) / barWidth;
                              const stepSnap = snapToGrid ? 0.25 : 0.0625;
                              if (drag.mode === "move") {
                                const rawStart = drag.origStartBar + deltaBars;
                                const snapped = Math.round(rawStart / stepSnap) * stepSnap;
                                const nextStart = Math.max(
                                  0,
                                  Math.min(TOTAL_BARS - drag.origLengthBars, Number(snapped.toFixed(3))),
                                );

                                // Allow vertical drag to move clip onto another track lane!
                                const deltaY = e.clientY - drag.startY;
                                if (Math.abs(deltaY) >= 56) {
                                  const dir = deltaY > 0 ? 1 : -1;
                                  const curIdx = tracksRef.current.findIndex((t) => t.id === drag.trackId);
                                  const targetTrack = tracksRef.current[curIdx + dir];
                                  if (targetTrack && targetTrack.kind === track.kind && !targetTrack.isLiveRecording) {
                                    const movingClip = tracksRef.current[curIdx]?.clips.find((c) => c.id === drag.clipId);
                                    if (movingClip) {
                                      // Preserve audio buffer & peaks on the target track
                                      const buf = clipBuffersRef.current[drag.clipId] ?? audioBuffersRef.current[drag.trackId];
                                      if (buf) {
                                        clipBuffersRef.current[drag.clipId] = buf;
                                        if (!audioBuffersRef.current[targetTrack.id]) {
                                          audioBuffersRef.current[targetTrack.id] = buf;
                                        }
                                      }
                                      setTracks((prev) =>
                                        prev.map((t) => {
                                          if (t.id === drag.trackId) {
                                            return { ...t, clips: t.clips.filter((c) => c.id !== drag.clipId) };
                                          }
                                          if (t.id === targetTrack.id) {
                                            return { ...t, clips: [...t.clips, { ...movingClip, startBar: nextStart }] };
                                          }
                                          return t;
                                        }),
                                      );
                                      drag.trackId = targetTrack.id;
                                      drag.startY = e.clientY;
                                      setSelectedTrackId(targetTrack.id);
                                      setSelectedClipRef({ trackId: targetTrack.id, clipId: drag.clipId });
                                      return;
                                    }
                                  }
                                }

                                updateTrack(drag.trackId, (t) => ({
                                  ...t,
                                  clips: t.clips.map((c) => (c.id === drag.clipId ? { ...c, startBar: nextStart } : c)),
                                }));
                              } else {
                                const rawLen = drag.origLengthBars + deltaBars;
                                const snapped = Math.round(rawLen / stepSnap) * stepSnap;
                                const nextLen = Math.max(
                                  0.25,
                                  Math.min(TOTAL_BARS - drag.origStartBar, Number(snapped.toFixed(3))),
                                );
                                updateTrack(drag.trackId, (t) => ({
                                  ...t,
                                  clips: t.clips.map((c) => (c.id === drag.clipId ? { ...c, lengthBars: nextLen } : c)),
                                }));
                              }
                            }}
                            onPointerUp={(e) => {
                              if (clipDragRef.current?.clipId === clip.id) {
                                e.stopPropagation();
                                clipDragRef.current = null;
                              }
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTrackId(track.id);
                              setSelectedClipRef({ trackId: track.id, clipId: clip.id });
                            }}
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              setSelectedTrackId(track.id);
                              setEditorOpen(true);
                              setEditorTab("editor");
                            }}
                            style={{
                              left: clip.startBar * barWidth + 1,
                              width: Math.max(24, clip.lengthBars * barWidth - 2),
                              backgroundColor: track.isLiveRecording ? "rgba(244,63,94,0.22)" : `${track.color}26`,
                              borderColor: track.isLiveRecording
                                ? "#f43f5e"
                                : isClipSelected
                                  ? "#ffffff"
                                  : `${track.color}cc`,
                            }}
                            className={`group/clip absolute top-[3px] bottom-[3px] rounded-[4px] border overflow-hidden flex flex-col cursor-grab active:cursor-grabbing touch-none ${
                              track.isLiveRecording
                                ? "ring-2 ring-rose-500/60 shadow-[0_0_16px_rgba(244,63,94,0.35)]"
                                : isClipSelected
                                  ? "ring-1 ring-white/80 z-10"
                                  : ""
                            }`}
                          >
                            <div
                              style={{ backgroundColor: track.isLiveRecording ? "#e11d48" : `${track.color}cc` }}
                              className="flex items-center justify-between gap-1 px-1.5 py-[2px] text-[10px] font-medium text-white truncate leading-tight pointer-events-none"
                            >
                              <span className="truncate">
                                {track.isLiveRecording
                                  ? `● REC LIVE · ${track.recordingBy ?? "collab"}`
                                  : clip.name}
                              </span>
                              {track.isLiveRecording && (
                                <span className="rounded bg-black/35 px-1 text-[8px] font-semibold uppercase tracking-wide shrink-0">
                                  Silent to you
                                </span>
                              )}
                            </div>

                            <div className="flex-1 flex items-center px-0.5 overflow-hidden pointer-events-none">
                              {(track.kind === "synth" || track.kind === "bass" || track.kind === "guitar") && track.midiNotes ? (
                                <MidiClipCanvas
                                  notes={track.midiNotes}
                                  lengthBars={clip.lengthBars}
                                  color={track.color}
                                  height={48}
                                  muted={track.muted}
                                />
                              ) : (
                                <WaveformCanvas
                                  peaks={clipPeaks}
                                  color={track.isLiveRecording ? "#fb7185" : track.color}
                                  height={48}
                                  muted={track.muted}
                                />
                              )}
                            </div>

                            {/* RIGHT-EDGE CLIP RESIZE HANDLE */}
                            {!track.isLiveRecording && (
                              <div
                                title="Drag to trim or extend clip"
                                onPointerDown={(e) => {
                                  e.stopPropagation();
                                  pushUndo();
                                  (e.currentTarget.parentElement as HTMLElement)?.setPointerCapture(e.pointerId);
                                  clipDragRef.current = {
                                    mode: "resize",
                                    trackId: track.id,
                                    clipId: clip.id,
                                    startX: e.clientX,
                                    startY: e.clientY,
                                    origStartBar: clip.startBar,
                                    origLengthBars: clip.lengthBars,
                                  };
                                }}
                                className="absolute top-0 right-0 bottom-0 w-2 cursor-ew-resize bg-white/0 hover:bg-white/40 transition"
                              />
                            )}
                          </div>
                        );
                      })}

                      {automationOpen && (
                        <div className="absolute inset-0 z-10 flex items-stretch bg-black/40">
                          {Array.from({ length: TOTAL_BARS }, (_, bar) => {
                            const vals = track.automationVolume ?? Array(TOTAL_BARS).fill(1);
                            const v = vals[bar] ?? 1;
                            return (
                              <div
                                key={bar}
                                style={{ width: barWidth }}
                                className="relative flex items-end justify-center border-r border-purple-400/25 px-2 pb-1"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  const nextVal = Math.max(0.15, Math.min(1, Number((1 - (e.clientY - rect.top) / rect.height).toFixed(2))));
                                  updateTrack(track.id, (t) => {
                                    const base = [...(t.automationVolume ?? Array(TOTAL_BARS).fill(1))];
                                    base[bar] = nextVal;
                                    return { ...t, automationVolume: base };
                                  });
                                }}
                                title={`Click to set Bar ${bar + 1} volume automation`}
                              >
                                <div
                                  className="w-full rounded-t bg-purple-500/35 border-t-2 border-[#c084fc] pointer-events-none"
                                  style={{ height: `${Math.round(v * 100)}%` }}
                                />
                                <span className="pointer-events-none absolute top-1 right-1.5 font-mono text-[9px] text-[#e9d5ff]">
                                  {Math.round(v * 100)}%
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* RIGHT LYRICS / NOTES PANEL — BANDLAB EXACT */}
        {rightDrawer === "lyrics" && (
          <aside
            className="w-[300px] shrink-0 border-l border-[#2e1f4d] flex flex-col"
            style={{ background: "linear-gradient(180deg, #130a29 0%, #090612 100%)" }}
          >
            <div className="flex items-center justify-between border-b border-[#2e1f4d] px-4 py-3">
              <span className="text-xs font-semibold text-white">Lyrics/Notes</span>
              <button
                type="button"
                onClick={() => setRightDrawer("none")}
                className="text-[#a493c9] hover:text-white cursor-pointer"
                aria-label="Close Lyrics/Notes"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <textarea
              value={lyricsText}
              onChange={(e) => setLyricsText(e.target.value)}
              placeholder="Write lyrics, hook ideas, or mix notes..."
              className="flex-1 w-full resize-none bg-transparent p-4 text-sm leading-relaxed text-[#e9e0ff] placeholder:text-[#7c6ba3] focus:outline-none"
            />
          </aside>
        )}
      </div>

      {/* BANDLAB FULL STUDIO BOTTOM DOCK — PURPLE-BLACK OMBRE */}
      <section
        className="shrink-0 border-t border-[#2e1f4d]"
        style={{ background: "linear-gradient(180deg, #140b2c 0%, #090512 100%)" }}
      >
        <div className="flex h-10 items-center justify-between border-b border-[#2e1f4d] px-3 overflow-x-auto gap-3">
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditorOpen(true);
                setEditorTab("autopitch");
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium cursor-pointer ${
                editorOpen && editorTab === "autopitch" ? "bg-[#2a1852] text-white" : "text-[#a493c9] hover:text-white"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" /> AutoPitch
              {selectedTrack?.autoPitch?.enabled && <span className="h-1.5 w-1.5 rounded-full bg-[#c084fc]" />}
            </button>

            <button
              type="button"
              onClick={() => {
                setEditorOpen(true);
                setEditorTab("fx");
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium cursor-pointer ${
                editorOpen && editorTab === "fx" ? "bg-[#2a1852] text-white" : "text-[#a493c9] hover:text-white"
              }`}
            >
              <Wand2 className="h-3.5 w-3.5" /> FX Effects
              {(selectedTrack?.fxChain?.length ?? 0) > 0 && (
                <span className="text-[10px] text-[#c084fc]">({selectedTrack?.fxChain?.length})</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setEditorOpen(true);
                setEditorTab("editor");
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium cursor-pointer ${
                editorOpen && editorTab === "editor" ? "bg-[#2a1852] text-white" : "text-[#a493c9] hover:text-white"
              }`}
            >
              {selectedTrack?.kind === "drums" ? <Drum className="h-3.5 w-3.5" /> : <Piano className="h-3.5 w-3.5" />}
              Editor
            </button>

            <button
              type="button"
              onClick={() => {
                setEditorOpen(true);
                setEditorTab("sampler");
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium cursor-pointer ${
                editorOpen && editorTab === "sampler" ? "bg-[#2a1852] text-white" : "text-[#8e7ab8] hover:text-white"
              }`}
            >
              <Grid className="h-3.5 w-3.5" /> Sampler
            </button>

            <button
              type="button"
              onClick={() => {
                setEditorOpen(true);
                setEditorTab("tuner");
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium cursor-pointer ${
                editorOpen && editorTab === "tuner" ? "bg-[#2a1852] text-white" : "text-[#8e7ab8] hover:text-white"
              }`}
            >
              <Radio className="h-3.5 w-3.5" /> Tuner
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setRightDrawer((d) => (d === "lyrics" ? "none" : "lyrics"))}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium cursor-pointer ${
                rightDrawer === "lyrics" ? "bg-[#2a1852] text-white" : "text-[#a493c9] hover:text-white"
              }`}
            >
              <FileText className="h-3.5 w-3.5" /> Lyrics/Notes
            </button>

            <button
              type="button"
              onClick={() => setBandLabImportOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-[#a493c9] hover:bg-[#1e1238] hover:text-white cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5" /> Import BandLab
            </button>

            <button
              type="button"
              onClick={() => {
                setImporterTab("vst");
                setImporterOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-[#a493c9] hover:bg-[#1e1238] hover:text-white cursor-pointer"
            >
              <Cpu className="h-3.5 w-3.5" /> Plugins &amp; VST
            </button>

            <button
              type="button"
              onClick={() => setShortcutsOpen(true)}
              className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium text-[#a493c9] hover:bg-[#1e1238] hover:text-white cursor-pointer"
              title="Keyboard Shortcuts (?)"
            >
              ⌘ Shortcuts
            </button>

            <button
              type="button"
              onClick={() => setEditorOpen((o) => !o)}
              aria-label={editorOpen ? "Collapse bottom panel" : "Expand bottom panel"}
              className="inline-flex items-center gap-1 rounded-full p-1 text-xs text-[#a493c9] hover:text-white cursor-pointer"
            >
              {editorOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {editorOpen && selectedTrack && (
          <div
            className="h-[248px] overflow-auto p-3"
            style={{ background: "linear-gradient(180deg, #0d071b 0%, #07040d 100%)" }}
          >
            {editorTab === "editor" && selectedTrack.kind === "drums" && selectedTrack.drumPattern && (
              <div className="min-w-[700px] space-y-1.5">
                {DRUM_ROWS.map((row) => (
                  <div key={row.key} className="grid grid-cols-[115px_repeat(16,minmax(0,1fr))] items-center gap-1">
                    <button
                      type="button"
                      onClick={() => yartAudio.triggerVoice(row.inst, 0, selectedTrack.volume, false, selectedTrack.pan)}
                      className="text-left text-xs font-medium text-[#c7cdd8] hover:text-white px-2 py-1 rounded bg-[#181a20] cursor-pointer"
                    >
                      {row.label}
                    </button>
                    {selectedTrack.drumPattern![row.key].map((active, s) => {
                      const isNow = isPlaying && playheadStep % 16 === s;
                      return (
                        <button
                          key={s}
                          type="button"
                          onClick={() => toggleDrumCell(selectedTrack.id, row.key, s)}
                          aria-label={`${row.label} step ${s + 1}`}
                          className={`h-7 rounded-[3px] border cursor-pointer ${
                            active
                              ? "border-transparent"
                              : s % 4 === 0
                                ? "border-[#272a33] bg-[#1a1c23] hover:bg-[#252832]"
                                : "border-[#1d2027] bg-[#13151a] hover:bg-[#1e212a]"
                          } ${isNow ? "ring-1 ring-white" : ""}`}
                          style={active ? { backgroundColor: selectedTrack.color } : undefined}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            )}

            {editorTab === "editor" &&
              (selectedTrack.kind === "synth" || selectedTrack.kind === "bass" || selectedTrack.kind === "guitar") && (
                <div className="min-w-[720px] space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-white">Virtual Instrument:</span>
                      <select
                        value={selectedTrack.instrumentPatchId ?? (selectedTrack.kind === "bass" ? "spinz-808" : "rhodes-ep")}
                        onChange={(e) => {
                          const patchId = e.target.value;
                          const patch = VIRTUAL_INSTRUMENTS.find((v) => v.id === patchId);
                          updateTrack(selectedTrack.id, (t) => ({ ...t, instrumentPatchId: patchId }));
                          if (patch) {
                            yartAudio.triggerInstrumentNote(60, patch.engineVoice, selectedTrack.volume, selectedTrack.pan, selectedTrack.fxChain);
                          }
                        }}
                        className="rounded-md border border-[#2c303d] bg-[#181a22] px-2.5 py-1 text-xs font-medium text-white focus:border-[#a855f7] focus:outline-none"
                      >
                        {VIRTUAL_INSTRUMENTS.map((inst) => (
                          <option key={inst.id} value={inst.id}>
                            {inst.category} — {inst.name}
                          </option>
                        ))}
                      </select>
                      <span className="text-[10px] text-[#7c828f] hidden md:inline">
                        Press A–K on your keyboard to play live
                      </span>
                    </div>
                    <span className="font-mono text-[10px] text-[#7c828f]">
                      {selectedTrack.midiNotes?.length ?? 0} notes in bar
                    </span>
                  </div>
                  {PIANO_KEYS.map((key) => (
                    <div key={key.midi} className="grid grid-cols-[62px_repeat(16,minmax(0,1fr))] items-center gap-[2px]">
                      <button
                        type="button"
                        onClick={() =>
                          yartAudio.triggerInstrumentNote(
                            key.midi,
                            getTrackVoice(selectedTrack),
                            selectedTrack.volume,
                            selectedTrack.pan,
                            selectedTrack.fxChain,
                            selectedTrack.autoPitch,
                          )
                        }
                        className={`h-[11px] px-1.5 text-left font-mono text-[9px] leading-none rounded-l-[2px] cursor-pointer ${
                          activeKbdMidi === key.midi
                            ? "bg-[#a855f7] text-white"
                            : key.black
                              ? "bg-[#1e2027] text-[#8e95a3]"
                              : "bg-[#e4e7ec] text-[#111214] font-semibold"
                        }`}
                      >
                        {key.label}
                      </button>
                      {Array.from({ length: 16 }, (_, s) => {
                        const active = (selectedTrack.midiNotes ?? []).some(
                          (n) => n.midi === key.midi && n.step === s,
                        );
                        const isNow = isPlaying && playheadStep % 16 === s;
                        return (
                          <button
                            key={s}
                            type="button"
                            onClick={() => toggleMidiNote(selectedTrack.id, key.midi, s)}
                            className={`h-[11px] rounded-[2px] cursor-pointer ${
                              active
                                ? ""
                                : key.black
                                  ? "bg-[#121318] hover:bg-[#232630]"
                                  : s % 4 === 0
                                    ? "bg-[#1a1c23] hover:bg-[#282b36]"
                                    : "bg-[#15171d] hover:bg-[#232630]"
                            } ${isNow ? "ring-1 ring-white/60" : ""}`}
                            style={active ? { backgroundColor: selectedTrack.color } : undefined}
                            aria-label={`${key.label} step ${s + 1}`}
                          />
                        );
                      })}
                    </div>
                  ))}
                </div>
              )}

            {editorTab === "editor" && selectedTrack.kind === "sampler" && (
              <SamplerPanel fxChain={selectedTrack.fxChain} />
            )}

            {editorTab === "editor" && selectedTrack.kind === "audio" && (
              <AudioRegionEditor
                track={selectedTrack}
                clip={
                  selectedClipRef?.trackId === selectedTrack.id
                    ? selectedTrack.clips.find((c) => c.id === selectedClipRef.clipId)
                    : selectedTrack.clips[0]
                }
                rawPeaks={audioPeaksByTrack[selectedTrack.id]}
                smoothStep={smoothStep}
                totalBars={TOTAL_BARS}
                onSeekStep={(step) => {
                  yartAudio.stopAllAudioClips();
                  resyncAudioOnNextTickRef.current = true;
                  stepRef.current = Math.floor(step);
                  setPlayheadStep(Math.floor(step));
                  setSmoothStep(step);
                }}
                onUpdateClip={(clipId, patch) => {
                  tracksRef.current = tracksRef.current.map((t) =>
                    t.id === selectedTrack.id
                      ? { ...t, clips: t.clips.map((c) => (c.id === clipId ? { ...c, ...patch } : c)) }
                      : t,
                  );
                  updateTrack(selectedTrack.id, (t) => ({
                    ...t,
                    clips: t.clips.map((c) => (c.id === clipId ? { ...c, ...patch } : c)),
                  }));
                  if (isPlaying) {
                    yartAudio.stopAllAudioClips();
                    resyncAudioOnNextTickRef.current = true;
                  }
                }}
                onOpenAutoPitch={() => setEditorTab("autopitch")}
                onClose={() => setEditorOpen(false)}
              />
            )}

            {editorTab === "fx" && (
              <FxPedalboard
                trackName={selectedTrack.name}
                fxChain={selectedTrack.fxChain ?? []}
                activePresetName={selectedTrack.activePresetName}
                userPlugins={userPlugins}
                userPresets={userPresets}
                onChangeChain={(nextChain, presetName) => {
                  tracksRef.current = tracksRef.current.map((t) =>
                    t.id === selectedTrack.id
                      ? { ...t, fxChain: nextChain, activePresetName: presetName ?? t.activePresetName }
                      : t,
                  );
                  updateTrack(selectedTrack.id, (t) => ({
                    ...t,
                    fxChain: nextChain,
                    activePresetName: presetName ?? t.activePresetName,
                  }));
                  if (isPlaying && selectedTrack.kind === "audio") {
                    yartAudio.stopAllAudioClips();
                    resyncAudioOnNextTickRef.current = true;
                  }
                }}
                onSaveUserPreset={(preset) => {
                  setUserPresets((prev) => [preset, ...prev.filter((p) => p.id !== preset.id)]);
                  flashBanner(`Saved preset "${preset.name}"`);
                }}
                onOpenImporter={(t) => {
                  setImporterTab(t ?? "bandlab");
                  setImporterOpen(true);
                }}
              />
            )}

            {editorTab === "autopitch" && (
              <AutoPitchPanel
                settings={selectedTrack.autoPitch ?? DEFAULT_AUTOPITCH}
                voiceCleaner={Boolean(selectedTrack.voiceCleaner)}
                fxChain={selectedTrack.fxChain}
                onChange={(nextAp) => {
                  tracksRef.current = tracksRef.current.map((t) =>
                    t.id === selectedTrack.id ? { ...t, autoPitch: nextAp } : t,
                  );
                  updateTrack(selectedTrack.id, (t) => ({ ...t, autoPitch: nextAp }));
                  if (isPlaying && selectedTrack.kind === "audio") {
                    yartAudio.stopAllAudioClips();
                    resyncAudioOnNextTickRef.current = true;
                  }
                }}
                onToggleVoiceCleaner={(val) => updateTrack(selectedTrack.id, (t) => ({ ...t, voiceCleaner: val }))}
                onAudition={() => {
                  const decoded = audioBuffersRef.current[selectedTrack.id];
                  const activeSettings =
                    tracksRef.current.find((t) => t.id === selectedTrack.id)?.autoPitch ??
                    selectedTrack.autoPitch ??
                    DEFAULT_AUTOPITCH;
                  if (decoded) {
                    yartAudio.stopAllAudioClips();
                    yartAudio.playAudioBufferClip(
                      decoded,
                      selectedTrack.volume,
                      selectedTrack.pan,
                      selectedTrack.fxChain,
                      0,
                      Math.min(4.5, decoded.duration),
                      { ...activeSettings, enabled: true },
                    );
                  } else {
                    yartAudio.triggerAutoPitchDemo(activeSettings, selectedTrack.fxChain);
                  }
                }}
              />
            )}

            {editorTab === "sampler" && <SamplerPanel fxChain={selectedTrack.fxChain} />}

            {editorTab === "tuner" && <TunerPanel />}

            {editorTab === "lyrics" && (
              <textarea
                value={lyricsText}
                onChange={(e) => setLyricsText(e.target.value)}
                aria-label="Song lyrics and notes"
                className="h-full w-full resize-none rounded-lg border border-[#242730] bg-[#141519] p-3 font-sans text-sm leading-relaxed text-[#e4e6eb] focus:border-[#a855f7] focus:outline-none"
              />
            )}
          </div>
        )}
      </section>

      {/* BANDLAB EXACT 6-CARD NEW TRACK MODAL */}
      {addTrackOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-2xl rounded-2xl border border-[#2a2d36] bg-[#16181e] p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-white">New Track</h2>
                <p className="text-xs text-[#8e95a3]">Choose a track type — every instrument &amp; plugin is 100% free</p>
              </div>
              <button
                type="button"
                onClick={() => setAddTrackOpen(false)}
                className="rounded p-1 text-[#8e95a3] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {[
                { kind: "audio" as const, title: "Voice / Audio", desc: "Mic recording, AutoPitch & FX", icon: Mic, accent: "#ef4444" },
                { kind: "synth" as const, title: "Virtual Instruments", desc: "17+ keys, synths, strings & MIDI", icon: Music, accent: "#a855f7" },
                { kind: "drums" as const, title: "Drum Machine", desc: "6-lane 808 & kit step sequencer", icon: Drum, accent: "#a855f7" },
                { kind: "sampler" as const, title: "Sampler", desc: "16-pad custom audio chopper", icon: Grid, accent: "#f59e0b" },
                { kind: "guitar" as const, title: "Guitar", desc: "Tube amps, cabs & pedals", icon: Guitar, accent: "#ec4899" },
                { kind: "bass" as const, title: "Bass", desc: "808 subs, Reese & bass cabs", icon: Sliders, accent: "#10b981" },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.title}
                    type="button"
                    onClick={() => addNewTrack(card.kind)}
                    className="flex flex-col items-start rounded-xl border border-[#2a2d36] bg-[#101115] p-3.5 text-left hover:border-[#a855f7] transition cursor-pointer"
                  >
                    <div
                      className="flex h-9 w-9 items-center justify-center rounded-lg mb-2.5"
                      style={{ backgroundColor: `${card.accent}22`, color: card.accent }}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="text-sm font-semibold text-white">{card.title}</div>
                    <div className="text-[11px] text-[#7c828f] mt-0.5">{card.desc}</div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#343842] bg-[#101115] py-3 text-xs font-medium text-[#c7cdd8] hover:border-[#a855f7] hover:text-white cursor-pointer">
                <Upload className="h-4 w-4 text-[#a855f7]" />
                Import Audio File (WAV / MP3)
                <input type="file" accept="audio/*" onChange={handleImportAudioFile} className="sr-only" />
              </label>

              <button
                type="button"
                onClick={() => {
                  setAddTrackOpen(false);
                  setBandLabImportOpen(true);
                }}
                className="flex items-center justify-center gap-2 rounded-xl border border-[#2d323e] bg-[#101115] py-3 text-xs font-medium text-[#c7cdd8] hover:border-[#a855f7] hover:text-white cursor-pointer"
              >
                <Upload className="h-4 w-4 text-[#a855f7]" />
                Import from BandLab
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BANDLAB PRESET TRANSFER & VST / PLUGIN UPLOADER MODAL */}
      {importerOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true">
          <PluginImporterPanel
            isModal
            initialTab={importerTab}
            userPlugins={userPlugins}
            userPresets={userPresets}
            onClose={() => setImporterOpen(false)}
            onPluginImported={(plugin) => {
              setUserPlugins((prev) => [plugin, ...prev.filter((p) => p.id !== plugin.id)]);
              if (selectedTrack) {
                const mod = createModuleInstance(plugin, nextId("fxv"));
                updateTrack(selectedTrack.id, (t) => ({
                  ...t,
                  fxChain: [...(t.fxChain ?? []), mod],
                  activePresetName: "Custom Chain",
                }));
              }
              flashBanner(`Mounted plugin "${plugin.name}" on ${selectedTrack?.name ?? "track"}`);
            }}
            onPluginDeleted={(id) => setUserPlugins((prev) => prev.filter((p) => p.id !== id))}
            onPresetImported={(preset, applyNow) => {
              setUserPresets((prev) => [preset, ...prev.filter((p) => p.id !== preset.id)]);
              if (applyNow && selectedTrack) {
                const allPl = getAllFxPlugins();
                const instances = preset.modules
                  .map((m) => {
                    const def = allPl.find((p) => p.id === m.pluginId);
                    return def ? { ...createModuleInstance(def, nextId("fxtr"), m.params), enabled: m.enabled } : null;
                  })
                  .filter((x): x is FxModuleInstance => x !== null);
                updateTrack(selectedTrack.id, (t) => ({
                  ...t,
                  fxChain: instances,
                  activePresetName: preset.name,
                }));
                setEditorOpen(true);
                setEditorTab("fx");
                flashBanner(`Applied "${preset.name}" to ${selectedTrack.name}`);
              }
            }}
            onPresetDeleted={(id) => setUserPresets((prev) => prev.filter((p) => p.id !== id))}
          />
        </div>
      )}

      {/* BANDLAB-STYLE INVITE COLLABORATORS BY USERNAME MODAL */}
      <InviteCollaboratorsModal
        projectId={projectId}
        projectName={projectName}
        collabCode={collabCode}
        bpm={bpm}
        musicalKey={musicalKey}
        tracks={tracks}
        open={inviteModalOpen}
        onClose={() => setInviteModalOpen(false)}
        onCloudProjectLinked={(cloudId, cloudCode) => {
          setProjectId(cloudId);
          setCollabCode(cloudCode);
        }}
      />

      {/* GUIDED BANDLAB PROJECT STEM & MIDI IMPORT MODAL */}
      <BandLabImportModal
        open={bandLabImportOpen}
        onClose={() => setBandLabImportOpen(false)}
        onImportComplete={({ projectName: nextName, bpm: nextBpm, tracks: importedTracks }) => {
          if (nextName) setProjectName(nextName);
          if (nextBpm) setBpm(nextBpm);
          setTracks((prev) => {
            const onlyEmptyStarter = prev.every((t) => t.clips.length === 0 && !t.audioDataUrl);
            return onlyEmptyStarter ? importedTracks : [...prev, ...importedTracks];
          });
          if (importedTracks[0]) setSelectedTrackId(importedTracks[0].id);
          flashBanner(`Imported ${importedTracks.length} track${importedTracks.length === 1 ? "" : "s"} from BandLab`);
        }}
      />

      {/* BANDLAB KEYBOARD SHORTCUTS MODAL */}
      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-[130] flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setShortcutsOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-[#322059] bg-[#120b22] p-5 text-white shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">Keyboard Shortcuts</span>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                aria-label="Close shortcuts"
                className="rounded-lg p-1 text-[#9b89c4] hover:bg-[#241645] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-1.5 text-xs">
              {[
                ["Space", "Play / Pause"],
                ["Enter", "Return Playhead to Start"],
                ["S", "Split Clip at Playhead"],
                ["R", "Record / Stop Recording"],
                ["L", "Toggle Loop"],
                ["M", "Toggle Metronome"],
                ["G", "Toggle Snap to Grid"],
                ["A", "Toggle Automation Lane"],
                ["⌘ / Ctrl + D", "Duplicate Selected Clip"],
                ["Delete / Backspace", "Delete Selected Clip"],
                ["⌘ / Ctrl + Z", "Undo"],
                ["⌘ / Ctrl + Shift + Z", "Redo"],
                ["⌘ / Ctrl + S", "Save Project"],
                ["+ / - (or Pinch)", "Zoom Timeline In / Out"],
                ["Drag Clip / Right Edge", "Move Clip / Resize Clip"],
              ].map(([k, desc]) => (
                <div key={k} className="flex items-center justify-between rounded-lg bg-[#1a1033] px-3 py-1.5">
                  <span className="text-[#d8c7ff]">{desc}</span>
                  <kbd className="rounded border border-[#3a2566] bg-[#0e081c] px-2 py-0.5 font-mono text-[10px] font-semibold text-white">
                    {k}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

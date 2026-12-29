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
} from "lucide-react";
import { yartAudio, type InstrumentType } from "@/lib/audio-engine";
import { generateSamples } from "@/lib/catalog-data";
import {
  DEFAULT_COLLABORATORS,
  DEFAULT_COMMENTS,
  DEFAULT_FX,
  createStarterTracks,
  loadSavedProjects,
  saveProjectToStore,
  type CollabComment,
  type Collaborator,
  type DawTrack,
  type DrumRows,
  type ProjectRevision,
  type TrackKind,
} from "@/lib/projects-store";
import {
  BUILTIN_FX_PRESETS,
  DEFAULT_AUTOPITCH,
  VIRTUAL_INSTRUMENTS,
  createModuleInstance,
  getAllFxPlugins,
  loadUserPlugins,
  loadUserPresets,
  type FxModuleInstance,
  type FxPluginDef,
  type FxPreset,
} from "@/lib/plugins-and-presets";
import { BrandLogo } from "@/components/yart/brand-logo";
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
import { SamplerPanel } from "@/components/yart/studio/sampler-panel";
import { TunerPanel } from "@/components/yart/studio/tuner-panel";
import { PluginImporterPanel } from "@/components/yart/studio/plugin-importer-modal";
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
type RightDrawer = "none" | "sounds" | "collab" | "plugins";
type CollabSubTab = "room" | "revisions";

const TOTAL_BARS = 8;
const BAR_WIDTH = 160;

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

  const [projectId, setProjectId] = useState("proj-cobalt");
  const [projectName, setProjectName] = useState("Cobalt Session");
  const [collabCode, setCollabCode] = useState("YART-4920");
  const [tracks, setTracks] = useState<DawTrack[]>(() => createStarterTracks());
  const [audioPeaksByTrack, setAudioPeaksByTrack] = useState<Record<string, Float32Array>>({});
  const [selectedTrackId, setSelectedTrackId] = useState<string>("trk-drums");
  const [selectedClipRef, setSelectedClipRef] = useState<{ trackId: string; clipId: string } | null>({
    trackId: "trk-drums",
    clipId: "c-d1",
  });

  const [collaborators, setCollaborators] = useState<Collaborator[]>(DEFAULT_COLLABORATORS);
  const [comments, setComments] = useState<CollabComment[]>(DEFAULT_COMMENTS);
  const [revisions, setRevisions] = useState<ProjectRevision[]>(() => [
    {
      id: "rev-2",
      version: 2,
      note: "Added Cobalt Keys arp + sub bass drop on Bar 5",
      author: "@milavance",
      createdAt: "10m ago",
      bpm: 120,
      musicalKey: "C Minor",
      tracks: createStarterTracks(),
    },
    {
      id: "rev-1",
      version: 1,
      note: "Initial 808 drum skeleton",
      author: "@yart_creator",
      createdAt: "42m ago",
      bpm: 120,
      musicalKey: "C Minor",
      tracks: createStarterTracks().slice(0, 2),
    },
  ]);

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

  const [editorOpen, setEditorOpen] = useState(true);
  const [editorTab, setEditorTab] = useState<EditorTab>("editor");
  const [rightDrawer, setRightDrawer] = useState<RightDrawer>("sounds");
  const [collabSubTab, setCollabSubTab] = useState<CollabSubTab>("room");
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
  const tracksRef = useRef(tracks);
  const loopEnabledRef = useRef(loopEnabled);
  const loopBarsRef = useRef(loopBars);
  const metronomeRef = useRef(metronomeOn);
  const stepRef = useRef(0);
  const lastStepTimestampRef = useRef(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const localRecordingTrackIdRef = useRef<string | null>(null);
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
          setRightDrawer("collab");
          flashBanner(`Joined live collab room ${matched.collabCode}`);
        }
      } else {
        if (paramCollab) {
          const cleanCode = paramCollab.toUpperCase();
          setCollabCode(cleanCode);
          setProjectId(`proj-${cleanCode.toLowerCase()}`);
          setProjectName(`Collab Room ${cleanCode}`);
          setRightDrawer("collab");
          flashBanner(`Opened live collab room ${cleanCode}`);
        }
        if (paramFork) {
          setProjectId(`proj-fork-${Math.floor(Math.random() * 9000 + 1000)}`);
          setProjectName(`${paramFork} (Fork)`);
          setCollabCode(`YART-${Math.floor(Math.random() * 9000 + 1000)}`);
          flashBanner(`Forked "${paramFork}" into Studio`);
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
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (editorTab === "sampler") return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key.toLowerCase() === "a" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        setShowAutomation((prev) => !prev);
        return;
      }
      const midi = KEYBOARD_MAP[e.key.toLowerCase()];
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

  // Step audio scheduler
  useEffect(() => {
    if (!isPlaying) return;
    yartAudio.ensureContext();
    const stepMs = (60 / bpm / 4) * 1000;

    const tick = () => {
      const maxSteps = (loopEnabledRef.current ? loopBarsRef.current : TOTAL_BARS) * 16;
      const step = stepRef.current % maxSteps;
      lastStepTimestampRef.current = performance.now();
      setPlayheadStep(step);

      const currentBar = Math.floor(step / 16);
      const stepInBar = step % 16;

      if (metronomeRef.current && stepInBar % 4 === 0) {
        yartAudio.triggerMetronome(stepInBar === 0);
      }

      const list = tracksRef.current;
      const anySolo = list.some((t) => t.solo);
      const gainScale = list.length > 10 ? 6 / list.length : 1;

      for (let i = 0; i < list.length; i++) {
        const track = list[i];
        // Never emit sound for a track that someone is currently recording live — silent until you play it yourself
        if (track.isLiveRecording) continue;
        const audible = anySolo ? track.solo : !track.muted;
        if (!audible) continue;
        const activeClip = track.clips.find(
          (c) => currentBar >= c.startBar && currentBar < c.startBar + c.lengthBars,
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
          const decoded = audioBuffersRef.current[track.id];
          if (decoded && stepInBar === 0 && currentBar === activeClip.startBar) {
            yartAudio.playAudioBufferClip(decoded, effVol, track.pan, track.fxChain, 0, (60 / bpm) * 4 * activeClip.lengthBars);
          } else if (!decoded && stepInBar % 4 === 0) {
            yartAudio.triggerInstrumentNote(
              60 + ((stepInBar + i * 2) % 7),
              "rhodes",
              effVol * 0.55,
              track.pan,
              track.fxChain,
              track.autoPitch,
              0.24,
            );
          }
        }
      }

      stepRef.current = (step + 1) % maxSteps;
    };

    tick();
    const timer = window.setInterval(tick, stepMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, bpm, getTrackVoice]);

  // Smooth 60fps playhead interpolation
  useEffect(() => {
    let rafId = 0;

    const frame = (now: number) => {
      if (isPlaying) {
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
    };
  }, []);

  const handleStop = () => {
    setIsPlaying(false);
    stepRef.current = 0;
    setPlayheadStep(0);
    setSmoothStep(0);
  };

  const handleJumpToBar = (barIndex: number) => {
    const step = barIndex * 16;
    stepRef.current = step;
    setPlayheadStep(step);
    setSmoothStep(step);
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

    saveProjectToStore({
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
    });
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

    const recId = nextId("trk-mic");
    const startBar = Math.min(TOTAL_BARS - 1, Math.floor(playheadStep / 16));
    const liveTrack: DawTrack = {
      id: recId,
      name: `${activeDisplayName}'s Vocal Take`,
      kind: "audio",
      color: "#ec4899",
      volume: 0.85,
      pan: 0,
      muted: false,
      solo: false,
      fx: { ...DEFAULT_FX },
      autoPitch: { ...DEFAULT_AUTOPITCH, enabled: true, strength: 70, mode: "Modern Rap", key: "C", scale: "Minor" },
      voiceCleaner: true,
      addedBy: activeHandle,
      lastEditedBy: activeHandle,
      updatedAtMs: nowMs(),
      isLiveRecording: true,
      recordingBy: activeHandle,
      livePeaks: [],
      liveProgressBars: 0.2,
      clips: [{ id: nextId("clip-rec"), name: `Vocal Take (${activeHandle})`, startBar, lengthBars: 0.25 }],
    };

    localRecordingTrackIdRef.current = recId;
    setTracks((prev) => [...prev, liveTrack]);
    setSelectedTrackId(recId);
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
      setIsRecording(true);
      setIsPlaying(true);
      flashBanner("Recording live — collaborators see your waveform draw silently in real time");
      localRecTimerRef.current = window.setInterval(() => {
        tickCount += 1;
        livePeaksBuf.push(sampleVocalPhrasePeak(tickCount));
        const progBars = Math.min(TOTAL_BARS - startBar, Math.max(0.25, tickCount * 0.08));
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
      }, 90);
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
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };
      recorder.onstop = async () => {
        if (localRecTimerRef.current) {
          window.clearInterval(localRecTimerRef.current);
          localRecTimerRef.current = null;
        }
        stream.getTracks().forEach((t) => t.stop());
        localRecStreamRef.current = null;
        const blob = new Blob(chunks, { type: "audio/webm" });
        const url = URL.createObjectURL(blob);
        let finalPeaks = livePeaksBuf.length > 0 ? livePeaksBuf : [0.2, 0.5, 0.4];
        let audioDataUrl: string | undefined;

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
            const peaks = extractAudioBufferPeaks(decoded, 280);
            finalPeaks = Array.from(peaks);
            setAudioPeaksByTrack((prev) => ({ ...prev, [recId]: peaks }));
          } catch {
            setAudioPeaksByTrack((prev) => ({ ...prev, [recId]: new Float32Array(finalPeaks) }));
          }
        }
        const finalBars = Math.max(1, Math.min(TOTAL_BARS - startBar, Math.ceil(tickCount * 0.08)));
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
                  clips: t.clips.map((c, idx) => (idx === 0 ? { ...c, lengthBars: finalBars } : c)),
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
        flashBanner("Mic take auto-saved & synced to collaborators!");
      };

      recorder.start(250);
      setIsRecording(true);
      setIsPlaying(true);
      flashBanner("Recording mic live — collaborators see your waveform in real time (silent to them)");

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
        const progBars = Math.min(TOTAL_BARS - startBar, Math.max(0.25, tickCount * 0.08));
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
      }, 85);
    } catch {
      startSimulatedPeakStream();
    }
  };

  const handleImportAudioFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const trackId = nextId("trk-imp");
    const ctx = yartAudio.ensureContext();
    if (ctx) {
      try {
        const arrBuf = await file.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrBuf);
        audioBuffersRef.current[trackId] = decoded;
        const peaks = extractAudioBufferPeaks(decoded, 320);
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
      clips: [{ id: nextId("clip-imp"), name: cleanName, startBar: 0, lengthBars: 4 }],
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

      const blob = await yartAudio.renderOfflineWav(bpm, bars, events);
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
      clips: [{ id: nextId("clip"), name: customName ?? "Region 1", startBar: 0, lengthBars: 4 }],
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

  const duplicateSelectedClip = () => {
    if (!selectedClipRef) return;
    const dupId = nextId("clip-dup");
    updateTrack(selectedClipRef.trackId, (t) => {
      const clip = t.clips.find((c) => c.id === selectedClipRef.clipId);
      if (!clip) return t;
      const nextStart = clip.startBar + clip.lengthBars;
      if (nextStart >= TOTAL_BARS) return t;
      return {
        ...t,
        clips: [
          ...t.clips,
          { ...clip, id: dupId, startBar: nextStart, lengthBars: Math.min(clip.lengthBars, TOTAL_BARS - nextStart) },
        ],
      };
    });
  };

  const splitSelectedClip = () => {
    if (!selectedClipRef) return;
    const splitId = nextId("clip-split");
    updateTrack(selectedClipRef.trackId, (t) => {
      const clip = t.clips.find((c) => c.id === selectedClipRef.clipId);
      if (!clip || clip.lengthBars < 2) return t;
      const leftLen = Math.floor(clip.lengthBars / 2);
      return {
        ...t,
        clips: t.clips.flatMap((c) =>
          c.id === clip.id
            ? [
                { ...c, lengthBars: leftLen },
                { ...c, id: splitId, startBar: c.startBar + leftLen, lengthBars: clip.lengthBars - leftLen },
              ]
            : [c],
        ),
      };
    });
  };

  const deleteSelectedClip = () => {
    if (!selectedClipRef) return;
    updateTrack(selectedClipRef.trackId, (t) => ({
      ...t,
      clips: t.clips.filter((c) => c.id !== selectedClipRef.clipId),
    }));
    setSelectedClipRef(null);
  };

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
        <div className="flex items-center gap-2.5">
          <Link
            href="/library"
            className="inline-flex h-7 w-7 items-center justify-center rounded text-[#b6a6d9] hover:bg-purple-500/15 hover:text-white"
            title="My Library"
            aria-label="My Library"
          >
            <Menu className="h-4 w-4" />
          </Link>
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
              onClick={() => setIsPlaying((p) => !p)}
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

        {/* Right: Master Volume + Plugins & VST + Sounds + Live Collab Invite */}
        <div className="flex items-center gap-2">
          <div className="hidden xl:flex items-center gap-2 text-[11px] text-[#a493c9]">
            <Volume2 className="h-3.5 w-3.5" />
            <input
              type="range"
              min={0}
              max={1}
              step={0.02}
              value={masterVol}
              onChange={(e) => setMasterVol(Number(e.target.value))}
              className="w-16 h-1 accent-[#a855f7]"
              aria-label="Master Volume"
            />
            <span className="font-mono w-12 text-right">{masterDb}</span>
          </div>

          <button
            type="button"
            onClick={() => setRightDrawer((d) => (d === "plugins" ? "none" : "plugins"))}
            className={`inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-medium cursor-pointer ${
              rightDrawer === "plugins"
                ? "bg-white text-[#110a1f]"
                : "border border-[#38255e] bg-[#170d2e] text-[#d9ccfa] hover:text-white"
            }`}
          >
            <Cpu className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Plugins &amp; VST</span>
          </button>

          <button
            type="button"
            onClick={() => setRightDrawer((d) => (d === "collab" ? "none" : "collab"))}
            className="inline-flex h-7 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] px-3.5 text-xs font-semibold text-white hover:brightness-110 shadow-[0_0_14px_rgba(147,51,234,0.35)] cursor-pointer"
          >
            <Users className="h-3.5 w-3.5" />
            Collab ({collaborators.length + activeRemotePeers.length})
            {liveRecordingTracksCount > 0 && (
              <span className="h-2 w-2 rounded-full bg-rose-400 animate-ping" />
            )}
          </button>
        </div>
      </div>

      {/* MAIN ARRANGEMENT WORKSPACE — PURPLE-BLACK OMBRE */}
      <div className="flex flex-1 min-h-0 overflow-hidden">
        <div
          className="flex-1 overflow-auto relative"
          style={{
            background: "linear-gradient(180deg, #08050e 0%, #120926 52%, #1a0d36 100%)",
          }}
        >
          <div style={{ minWidth: 248 + TOTAL_BARS * BAR_WIDTH }}>
            {/* RULER ROW */}
            <div className="sticky top-0 z-20 flex h-8 border-b border-[#2e1f4d] bg-[#110923]/95 backdrop-blur-sm">
              <div className="sticky left-0 z-30 flex w-[248px] shrink-0 items-center justify-between border-r border-[#2e1f4d] bg-[#110923] px-2.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAddTrackOpen(true)}
                    className="inline-flex h-6 items-center gap-1 rounded bg-[#241645] px-2 text-[11px] font-medium text-white hover:bg-[#321e60] cursor-pointer"
                  >
                    <Plus className="h-3 w-3 text-[#c084fc]" /> Add
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAutomation((prev) => !prev)}
                    title="Toggle Automation (A)"
                    className={`inline-flex h-6 items-center rounded px-2 text-[10px] font-semibold uppercase tracking-wide transition cursor-pointer ${
                      showAutomation
                        ? "bg-gradient-to-r from-[#7c3aed] to-[#a855f7] text-white shadow-[0_0_10px_rgba(168,85,247,0.4)]"
                        : "bg-[#1a1033] text-[#9b89c4] hover:text-white"
                    }`}
                  >
                    Auto
                  </button>
                </div>
                <div className="flex items-center gap-1 font-mono text-[10px] text-[#9b89c4]">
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

              <div className="relative flex" style={{ width: TOTAL_BARS * BAR_WIDTH }}>
                {loopEnabled && (
                  <div
                    className="pointer-events-none absolute top-0 left-0 h-[3px] bg-gradient-to-r from-[#a855f7] via-[#ec4899] to-[#7c3aed]"
                    style={{ width: loopBars * BAR_WIDTH }}
                  />
                )}
                {Array.from({ length: TOTAL_BARS }, (_, bar) => {
                  const hasComment = comments.some((c) => c.bar === bar + 1);
                  return (
                    <button
                      key={bar}
                      type="button"
                      onClick={() => handleJumpToBar(bar)}
                      style={{ width: BAR_WIDTH }}
                      className="relative flex items-end justify-between border-r border-[#2c1e4a] px-1.5 pb-1 text-left font-mono text-[10px] text-[#a493c9] hover:bg-purple-500/10 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1 font-semibold text-[#efe8ff]">
                        {bar + 1}
                        {hasComment && <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
                      </span>
                      <span className="text-[9px] text-[#5e4b85]">.2 &nbsp; .3 &nbsp; .4</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* TRACK ROWS + SMOOTH 60FPS PLAYHEAD */}
            <div className="relative">
              <div
                className="pointer-events-none absolute top-0 bottom-0 z-10 w-[1.5px] bg-[#e9d5ff] shadow-[0_0_8px_rgba(192,132,252,0.85)]"
                style={{ left: 248 + (smoothStep / 16) * BAR_WIDTH }}
              />

              {showAutomation && selectedTrack && (() => {
                const laneKey = `${selectedTrack.id}:${automationParam}`;
                const pts = (automationPoints[laneKey] ?? [
                  { bar: 0, value: 0.72 },
                  { bar: 4, value: 0.85 },
                  { bar: 8, value: 0.6 },
                ]).sort((a, b) => a.bar - b.bar);
                const laneW = TOTAL_BARS * BAR_WIDTH;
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

              {tracks.map((track) => {
                const isSelected = track.id === selectedTrack?.id;
                const drumPeaksCache =
                  track.kind === "drums" && track.drumPattern ? track.drumPattern : null;
                const peerOnTrack = activeRemotePeers.find((p) => p.editingTrackId === track.id);

                return (
                  <div
                    key={track.id}
                    className={`flex h-[80px] border-b border-[#23173d] ${
                      track.isLiveRecording
                        ? "bg-rose-950/25"
                        : isSelected
                          ? "bg-[#1c1038]/85"
                          : "bg-transparent hover:bg-purple-950/20"
                    }`}
                  >
                    {/* BANDLAB-STYLE COMPACT TRACK HEADER — PURPLE-BLACK OMBRE */}
                    <div
                      onClick={() => setSelectedTrackId(track.id)}
                      className={`sticky left-0 z-20 flex w-[248px] shrink-0 items-center gap-2 border-r border-[#2e1f4d] px-2 cursor-pointer ${
                        isSelected
                          ? "bg-[linear-gradient(90deg,#25144a_0%,#180d31_100%)]"
                          : "bg-[#100820]/95 hover:bg-[#170c2e]"
                      }`}
                    >
                      {/* Far-left stacked M / S buttons */}
                      <div className="flex flex-col gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateTrack(track.id, (t) => ({ ...t, muted: !t.muted }));
                          }}
                          className={`h-5 w-5 rounded-[3px] text-[10px] font-semibold cursor-pointer ${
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
                          className={`h-5 w-5 rounded-[3px] text-[10px] font-semibold cursor-pointer ${
                            track.solo ? "bg-amber-400 text-black" : "bg-[#231542] text-[#a493c9] hover:text-white"
                          }`}
                        >
                          S
                        </button>
                      </div>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={`h-2.5 w-2.5 rounded-[2px] shrink-0 ${track.isLiveRecording ? "animate-ping" : ""}`}
                              style={{ backgroundColor: track.isLiveRecording ? "#f43f5e" : track.color }}
                            />
                            <span className="truncate text-xs font-medium text-white">{track.name}</span>
                          </div>
                          {tracks.length > 1 && !track.isLiveRecording && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setTracks((prev) => prev.filter((t) => t.id !== track.id));
                                broadcastTrackDelete(track.id);
                              }}
                              className="text-[#7865a3] hover:text-rose-400 cursor-pointer"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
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
                            className="flex-1 h-1 accent-[#c084fc]"
                            aria-label={`${track.name} volume`}
                          />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedTrackId(track.id);
                              setEditorOpen(true);
                              setEditorTab("fx");
                            }}
                            className="rounded-[3px] bg-[#251647] px-1.5 py-0.5 text-[10px] font-medium text-[#d8c7ff] hover:bg-[#7c3aed] hover:text-white cursor-pointer"
                          >
                            FX
                          </button>
                        </div>

                        <div className="flex items-center justify-between text-[10px] text-[#9480bf]">
                          {track.isLiveRecording ? (
                            <span className="inline-flex items-center gap-1 text-rose-400 font-semibold truncate">
                              ● REC LIVE · {track.recordingBy ?? "collab"}
                            </span>
                          ) : peerOnTrack ? (
                            <span className="truncate text-[#c084fc] font-medium">
                              {peerOnTrack.handle} editing
                            </span>
                          ) : (
                            <span className="truncate">{track.addedBy ?? "@you"}</span>
                          )}
                          <span className="font-mono">{Math.round(track.volume * 100)}%</span>
                        </div>
                      </div>
                    </div>

                    {/* TIMELINE LANE WITH SUB-BEAT GRIDLINES & LIVE VOCAL / WAVEFORM / MIDI CLIPS */}
                    <div className="relative flex" style={{ width: TOTAL_BARS * BAR_WIDTH }}>
                      {Array.from({ length: TOTAL_BARS }, (_, bar) => (
                        <div
                          key={bar}
                          onClick={() => addClipAtBar(track.id, bar)}
                          style={{ width: BAR_WIDTH }}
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
                              left: clip.startBar * BAR_WIDTH + 1,
                              width: Math.max(44, clip.lengthBars * BAR_WIDTH - 2),
                              backgroundColor: track.isLiveRecording ? "rgba(244,63,94,0.22)" : `${track.color}26`,
                              borderColor: track.isLiveRecording
                                ? "#f43f5e"
                                : isClipSelected
                                  ? "#ffffff"
                                  : `${track.color}cc`,
                            }}
                            className={`absolute top-[3px] bottom-[3px] rounded-[4px] border overflow-hidden flex flex-col cursor-pointer transition-[width] duration-75 ${
                              track.isLiveRecording
                                ? "ring-2 ring-rose-500/60 shadow-[0_0_16px_rgba(244,63,94,0.35)]"
                                : isClipSelected
                                  ? "ring-1 ring-white/80"
                                  : ""
                            }`}
                          >
                            <div
                              style={{ backgroundColor: track.isLiveRecording ? "#e11d48" : `${track.color}cc` }}
                              className="flex items-center justify-between gap-1 px-1.5 py-[2px] text-[10px] font-medium text-white truncate leading-tight"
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

                            <div className="flex-1 flex items-center px-0.5 overflow-hidden">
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
                                style={{ width: BAR_WIDTH }}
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

        {/* RIGHT COLLAB & REVISIONS DRAWER — PURPLE-BLACK OMBRE */}
        {rightDrawer === "collab" && (
          <aside
            className="w-[320px] shrink-0 border-l border-[#2e1f4d] flex flex-col"
            style={{ background: "linear-gradient(180deg, #130a29 0%, #090612 100%)" }}
          >
            <div className="flex items-center justify-between border-b border-[#2e1f4d] px-3 py-2">
              <div className="flex items-center gap-1 text-xs">
                <button
                  type="button"
                  onClick={() => setCollabSubTab("room")}
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium cursor-pointer ${
                    collabSubTab === "room" ? "bg-[#28184d] text-white" : "text-[#a493c9] hover:text-white"
                  }`}
                >
                  <Users className="h-3.5 w-3.5" /> Live Collab
                </button>
                <button
                  type="button"
                  onClick={() => setCollabSubTab("revisions")}
                  className={`inline-flex items-center gap-1 rounded px-2.5 py-1 font-medium cursor-pointer ${
                    collabSubTab === "revisions" ? "bg-[#28184d] text-white" : "text-[#a493c9] hover:text-white"
                  }`}
                >
                  <History className="h-3.5 w-3.5" /> Revisions ({revisions.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setRightDrawer("none")}
                className="text-[#a493c9] hover:text-white cursor-pointer"
                aria-label="Close Collab"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {collabSubTab === "room" ? (
              <div className="flex-1 overflow-y-auto p-3 space-y-4">
                <div className="rounded-xl border border-[#35235c] bg-[#0e071e] p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#b6a6d9]">Live Room Code</span>
                    <span className="font-mono font-semibold text-emerald-400">{collabCode}</span>
                  </div>
                  <div className="rounded-lg bg-purple-500/10 border border-purple-500/25 px-2.5 py-1.5 text-[10px] leading-snug text-[#d9ccfa]">
                    <span className="font-semibold text-white">Non-Disruptive Sync ON:</span> Auto-saves every edit per track. When a collaborator lays vocals, you watch their waveform draw live silently — edit or record your own track freely, then press Play whenever you want to hear theirs.
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={handleCopyInviteLink}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-white py-1.5 text-xs font-semibold text-[#110a1f] hover:bg-[#efe6ff] cursor-pointer"
                    >
                      {copiedInvite ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedInvite ? "Copied" : "Copy Link"}
                    </button>
                    <button
                      type="button"
                      onClick={handleSimulateCollabTake}
                      className="rounded-lg border border-purple-500/50 bg-purple-500/15 px-2.5 py-1.5 text-[11px] font-semibold text-[#d8b4fe] hover:bg-purple-500/25 cursor-pointer"
                    >
                      + Synth Take
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleSimulateRemoteVocalistLive}
                    disabled={simulatingRemoteRec}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#e11d48] to-[#9333ea] py-2 text-[11px] font-semibold text-white hover:brightness-110 disabled:opacity-60 cursor-pointer"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    {simulatingRemoteRec
                      ? "Watching @soralind Record Live (Silent)..."
                      : "Watch Collab Lay Vocals Live (Silent Demo)"}
                  </button>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7c828f]">
                    Collaborators ({collaborators.length})
                  </div>
                  {collaborators.map((c) => (
                    <div key={c.id} className="flex items-center justify-between rounded bg-[#1a1c22] px-2.5 py-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          style={{ backgroundColor: c.color }}
                          className="relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white uppercase"
                        >
                          {c.name.slice(0, 1)}
                          {c.online && <span className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-[#1a1c22]" />}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate font-medium text-white">{c.name}</div>
                          <div className="truncate text-[10px] text-[#7c828f]">{c.handle}</div>
                        </div>
                      </div>
                      <span className="rounded bg-white/8 px-1.5 py-0.5 text-[10px] text-[#c7cdd8]">{c.role}</span>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleInviteCollaborator} className="space-y-2 border-t border-[#22252b] pt-3">
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={inviteHandle}
                      onChange={(e) => setInviteHandle(e.target.value)}
                      placeholder="Invite @handle"
                      className="flex-1 min-w-0 rounded border border-[#2a2d36] bg-[#0e0f12] px-2.5 py-1.5 text-xs text-white focus:border-[#a855f7] focus:outline-none"
                    />
                    <select
                      value={inviteRole}
                      onChange={(e) => setInviteRole(e.target.value as Collaborator["role"])}
                      className="rounded border border-[#2a2d36] bg-[#0e0f12] px-2 py-1.5 text-[11px] text-white"
                    >
                      <option value="Vocalist">Vocalist</option>
                      <option value="Producer">Producer</option>
                      <option value="Bassist">Bassist</option>
                      <option value="Mix Engineer">Mix</option>
                    </select>
                  </div>
                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded bg-[#a855f7] py-1.5 text-xs font-semibold text-white hover:bg-[#7c3aed] cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5" /> Add Collaborator
                  </button>
                </form>

                <div className="space-y-2 border-t border-[#22252b] pt-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#7c828f]">
                    Bar-Pinned Notes
                  </div>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {comments.map((cm) => (
                      <div key={cm.id} className="rounded bg-[#1a1c22] p-2 text-xs space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-medium text-white">{cm.author}</span>
                          <button
                            type="button"
                            onClick={() => handleJumpToBar(Math.max(0, cm.bar - 1))}
                            className="rounded bg-amber-400/20 px-1.5 py-0.5 font-mono text-[10px] text-amber-300 cursor-pointer"
                          >
                            Bar {cm.bar}
                          </button>
                        </div>
                        <p className="text-[#b4bac4]">{cm.text}</p>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleAddBarComment} className="flex gap-1.5">
                    <input
                      type="text"
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder={`Note at Bar ${Math.floor(playheadStep / 16) + 1}...`}
                      className="flex-1 min-w-0 rounded border border-[#2a2d36] bg-[#0e0f12] px-2.5 py-1.5 text-xs text-white focus:border-[#a855f7] focus:outline-none"
                    />
                    <button type="submit" className="rounded bg-[#242730] px-2.5 text-white hover:bg-[#a855f7] cursor-pointer">
                      <Send className="h-3.5 w-3.5" />
                    </button>
                  </form>
                </div>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-3 space-y-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSaveRevision();
                  }}
                  className="rounded-lg border border-[#262932] bg-[#101115] p-3 space-y-2"
                >
                  <input
                    type="text"
                    value={revisionNote}
                    onChange={(e) => setRevisionNote(e.target.value)}
                    placeholder="Revision note..."
                    className="w-full rounded border border-[#2a2d36] bg-[#16181e] px-2.5 py-1.5 text-xs text-white focus:border-[#a855f7] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="w-full rounded bg-white py-1.5 text-xs font-semibold text-[#111214] hover:bg-[#e5e9ee] cursor-pointer"
                  >
                    Save Revision v{(revisions[0]?.version ?? 0) + 1}
                  </button>
                </form>

                <div className="space-y-2">
                  {revisions.map((rev) => (
                    <div key={rev.id} className="rounded border border-[#242730] bg-[#1a1c22] p-2.5 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-mono font-semibold text-[#7c94ff]">v{rev.version}</span>
                        <span className="text-[#7c828f]">{rev.createdAt}</span>
                      </div>
                      <div className="text-xs text-white">{rev.note}</div>
                      <div className="flex items-center justify-between text-[10px] text-[#7c828f]">
                        <span>
                          {rev.author} · {rev.tracks.length} tracks
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRestoreRevision(rev)}
                          className="inline-flex items-center gap-1 text-white hover:text-[#7c94ff] font-medium cursor-pointer"
                        >
                          <RotateCcw className="h-3 w-3" /> Restore
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </aside>
        )}


        {/* RIGHT PLUGINS, VSTS & BANDLAB PRESETS DRAWER — PURPLE-BLACK OMBRE */}
        {rightDrawer === "plugins" && (
          <aside
            className="w-[300px] shrink-0 border-l border-[#2e1f4d] flex flex-col"
            style={{ background: "linear-gradient(180deg, #130a29 0%, #090612 100%)" }}
          >
            <div className="flex items-center justify-between border-b border-[#2e1f4d] px-3 py-2.5">
              <span className="text-xs font-semibold text-white">Plugins, VSTs &amp; Presets</span>
              <button
                type="button"
                onClick={() => setRightDrawer("none")}
                className="text-[#a493c9] hover:text-white cursor-pointer"
                aria-label="Close Plugins"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setImporterTab("bandlab");
                    setImporterOpen(true);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#7c3aed] to-[#a855f7] py-2 text-xs font-semibold text-white hover:brightness-110 cursor-pointer"
                >
                  <Sparkles className="h-3.5 w-3.5" /> Transfer BandLab Preset
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setImporterTab("vst");
                    setImporterOpen(true);
                  }}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#38255e] bg-[#170d2e] py-2 text-xs font-semibold text-white hover:border-[#a855f7] cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5 text-[#c084fc]" /> Upload VST / Custom Plugin
                </button>
              </div>

              <div className="space-y-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9b89c4]">
                  Uploaded VSTs &amp; Custom Plugins ({userPlugins.length})
                </div>
                {userPlugins.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#342259] p-3 text-[11px] text-[#9b89c4]">
                    No custom VSTs uploaded yet. Click above to drop a .vst3, .dll, .component, .fxp, or .js plugin.
                  </div>
                ) : (
                  userPlugins.map((pl) => (
                    <div
                      key={pl.id}
                      className="flex items-center justify-between rounded-lg border border-[#322154] bg-[#0e071f] px-2.5 py-2"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="truncate text-xs font-semibold text-white">{pl.name}</div>
                        <div className="text-[10px] text-[#9b89c4]">{pl.sourceFormat ?? "VST"}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (!selectedTrack) return;
                          const mod = createModuleInstance(pl, nextId("fxu"));
                          updateTrack(selectedTrack.id, (t) => ({
                            ...t,
                            fxChain: [...(t.fxChain ?? []), mod],
                            activePresetName: "Custom Chain",
                          }));
                          setEditorOpen(true);
                          setEditorTab("fx");
                          flashBanner(`Inserted ${pl.name} on ${selectedTrack.name}`);
                        }}
                        className="rounded bg-[#7c3aed] px-2 py-1 text-[10px] font-semibold text-white hover:bg-[#9333ea] cursor-pointer shrink-0"
                      >
                        + Insert
                      </button>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#9b89c4]">
                  Quick FX Presets ({userPresets.length + BUILTIN_FX_PRESETS.length})
                </div>
                {[...userPresets, ...BUILTIN_FX_PRESETS.slice(0, 6)].map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      if (!selectedTrack) return;
                      const allPl = getAllFxPlugins();
                      const instances = preset.modules
                        .map((m) => {
                          const def = allPl.find((p) => p.id === m.pluginId);
                          return def ? { ...createModuleInstance(def, nextId("fxp"), m.params), enabled: m.enabled } : null;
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
                    }}
                    className="w-full rounded-lg border border-[#322154] bg-[#160c2e] p-2.5 text-left hover:border-[#a855f7] cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-white">{preset.name}</span>
                      <span className="text-[10px] text-[#c084fc] shrink-0">Apply</span>
                    </div>
                    <div className="text-[10px] text-[#9b89c4] mt-0.5">
                      {preset.category} · {preset.modules.length} pedals
                    </div>
                  </button>
                ))}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* BANDLAB FULL STUDIO BOTTOM DOCK — PURPLE-BLACK OMBRE */}
      <section
        className="shrink-0 border-t border-[#2e1f4d]"
        style={{ background: "linear-gradient(180deg, #140b2c 0%, #090512 100%)" }}
      >
        <div className="flex h-9 items-center justify-between border-b border-[#2e1f4d] px-3 overflow-x-auto">
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditorOpen(true);
                setEditorTab("editor");
              }}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                editorOpen && editorTab === "editor" ? "bg-[#2a1852] text-white" : "text-[#a493c9] hover:text-white"
              }`}
            >
              {selectedTrack?.kind === "drums" ? <Drum className="h-3.5 w-3.5" /> : <Piano className="h-3.5 w-3.5" />}
              {selectedTrack?.kind === "drums" ? "Drum Machine" : "Instrument / MIDI"}
              <span className="text-[#c084fc] hidden sm:inline">· {selectedTrack?.name}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditorOpen(true);
                setEditorTab("fx");
              }}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                editorOpen && editorTab === "fx" ? "bg-[#2a1852] text-white" : "text-[#a493c9] hover:text-white"
              }`}
            >
              <Wand2 className="h-3.5 w-3.5" /> FX ({selectedTrack?.fxChain?.length ?? 0})
            </button>

            <button
              type="button"
              onClick={() => {
                setEditorOpen(true);
                setEditorTab("autopitch");
              }}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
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
                setEditorTab("sampler");
              }}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                editorOpen && editorTab === "sampler" ? "bg-[#2a1852] text-white" : "text-[#a493c9] hover:text-white"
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
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                editorOpen && editorTab === "tuner" ? "bg-[#2a1852] text-white" : "text-[#a493c9] hover:text-white"
              }`}
            >
              <Radio className="h-3.5 w-3.5" /> Tuner
            </button>

            <button
              type="button"
              onClick={() => {
                setEditorOpen(true);
                setEditorTab("lyrics");
              }}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                editorOpen && editorTab === "lyrics" ? "bg-[#2a1852] text-white" : "text-[#a493c9] hover:text-white"
              }`}
            >
              <FileText className="h-3.5 w-3.5" /> Lyrics
            </button>
          </div>

          <button
            type="button"
            onClick={() => setEditorOpen((o) => !o)}
            className="inline-flex items-center gap-1 text-xs text-[#a493c9] hover:text-white cursor-pointer shrink-0 ml-2"
          >
            {editorOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronUp className="h-4 w-4" />}
          </button>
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
              <div className="flex h-full flex-col items-center justify-center text-center space-y-3">
                <Mic className="h-6 w-6 text-[#a855f7]" />
                <div className="text-sm font-medium text-white">{selectedTrack.name} · Vocal / Audio Source</div>
                <p className="max-w-lg text-xs text-[#8e95a3]">
                  Decoded PCM audio waveform renders directly on the timeline. Open FX for 42+ stompbox plugins &amp; BandLab Preset Transfer, or AutoPitch for real-time vocal tuning.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditorTab("fx")}
                    className="rounded-full bg-[#a855f7] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#7c3aed] cursor-pointer"
                  >
                    Open FX Pedalboard ({selectedTrack.fxChain?.length ?? 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorTab("autopitch")}
                    className="rounded-full border border-[#2f3442] bg-[#1a1c24] px-4 py-1.5 text-xs font-semibold text-white hover:border-[#a855f7] cursor-pointer"
                  >
                    Open AutoPitch
                  </button>
                </div>
              </div>
            )}

            {editorTab === "fx" && (
              <FxPedalboard
                trackName={selectedTrack.name}
                fxChain={selectedTrack.fxChain ?? []}
                activePresetName={selectedTrack.activePresetName}
                userPlugins={userPlugins}
                userPresets={userPresets}
                onChangeChain={(nextChain, presetName) =>
                  updateTrack(selectedTrack.id, (t) => ({
                    ...t,
                    fxChain: nextChain,
                    activePresetName: presetName ?? t.activePresetName,
                  }))
                }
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
                onChange={(nextAp) => updateTrack(selectedTrack.id, (t) => ({ ...t, autoPitch: nextAp }))}
                onToggleVoiceCleaner={(val) => updateTrack(selectedTrack.id, (t) => ({ ...t, voiceCleaner: val }))}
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
                  setRightDrawer("sounds");
                }}
                className="flex items-center justify-center gap-2 rounded-xl border border-[#2d323e] bg-[#101115] py-3 text-xs font-medium text-[#c7cdd8] hover:border-[#a855f7] hover:text-white cursor-pointer"
              >
                <Disc3 className="h-4 w-4 text-[#a855f7]" />
                Browse YartLab Loops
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
    </div>
  );
}

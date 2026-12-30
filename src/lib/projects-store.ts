import type { TrackFxSettings } from "@/lib/audio-engine";
import {
  DEFAULT_AUTOPITCH,
  type AutoPitchSettings,
  type FxModuleInstance,
} from "@/lib/plugins-and-presets";

export type TrackKind = "drums" | "synth" | "bass" | "audio" | "sampler" | "guitar";

export interface TimelineClip {
  id: string;
  name: string;
  startBar: number;
  lengthBars: number;
  audioUrl?: string;
  sampleOffsetSec?: number;
  loopLengthSec?: number;
  gainDb?: number;
  pitchShift?: number;
  playbackRate?: number;
  reversed?: boolean;
  fadeInSec?: number;
  fadeOutSec?: number;
}

export interface DrumRows {
  kick: boolean[];
  snare: boolean[];
  hihat: boolean[];
  openhat: boolean[];
  clap: boolean[];
  perc: boolean[];
}

export interface MidiNote {
  step: number;
  midi: number;
}

export interface DawTrack {
  id: string;
  name: string;
  kind: TrackKind;
  color: string;
  volume: number;
  pan: number;
  muted: boolean;
  solo: boolean;
  fx: TrackFxSettings;
  fxChain?: FxModuleInstance[];
  activePresetName?: string;
  autoPitch?: AutoPitchSettings;
  instrumentPatchId?: string;
  voiceCleaner?: boolean;
  automationVolume?: number[];
  clips: TimelineClip[];
  drumPattern?: DrumRows;
  midiNotes?: MidiNote[];
  audioUrl?: string;
  audioDataUrl?: string;
  addedBy?: string;
  updatedAtMs?: number;
  lastEditedBy?: string;
  isLiveRecording?: boolean;
  recordingBy?: string;
  livePeaks?: number[];
  liveProgressBars?: number;
}

export interface Collaborator {
  id: string;
  name: string;
  handle: string;
  role: "Owner" | "Producer" | "Vocalist" | "Bassist" | "Mix Engineer";
  color: string;
  online: boolean;
}

export interface CollabComment {
  id: string;
  author: string;
  bar: number;
  text: string;
  time: string;
}

export interface ProjectRevision {
  id: string;
  version: number;
  note: string;
  author: string;
  createdAt: string;
  bpm: number;
  musicalKey: string;
  tracks: DawTrack[];
}

export interface SavedProject {
  id: string;
  name: string;
  collabCode: string;
  bpm: number;
  musicalKey: string;
  genre: string;
  updatedAt: string;
  isFork?: boolean;
  collaborators: Collaborator[];
  comments: CollabComment[];
  revisions: ProjectRevision[];
  tracks: DawTrack[];
}

export interface BandRoom {
  id: string;
  name: string;
  collabCode: string;
  genre: string;
  bpm: number;
  description: string;
  members: Collaborator[];
  revisionCount: number;
  lastActive: string;
  openToJoin: boolean;
}

export const DEFAULT_FX: TrackFxSettings = {
  lowDb: 0,
  midDb: 0,
  highDb: 0,
  drive: 0.1,
  delayMix: 0,
};

export function createStarterTracks(): DawTrack[] {
  return [
    {
      id: "trk-drums",
      name: "Drum Machine 808",
      kind: "drums",
      color: "#3b5bff",
      volume: 0.88,
      pan: 0,
      muted: false,
      solo: false,
      fx: { ...DEFAULT_FX, lowDb: 1.5 },
      activePresetName: "Analog Drum Bus Glue",
      fxChain: [
        { instanceId: "fx-d1", pluginId: "yart-1176", enabled: true, params: { threshold: -16, ratio: 4, attack: 14, makeup: 2.5 } },
        { instanceId: "fx-d2", pluginId: "tape-saturator", enabled: true, params: { drive: 26, tone: 9000, mix: 45 } },
        { instanceId: "fx-d3", pluginId: "eq3-m", enabled: true, params: { low: 2.5, mid: -0.5, high: 2.5 } },
      ],
      addedBy: "@you",
      clips: [
        { id: "c-d1", name: "Pattern A — Main Beat", startBar: 0, lengthBars: 4 },
        { id: "c-d2", name: "Pattern A — Verse", startBar: 4, lengthBars: 4 },
      ],
      drumPattern: {
        kick: [true, false, false, false, false, false, true, false, true, false, false, false, false, false, true, false],
        snare: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
        hihat: [true, false, true, true, true, false, true, false, true, false, true, true, true, false, true, false],
        openhat: [false, false, false, false, false, false, false, true, false, false, false, false, false, false, false, true],
        clap: [false, false, false, false, true, false, false, false, false, false, false, false, true, false, false, false],
        perc: [false, false, true, false, false, false, false, false, false, false, true, false, false, true, false, false],
      },
    },
    {
      id: "trk-bass",
      name: "Analog Sub Bass",
      kind: "bass",
      color: "#10b981",
      volume: 0.82,
      pan: 0,
      muted: false,
      solo: false,
      fx: { ...DEFAULT_FX, lowDb: 2.5, drive: 0.25 },
      instrumentPatchId: "spinz-808",
      activePresetName: "Knock 808 & Sub Bus",
      fxChain: [
        { instanceId: "fx-b1", pluginId: "ys-driver", enabled: true, params: { drive: 38, tone: 2200, mix: 42 } },
        { instanceId: "fx-b2", pluginId: "eq3-m", enabled: true, params: { low: 4.0, mid: -1.5, high: 1.0 } },
      ],
      addedBy: "@koraanalog",
      clips: [
        { id: "c-b1", name: "Sub Groove C-Min", startBar: 0, lengthBars: 4 },
        { id: "c-b2", name: "Sub Drop", startBar: 4, lengthBars: 4 },
      ],
      midiNotes: [
        { step: 0, midi: 48 },
        { step: 6, midi: 51 },
        { step: 8, midi: 53 },
        { step: 14, midi: 55 },
      ],
    },
    {
      id: "trk-synth",
      name: "Cobalt Keys & Arp",
      kind: "synth",
      color: "#a855f7",
      volume: 0.72,
      pan: 0.15,
      muted: false,
      solo: false,
      fx: { ...DEFAULT_FX, highDb: 2.0, delayMix: 0.35 },
      instrumentPatchId: "rhodes-ep",
      activePresetName: "Lo-Fi Vinyl Tape",
      fxChain: [
        { instanceId: "fx-s1", pluginId: "chorus-ensemble", enabled: true, params: { rate: 1.2, depth: 42, mix: 34 } },
        { instanceId: "fx-s2", pluginId: "tape-delay", enabled: true, params: { time: 260, feedback: 34, mix: 22, tone: 2800 } },
        { instanceId: "fx-s3", pluginId: "studio-reverb", enabled: true, params: { mix: 24, size: 1.8, tone: 6000 } },
      ],
      addedBy: "@milavance",
      clips: [
        { id: "c-s1", name: "Chord Arp Hook", startBar: 0, lengthBars: 2 },
        { id: "c-s2", name: "Chord Arp Hook", startBar: 2, lengthBars: 2 },
        { id: "c-s3", name: "Chorus Lead", startBar: 4, lengthBars: 4 },
      ],
      midiNotes: [
        { step: 0, midi: 60 },
        { step: 3, midi: 64 },
        { step: 6, midi: 67 },
        { step: 10, midi: 64 },
        { step: 12, midi: 62 },
        { step: 14, midi: 60 },
      ],
    },
    {
      id: "trk-vox",
      name: "Lead Vocal / AutoPitch",
      kind: "audio",
      color: "#f59e0b",
      volume: 0.78,
      pan: 0,
      muted: false,
      solo: false,
      fx: { ...DEFAULT_FX, delayMix: 0.25 },
      voiceCleaner: true,
      autoPitch: { ...DEFAULT_AUTOPITCH, enabled: true, strength: 74, mode: "Modern Rap", key: "C", scale: "Minor" },
      activePresetName: "Clean Pop Lead",
      fxChain: [
        { instanceId: "fx-v1", pluginId: "noise-gate", enabled: true, params: { threshold: -46, release: 70 } },
        { instanceId: "fx-v2", pluginId: "yart-1176", enabled: true, params: { threshold: -20, ratio: 5, attack: 8, makeup: 3.5 } },
        { instanceId: "fx-v3", pluginId: "eq3-m", enabled: true, params: { low: -2, mid: 1, high: 3.5 } },
        { instanceId: "fx-v4", pluginId: "de-esser", enabled: true, params: { freq: 6800, reduction: 4.5 } },
        { instanceId: "fx-v5", pluginId: "studio-reverb", enabled: true, params: { mix: 22, size: 1.5, tone: 6500 } },
      ],
      addedBy: "@you",
      clips: [{ id: "c-v1", name: "Vocal Hook Take 01", startBar: 2, lengthBars: 6 }],
    },
  ];
}

export const DEFAULT_COLLABORATORS: Collaborator[] = [
  { id: "col-1", name: "You", handle: "@yart_creator", role: "Owner", color: "#3b5bff", online: true },
  { id: "col-2", name: "Mila Vance", handle: "@milavance", role: "Producer", color: "#a855f7", online: true },
  { id: "col-3", name: "Kora Analog", handle: "@koraanalog", role: "Bassist", color: "#10b981", online: true },
];

export const DEFAULT_COMMENTS: CollabComment[] = [
  {
    id: "cm-1",
    author: "@milavance",
    bar: 1,
    text: "Tightened the 808 kick swing on Bar 1 — ready for a vocal hook.",
    time: "12m ago",
  },
  {
    id: "cm-2",
    author: "@koraanalog",
    bar: 5,
    text: "Dropped the sub bass octave at Bar 5 for the chorus lift.",
    time: "4m ago",
  },
];

export const INITIAL_BAND_ROOMS: BandRoom[] = [
  {
    id: "band-1",
    name: "Midnight Cobalt Collective",
    collabCode: "YART-4920",
    genre: "Hip-Hop / Electronic",
    bpm: 120,
    description: "Open beatmaking & vocal toplining room. Drop stems, fork revisions, and bounce clean WAVs together.",
    members: DEFAULT_COLLABORATORS,
    revisionCount: 14,
    lastActive: "Active now",
    openToJoin: true,
  },
  {
    id: "band-2",
    name: "Lo-Fi Tape Sessions",
    collabCode: "YART-8831",
    genre: "Lo-Fi / Neo-Soul",
    bpm: 86,
    description: "Late-night Rhodes chords, vinyl drums, and live guitar takes.",
    members: [
      { id: "b2-1", name: "Kora Analog", handle: "@koraanalog", role: "Owner", color: "#10b981", online: true },
      { id: "b2-2", name: "Dario K", handle: "@dariok_beats", role: "Producer", color: "#f59e0b", online: false },
    ],
    revisionCount: 9,
    lastActive: "18m ago",
    openToJoin: true,
  },
  {
    id: "band-3",
    name: "Hardware House Lab",
    collabCode: "YART-3104",
    genre: "House / Club",
    bpm: 126,
    description: "909 drums, rolling basslines, and live synth jam revisions.",
    members: [
      { id: "b3-1", name: "Nox Collective", handle: "@noxcollective", role: "Owner", color: "#3b5bff", online: true },
      { id: "b3-2", name: "Sora Lind", handle: "@soralind", role: "Mix Engineer", color: "#ec4899", online: true },
    ],
    revisionCount: 22,
    lastActive: "3m ago",
    openToJoin: true,
  },
];

const PROJECTS_KEY = "yartstudio_projects_v1";
const BANDS_KEY = "yartstudio_bands_v1";

export function createDefaultProjects(): SavedProject[] {
  const starterTracks = createStarterTracks();
  return [
    {
      id: "proj-cobalt",
      name: "Cobalt Session",
      collabCode: "YART-4920",
      bpm: 120,
      musicalKey: "C Minor",
      genre: "Hip-Hop",
      updatedAt: "Just now",
      collaborators: DEFAULT_COLLABORATORS,
      comments: DEFAULT_COMMENTS,
      tracks: starterTracks,
      revisions: [
        {
          id: "rev-2",
          version: 2,
          note: "Added Cobalt Keys arp + sub bass drop on Bar 5",
          author: "@milavance",
          createdAt: "10m ago",
          bpm: 120,
          musicalKey: "C Minor",
          tracks: starterTracks,
        },
        {
          id: "rev-1",
          version: 1,
          note: "Initial 808 drum skeleton",
          author: "@yart_creator",
          createdAt: "42m ago",
          bpm: 120,
          musicalKey: "C Minor",
          tracks: starterTracks.slice(0, 2),
        },
      ],
    },
    {
      id: "proj-lofi",
      name: "Warm Tape Sketch",
      collabCode: "YART-8831",
      bpm: 86,
      musicalKey: "A Minor",
      genre: "Lo-Fi",
      updatedAt: "2h ago",
      isFork: true,
      collaborators: DEFAULT_COLLABORATORS.slice(0, 2),
      comments: [],
      tracks: starterTracks.slice(0, 3),
      revisions: [
        {
          id: "rev-lofi-1",
          version: 1,
          note: "Forked from @koraanalog & slowed to 86 BPM",
          author: "@yart_creator",
          createdAt: "2h ago",
          bpm: 86,
          musicalKey: "A Minor",
          tracks: starterTracks.slice(0, 3),
        },
      ],
    },
  ];
}

export function loadSavedProjects(): SavedProject[] {
  if (typeof window === "undefined") return createDefaultProjects();
  try {
    const raw = window.localStorage.getItem(PROJECTS_KEY);
    if (!raw) return createDefaultProjects();
    const parsed = JSON.parse(raw) as SavedProject[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : createDefaultProjects();
  } catch {
    return createDefaultProjects();
  }
}

export function saveProjectToStore(project: SavedProject): SavedProject[] {
  const existing = loadSavedProjects();
  const next = [project, ...existing.filter((p) => p.id !== project.id && p.collabCode !== project.collabCode)];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(PROJECTS_KEY, JSON.stringify(next));
    } catch {
      // ignore quota error
    }
  }
  return next;
}

export function deleteProjectFromStore(projectId: string): SavedProject[] {
  const existing = loadSavedProjects();
  const next = existing.filter((p) => p.id !== projectId);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(PROJECTS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

export function loadBandRooms(): BandRoom[] {
  if (typeof window === "undefined") return INITIAL_BAND_ROOMS;
  try {
    const raw = window.localStorage.getItem(BANDS_KEY);
    if (!raw) return INITIAL_BAND_ROOMS;
    const parsed = JSON.parse(raw) as BandRoom[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : INITIAL_BAND_ROOMS;
  } catch {
    return INITIAL_BAND_ROOMS;
  }
}

export function saveBandRoom(room: BandRoom): BandRoom[] {
  const existing = loadBandRooms();
  const next = [room, ...existing.filter((r) => r.id !== room.id)];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(BANDS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }
  return next;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function fetchCloudProjects(): Promise<SavedProject[]> {
  const { getSupabaseClient } = await import("@/lib/supabase");
  const supabase = getSupabaseClient();
  if (!supabase) return loadSavedProjects();
  const { data: authData } = await supabase.auth.getUser();
  if (!authData.user) return loadSavedProjects();

  const { data: rows, error } = await supabase
    .from("projects")
    .select("id, name, collab_code, bpm, musical_key, data, updated_at")
    .not("collab_code", "like", "SOCIAL-%")
    .not("collab_code", "like", "FRIEND-%")
    .not("collab_code", "like", "POST-%")
    .order("updated_at", { ascending: false })
    .limit(50);

  if (error || !rows || rows.length === 0) return loadSavedProjects();

  const cloudProjects: SavedProject[] = rows.map((row) => {
    const payload = (row.data ?? {}) as Partial<SavedProject>;
    return {
      id: row.id as string,
      name: (row.name as string) || payload.name || "Untitled Project",
      collabCode: (row.collab_code as string) || payload.collabCode || "YART-0000",
      bpm: Number(row.bpm) || payload.bpm || 120,
      musicalKey: (row.musical_key as string) || payload.musicalKey || "C min",
      genre: payload.genre || "Other",
      updatedAt: new Date(row.updated_at as string).toLocaleDateString(),
      collaborators: Array.isArray(payload.collaborators) ? payload.collaborators : DEFAULT_COLLABORATORS,
      comments: Array.isArray(payload.comments) ? payload.comments : [],
      revisions: Array.isArray(payload.revisions) ? payload.revisions : [],
      tracks: Array.isArray(payload.tracks) && payload.tracks.length > 0 ? payload.tracks : createStarterTracks(),
    };
  });

  const local = loadSavedProjects();
  const cloudIds = new Set(cloudProjects.map((p) => p.id));
  const merged = [...cloudProjects, ...local.filter((p) => !cloudIds.has(p.id))];
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(PROJECTS_KEY, JSON.stringify(merged));
    } catch {
      // ignore
    }
  }
  return merged;
}

export async function fetchCloudProjectById(projectId: string): Promise<SavedProject | null> {
  if (!UUID_RE.test(projectId)) return null;
  const { getSupabaseClient } = await import("@/lib/supabase");
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  const { data: row, error } = await supabase
    .from("projects")
    .select("id, name, collab_code, bpm, musical_key, data, updated_at")
    .eq("id", projectId)
    .maybeSingle();

  if (error || !row) return null;
  const payload = (row.data ?? {}) as Partial<SavedProject>;
  return {
    id: row.id as string,
    name: (row.name as string) || payload.name || "Untitled Project",
    collabCode: (row.collab_code as string) || payload.collabCode || "YART-0000",
    bpm: Number(row.bpm) || payload.bpm || 120,
    musicalKey: (row.musical_key as string) || payload.musicalKey || "C min",
    genre: payload.genre || "Other",
    updatedAt: new Date(row.updated_at as string).toLocaleDateString(),
    collaborators: Array.isArray(payload.collaborators) ? payload.collaborators : DEFAULT_COLLABORATORS,
    comments: Array.isArray(payload.comments) ? payload.comments : [],
    revisions: Array.isArray(payload.revisions) ? payload.revisions : [],
    tracks: Array.isArray(payload.tracks) ? payload.tracks : [],
  };
}

export async function syncProjectToCloud(project: SavedProject): Promise<string | null> {
  const { getSupabaseClient } = await import("@/lib/supabase");
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  const { data: authData } = await supabase.auth.getUser();
  if (!authData.user) return null;

  const userId = authData.user.id;
  const payloadData = {
    genre: project.genre,
    collaborators: project.collaborators,
    comments: project.comments,
    revisions: project.revisions.slice(0, 10),
    tracks: project.tracks,
  };
  const nowIso = new Date().toISOString();

  // 1) If project.id is already a valid UUID, try updating that row directly (owner or invited editor)
  if (UUID_RE.test(project.id)) {
    const { data: updated, error: updErr } = await supabase
      .from("projects")
      .update({
        name: project.name,
        bpm: project.bpm,
        musical_key: project.musicalKey,
        data: payloadData,
        updated_at: nowIso,
      })
      .eq("id", project.id)
      .select("id")
      .maybeSingle();
    if (!updErr && updated?.id) return updated.id as string;
  }

  // 2) Check if this user already owns a project with this collab_code
  if (project.collabCode) {
    const { data: ownedByCode } = await supabase
      .from("projects")
      .select("id")
      .eq("collab_code", project.collabCode)
      .eq("owner_id", userId)
      .maybeSingle();
    if (ownedByCode?.id) {
      await supabase
        .from("projects")
        .update({
          name: project.name,
          bpm: project.bpm,
          musical_key: project.musicalKey,
          data: payloadData,
          updated_at: nowIso,
        })
        .eq("id", ownedByCode.id);
      return ownedByCode.id as string;
    }
  }

  // 3) Insert a new project row owned by this user; if collab_code collides with another user, generate a unique one
  const candidateCode =
    project.collabCode || `YART-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const attemptInsert = async (code: string) =>
    supabase
      .from("projects")
      .insert({
        owner_id: userId,
        name: project.name || "Untitled Project",
        collab_code: code,
        bpm: project.bpm || 120,
        musical_key: project.musicalKey || "C min",
        data: payloadData,
        updated_at: nowIso,
      })
      .select("id")
      .maybeSingle();

  let { data, error } = await attemptInsert(candidateCode);
  if (error && (error.code === "23505" || /duplicate key/i.test(error.message))) {
    const freshCode = `YART-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    ({ data, error } = await attemptInsert(freshCode));
  }

  if (error || !data?.id) return null;
  return data.id as string;
}

export async function deleteProjectFromCloud(projectId: string): Promise<void> {
  if (!UUID_RE.test(projectId)) return;
  const { getSupabaseClient } = await import("@/lib/supabase");
  const supabase = getSupabaseClient();
  if (!supabase) return;
  await supabase.from("projects").delete().eq("id", projectId);
}


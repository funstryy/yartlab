import type { TrackFxSettings } from "@/lib/audio-engine";
import {
  DEFAULT_AUTOPITCH,
  type AutoPitchSettings,
  type FxModuleInstance,
} from "@/lib/plugins-and-presets";

export type TrackKind = "drums" | "synth" | "bass" | "audio" | "sampler" | "guitar";

export interface TimelineClip {
  audioKey?: string;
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
  cymbal?: boolean[];
  tom?: boolean[];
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
  durationSteps?: number;
  velocity?: number;
}

export interface DawTrack {
  linearMidi?: boolean;
  samplerPads?: { blobKey?: string; name: string; gain: number; pitch: number; peaks?: number[] }[];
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
  bpm: number;
  musicalKey: string;
  genre: string;
  updatedAt: string;
  timeSig?: string;
  notes?: string;
  revisions: ProjectRevision[];
  tracks: DawTrack[];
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

const PROJECTS_KEY = "yartstudio_projects_v1";
export function loadSavedProjects(): SavedProject[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedProject[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [];
  } catch {
    return [];
  }
}

export function saveProjectToStore(project: SavedProject): SavedProject[] {
  const existing = loadSavedProjects();
  const next = [project, ...existing.filter((p) => p.id !== project.id)];
  if (typeof window !== "undefined") {
    window.localStorage.setItem(PROJECTS_KEY, JSON.stringify(next));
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


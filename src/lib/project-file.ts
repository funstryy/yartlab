import { deleteAudioBlob, loadAudioBlob, saveAudioBlob } from "@/lib/audio-storage";
import type { DawTrack, SavedProject } from "@/lib/projects-store";

interface ProjectFile extends SavedProject {
  fileVersion?: number;
  audio?: Record<string, string>;
}

function requireValid(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function validateTrack(track: DawTrack) {
  requireValid(
    track && typeof track.name === "string" &&
    ["audio", "bass", "drums", "guitar", "sampler", "synth"].includes(track.kind) &&
    typeof track.color === "string" && Number.isFinite(track.volume) && Number.isFinite(track.pan) &&
    Array.isArray(track.clips) && track.fx && typeof track.fx === "object",
    "Invalid track in project file.",
  );
  for (const clip of track.clips) {
    requireValid(
      clip && typeof clip.id === "string" && typeof clip.name === "string" &&
      Number.isFinite(clip.startBar) && clip.startBar >= 0 &&
      Number.isFinite(clip.lengthBars) && clip.lengthBars > 0,
      "Invalid clip in project file.",
    );
  }
  if (track.midiNotes) {
    requireValid(Array.isArray(track.midiNotes) && track.midiNotes.every((note) =>
      note && Number.isFinite(note.step) && Number.isInteger(note.midi) &&
      note.midi >= 0 && note.midi <= 127 && (note.velocity == null || Number.isFinite(note.velocity)) &&
      (note.durationSteps == null || Number.isFinite(note.durationSteps))),
    "Invalid MIDI notes.");
  }
  if (track.fxChain) {
    requireValid(Array.isArray(track.fxChain) && track.fxChain.every((effect) =>
      effect && typeof effect.pluginId === "string" && typeof effect.instanceId === "string" &&
      effect.params && Object.values(effect.params).every(Number.isFinite)),
    "Invalid effects chain.");
  }
  if (track.drumPattern) {
    for (const lane of ["kick", "snare", "clap", "hihat", "openhat", "perc"] as const) {
      const steps = track.drumPattern[lane];
      requireValid(Array.isArray(steps) && steps.every((step) => typeof step === "boolean"), "Invalid drum pattern.");
    }
  }
  if (track.samplerPads) {
    requireValid(Array.isArray(track.samplerPads) && track.samplerPads.length <= 16 &&
      track.samplerPads.every((pad) => pad && typeof pad.name === "string" &&
        Number.isFinite(pad.gain) && Number.isFinite(pad.pitch) &&
        (!pad.peaks || (Array.isArray(pad.peaks) && pad.peaks.every(Number.isFinite)))),
    "Invalid sampler pads.");
  }
}

async function encodeAudio(blob: Blob | null, fallback?: string) {
  if (!blob && fallback?.startsWith("data:audio/")) return fallback;
  if (!blob && fallback?.startsWith("blob:")) blob = await (await fetch(fallback)).blob();
  requireValid(blob?.size, "Audio is missing. Restore the original recording before exporting.");
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => resolve(reader.result as string);
    reader.readAsDataURL(blob);
  });
}

export async function exportProjectFile(project: SavedProject): Promise<void> {
  const portable = structuredClone(project);
  const audio: Record<string, string> = Object.create(null);
  for (const track of portable.tracks) {
    for (const clip of track.clips) {
      const url = clip.audioUrl || track.audioDataUrl || track.audioUrl;
      const blob = await loadAudioBlob(clip.audioKey ?? clip.id);
      if (url || track.kind === "audio" || blob) {
        audio[clip.id] = await encodeAudio(blob, url);
      }
      delete clip.audioKey;
      delete clip.audioUrl;
    }
    delete track.audioUrl;
    delete track.audioDataUrl;
    for (const pad of track.samplerPads ?? []) {
      if (pad.blobKey) audio[pad.blobKey] = await encodeAudio(await loadAudioBlob(pad.blobKey));
    }
  }
  const json = JSON.stringify({ ...portable, fileVersion: 1, audio });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  link.download = (project.name.replace(/[/\\:*?"<>|]/g, "_").trim() || "Project") + ".yartlab.json";
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

export async function cleanupImportedAudio(project: SavedProject) {
  for (const track of project.tracks) {
    for (const clip of track.clips) await deleteAudioBlob(clip.id);
    for (const pad of track.samplerPads ?? []) {
      if (pad.blobKey) await deleteAudioBlob(pad.blobKey);
    }
  }
}

export async function importProjectFile(file: File): Promise<SavedProject> {
  const data: ProjectFile = JSON.parse(await file.text());
  requireValid(data && (data.fileVersion == null || data.fileVersion === 1) &&
    typeof data.name === "string" && Number.isFinite(data.bpm) && data.bpm >= 40 && data.bpm <= 240 &&
    typeof data.musicalKey === "string" && Array.isArray(data.tracks),
  "Choose a valid YartLab project file.");
  const timeSig = data.timeSig?.replace(/\s*\/\s*/, " / ") ?? "4 / 4";
  requireValid(["2 / 4", "3 / 4", "4 / 4", "6 / 8", "7 / 4"].includes(timeSig),
    "Unsupported project time signature.");
  for (const track of data.tracks) validateTrack(track);

  // Never use a file-supplied ID to read, replace, or delete another local project's blobs.
  const pending = new Map<string, string>();
  const queueRecording = (id: string, value: string | undefined) => {
    requireValid(typeof value === "string" &&
      /^data:(audio\/[\w.+-]+|application\/octet-stream|video\/webm)?(?:;codecs=[^,;]+)?;base64,/i.test(value),
    "A recording is missing or invalid.");
    pending.set(id, value);
  };
  for (const track of data.tracks) {
    track.id = crypto.randomUUID();
    for (const clip of track.clips) {
      const recording = data.audio?.[clip.id] ?? clip.audioUrl ?? track.audioDataUrl ?? track.audioUrl;
      clip.id = crypto.randomUUID();
      if (recording || track.kind === "audio") queueRecording(clip.id, recording);
      delete clip.audioKey;
      delete clip.audioUrl;
    }
    delete track.audioUrl;
    delete track.audioDataUrl;
    for (const pad of track.samplerPads ?? []) {
      if (!pad.blobKey) continue;
      const recording = data.audio?.[pad.blobKey];
      pad.blobKey = crypto.randomUUID();
      queueRecording(pad.blobKey, recording);
    }
  }
  const project: SavedProject = {
    id: crypto.randomUUID(),
    name: data.name.trim() || "Imported project",
    updatedAt: "Just now",
    genre: typeof data.genre === "string" ? data.genre : "",
    bpm: data.bpm,
    musicalKey: data.musicalKey,
    timeSig,
    notes: typeof data.notes === "string" ? data.notes : "",
    tracks: data.tracks,
    revisions: [],
  };
  const written: string[] = [];
  try {
    const decoder = pending.size ? new OfflineAudioContext(1, 1, 44100) : null;
    for (const [key, url] of pending) {
      const blob = await (await fetch(url)).blob();
      await decoder?.decodeAudioData(await blob.arrayBuffer());
      requireValid(await saveAudioBlob(key, blob), "Unable to store audio. Check available browser storage.");
      written.push(key);
    }
    return project;
  } catch (error) {
    await Promise.all(written.map(deleteAudioBlob));
    throw error;
  }
}

import { yartAudio } from "@/lib/audio-engine";
import type { DawTrack, DrumRows } from "@/lib/projects-store";

const drumKeys = ["cymbal", "openhat", "hihat", "perc", "clap", "snare", "tom", "kick"] as const;

export type PatternBank = DrumRows & {
  activeLetter?: string;
  patterns?: Record<string, DrumRows>;
  swing?: number;
};

export function instrumentVoice(patch?: string) {
  switch (patch) {
    case "synth": return "synthLead";
    case "bass": return "bass808";
    case "guitar": return "guitar";
    case "pad": return "pad";
    default: return "piano";
  }
}

function scheduleStep(track: DawTrack, index: number, secondsPerBar: number, offline?: OfflineAudioContext) {
  const step = index % 16;
  const bar = index / 16;
  const clip = track.clips.find((item) => bar >= item.startBar && bar < item.startBar + item.lengthBars);
  if (track.clips.length && !clip) return;
  const secondsPerStep = secondsPerBar / 16;
  const localStep = clip ? (index - Math.round(clip.startBar * 16) + 16) % 16 : step;
  const start = offline ? index * secondsPerStep : yartAudio.ensureContext()?.currentTime ?? 0;
  if (track.kind === "drums" && track.drumPattern) {
    const bank: PatternBank = track.drumPattern;
    const letter = clip?.name.match(/^Pattern ([A-H])$/)?.[1];
    const pattern = letter && letter !== (bank.activeLetter ?? "A") ? bank.patterns?.[letter] ?? bank : bank;
    const when = start + (localStep % 2) * (bank.swing ?? 0) * secondsPerStep;
    for (const key of drumKeys) {
      if (pattern[key]?.[localStep]) {
        if (offline) {
          yartAudio.renderDrum(offline, key, localStep, when, track.volume, track.pan, track.fxChain);
        } else {
          yartAudio.triggerVoice(key, localStep, track.volume, false, track.pan, when, track.fxChain);
        }
      }
    }
  } else if (track.kind === "synth" || track.kind === "bass" || track.kind === "guitar") {
    for (const note of track.midiNotes ?? []) {
      if (note.step !== (track.linearMidi && clip ? index - Math.round(clip.startBar * 16) : localStep)) continue;
      yartAudio.triggerInstrumentNote(
        note.midi, instrumentVoice(track.instrumentPatchId), track.volume * (note.velocity ?? 1),
        track.pan, track.fxChain, track.autoPitch,
        note.durationSteps ? note.durationSteps * secondsPerStep : undefined,
        offline ? {ctx: offline, when: start} : start,
      );
    }
  }
}

export function playSequenceStep(track: DawTrack, index: number, secondsPerBar: number) {
  scheduleStep(track, index, secondsPerBar);
}

export function renderSequence(ctx: OfflineAudioContext, track: DawTrack, secondsPerBar: number) {
  if (!(secondsPerBar > 0)) return;
  const steps = Math.ceil(ctx.length / ctx.sampleRate * 16 / secondsPerBar);
  for (let index = 0; index < steps; index++) scheduleStep(track, index, secondsPerBar, ctx);
}

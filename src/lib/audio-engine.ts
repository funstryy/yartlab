import type { DawTrack, TimelineClip } from "@/lib/projects-store";
import {
  getPluginById,
  type AutoPitchSettings,
  type FxModuleInstance,
  type VirtualInstrumentPatch,
} from "@/lib/plugins-and-presets";

interface TrackBus {
  input: GainNode;
  gain: GainNode;
  panner: StereoPannerNode;
  effects?: FxModuleInstance[];
  output?: GainNode;
  modulators: OscillatorNode[];
}

export type InstrumentType =
  | "cymbal"
  | "tom"
  | "kick"
  | "snare"
  | "hihat"
  | "openhat"
  | "clap"
  | "bass"
  | "synth"
  | "pad"
  | "perc"
  | "audio";

export interface TrackFxSettings {
  lowDb: number;
  midDb: number;
  highDb: number;
  drive: number;
  delayMix: number;
}

export interface MasteringPresetConfig {
  id: string;
  name: string;
  tagline: string;
  lowGainDb: number;
  midGainDb: number;
  highGainDb: number;
  thresholdDb: number;
  ratio: number;
  makeupGain: number;
  targetLufs: string;
}

export const MASTERING_PRESETS: MasteringPresetConfig[] = [
  {
    id: "universal",
    name: "Universal",
    tagline: "Balanced punch, clear vocals, and modern loudness",
    lowGainDb: 2.2,
    midGainDb: 0.8,
    highGainDb: 1.8,
    thresholdDb: -18,
    ratio: 3.4,
    makeupGain: 1.18,
    targetLufs: "-10.8 LUFS",
  },
  {
    id: "fire",
    name: "Fire",
    tagline: "Heavy low-end weight and aggressive club transient snap",
    lowGainDb: 4.8,
    midGainDb: -0.5,
    highGainDb: 2.4,
    thresholdDb: -22,
    ratio: 5.2,
    makeupGain: 1.32,
    targetLufs: "-8.4 LUFS",
  },
  {
    id: "clarity",
    name: "Clarity",
    tagline: "Open top-end shimmer and crisp stereo detail",
    lowGainDb: 1.0,
    midGainDb: 1.6,
    highGainDb: 4.0,
    thresholdDb: -16,
    ratio: 2.6,
    makeupGain: 1.14,
    targetLufs: "-11.8 LUFS",
  },
  {
    id: "tape",
    name: "Tape",
    tagline: "Warm analog glue with gentle high-frequency saturation",
    lowGainDb: 3.4,
    midGainDb: 1.2,
    highGainDb: -1.0,
    thresholdDb: -19,
    ratio: 3.8,
    makeupGain: 1.2,
    targetLufs: "-11.0 LUFS",
  },
];

const PENTATONIC_HZ = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25];
const BASS_HZ = [65.41, 73.42, 82.41, 98.0, 110.0, 130.81];

export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class YartAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private lowShelf: BiquadFilterNode | null = null;
  private midPeak: BiquadFilterNode | null = null;
  private highShelf: BiquadFilterNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private previewTimer: number | null = null;
  private activeNodesCount = 0;

  public ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;

      const ctx = new AudioCtx();
      const lowShelf = ctx.createBiquadFilter();
      lowShelf.type = "lowshelf";
      lowShelf.frequency.value = 110;

      const midPeak = ctx.createBiquadFilter();
      midPeak.type = "peaking";
      midPeak.frequency.value = 1400;
      midPeak.Q.value = 1.0;

      const highShelf = ctx.createBiquadFilter();
      highShelf.type = "highshelf";
      highShelf.frequency.value = 7500;

      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -14;
      compressor.knee.value = 18;
      compressor.ratio.value = 3;
      compressor.attack.value = 0.006;
      compressor.release.value = 0.14;

      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.78;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = 0.82;

      lowShelf.connect(midPeak);
      midPeak.connect(highShelf);
      highShelf.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(analyser);
      analyser.connect(ctx.destination);

      this.ctx = ctx;
      this.lowShelf = lowShelf;
      this.midPeak = midPeak;
      this.highShelf = highShelf;
      this.compressor = compressor;
      this.masterGain = masterGain;
      this.analyser = analyser;
      this.noiseBuffer = this.createNoiseBuffer(ctx);
    }

    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
    const bufferSize = Math.floor(ctx.sampleRate * 0.5);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  public getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  public getActiveNodesCount(): number {
    return this.activeNodesCount;
  }

  public getContextInfo(): {
    supported: boolean;
    sampleRate: number;
    baseLatencyMs: number;
    state: string;
  } {
    const ctx = this.ctx;
    if (!ctx) {
      const supported =
        typeof window !== "undefined" &&
        (Boolean(window.AudioContext) ||
          Boolean((window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext));
      return {
        supported,
        sampleRate: 48000,
        baseLatencyMs: 0,
        state: supported ? "standby" : "unsupported",
      };
    }
    return {
      supported: true,
      sampleRate: ctx.sampleRate,
      baseLatencyMs: Number(((ctx.baseLatency ?? 0.01) * 1000).toFixed(2)),
      state: ctx.state,
    };
  }

  public setMasterVolume(volume: number): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    this.masterGain.gain.setTargetAtTime(Math.max(0, Math.min(1.2, volume)), ctx.currentTime, 0.015);
  }

  public applyMasteringPreset(preset: MasteringPresetConfig | null): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.lowShelf || !this.midPeak || !this.highShelf || !this.compressor || !this.masterGain) {
      return;
    }
    const now = ctx.currentTime;
    if (!preset) {
      this.lowShelf.gain.setTargetAtTime(0, now, 0.02);
      this.midPeak.gain.setTargetAtTime(0, now, 0.02);
      this.highShelf.gain.setTargetAtTime(0, now, 0.02);
      this.compressor.threshold.setTargetAtTime(-12, now, 0.02);
      this.compressor.ratio.setTargetAtTime(1.5, now, 0.02);
      this.masterGain.gain.setTargetAtTime(0.78, now, 0.02);
      return;
    }
    this.lowShelf.gain.setTargetAtTime(preset.lowGainDb, now, 0.02);
    this.midPeak.gain.setTargetAtTime(preset.midGainDb, now, 0.02);
    this.highShelf.gain.setTargetAtTime(preset.highGainDb, now, 0.02);
    this.compressor.threshold.setTargetAtTime(preset.thresholdDb, now, 0.02);
    this.compressor.ratio.setTargetAtTime(preset.ratio, now, 0.02);
    this.masterGain.gain.setTargetAtTime(Math.min(1.15, 0.78 * preset.makeupGain), now, 0.02);
  }

  public triggerMetronome(isDownbeat: boolean): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(isDownbeat ? 1320 : 880, now);
    env.gain.setValueAtTime(isDownbeat ? 0.28 : 0.16, now);
    env.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  public triggerMidiNote(
    midi: number,
    instrument: "synth" | "bass" | "pad",
    volume = 0.75,
    pan = 0,
    fx?: TrackFxSettings,
    durationSec = 0.24,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.lowShelf) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const env = ctx.createGain();
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));

    const freq = midiToHz(midi);
    osc.type = instrument === "bass" ? "sawtooth" : instrument === "pad" ? "triangle" : "sawtooth";
    osc2.type = instrument === "bass" ? "sine" : "triangle";
    osc.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(instrument === "bass" ? freq * 0.5 : freq * 1.004, now);

    filter.type = "lowpass";
    const cutoffBoost = fx ? fx.highDb * 160 : 0;
    const baseCutoff = instrument === "bass" ? 480 : instrument === "pad" ? 1300 : 2600;
    filter.frequency.setValueAtTime(Math.max(180, baseCutoff + cutoffBoost), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(120, baseCutoff * 0.45), now + durationSec);

    const driveGain = fx ? 1 + fx.drive * 0.6 : 1;
    const level = Math.max(0.001, Math.min(0.85, volume * 0.34 * driveGain));
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(level, now + (instrument === "pad" ? 0.04 : 0.008));
    env.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(env);
    env.connect(panner);
    panner.connect(this.lowShelf);

    if (fx && fx.delayMix > 0.05) {
      const delay = ctx.createDelay(0.5);
      delay.delayTime.value = 0.22;
      const dGain = ctx.createGain();
      dGain.gain.value = fx.delayMix * 0.42;
      panner.connect(delay);
      delay.connect(dGain);
      dGain.connect(this.lowShelf);
    }

    this.activeNodesCount += 1;
    osc.start(now);
    osc2.start(now);
    osc.stop(now + durationSec + 0.03);
    osc2.stop(now + durationSec + 0.03);

    window.setTimeout(() => {
      try {
        panner.disconnect();
      } catch {
        // ignore
      }
      this.activeNodesCount = Math.max(0, this.activeNodesCount - 1);
    }, Math.ceil(durationSec * 1000) + 320);
  }

  public triggerVoice(
    instrument: InstrumentType,
    stepIndex: number,
    volume = 0.8,
    extraDsp = false,
    pan = 0,
    when?: number,
    fxChain?: FxModuleInstance[],
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.lowShelf) return;
    const input = ctx.createGain();
    this.connectThroughFxChain(ctx, input, this.lowShelf, fxChain);
    this.scheduleVoiceOnContext(ctx, input, this.noiseBuffer, instrument, stepIndex, when ?? ctx.currentTime, volume, extraDsp, pan);

    this.activeNodesCount += 1;
    window.setTimeout(() => {
      this.activeNodesCount = Math.max(0, this.activeNodesCount - 1);
    }, 340);
  }

  private scheduleVoiceOnContext(
    ctx: BaseAudioContext,
    target: AudioNode,
    noiseBuf: AudioBuffer | null,
    instrument: InstrumentType,
    stepIndex: number,
    when: number,
    volume: number,
    extraDsp: boolean,
    pan: number,
  ): void {
    const out = ctx.createGain();
    out.gain.value = Math.max(0, Math.min(1, volume));

    let dest: AudioNode = target;
    if ("createStereoPanner" in ctx) {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, pan));
      panner.connect(target);
      dest = panner;
    }

    if (extraDsp) {
      const fxFilter = ctx.createBiquadFilter();
      fxFilter.type = "bandpass";
      fxFilter.frequency.value = 600 + (stepIndex % 8) * 320;
      fxFilter.Q.value = 1.2;
      fxFilter.connect(dest);
      dest = fxFilter;
    }

    out.connect(dest);

    if (instrument === "kick" || instrument === "tom") {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(instrument === "tom" ? 245 : 148, when);
      osc.frequency.exponentialRampToValueAtTime(instrument === "tom" ? 132 : 42, when + 0.14);
      env.gain.setValueAtTime(0.95, when);
      env.gain.exponentialRampToValueAtTime(0.001, when + 0.28);
      osc.connect(env);
      env.connect(out);
      osc.start(when);
      osc.stop(when + 0.3);
      return;
    }

    if (instrument === "snare" || instrument === "clap") {
      if (noiseBuf) {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const filter = ctx.createBiquadFilter();
        filter.type = instrument === "clap" ? "bandpass" : "highpass";
        filter.frequency.value = instrument === "clap" ? 1350 : 950;
        const env = ctx.createGain();
        env.gain.setValueAtTime(instrument === "clap" ? 0.65 : 0.72, when);
        env.gain.exponentialRampToValueAtTime(0.001, when + 0.18);
        src.connect(filter);
        filter.connect(env);
        env.connect(out);
        src.start(when);
        src.stop(when + 0.2);
      }
      if (instrument === "snare") {
        const tone = ctx.createOscillator();
        const tEnv = ctx.createGain();
        tone.type = "triangle";
        tone.frequency.setValueAtTime(190, when);
        tone.frequency.exponentialRampToValueAtTime(110, when + 0.09);
        tEnv.gain.setValueAtTime(0.45, when);
        tEnv.gain.exponentialRampToValueAtTime(0.001, when + 0.11);
        tone.connect(tEnv);
        tEnv.connect(out);
        tone.start(when);
        tone.stop(when + 0.12);
      }
      return;
    }

    if (instrument === "hihat" || instrument === "openhat" || instrument === "cymbal") {
      if (noiseBuf) {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = instrument === "cymbal" ? 3650 : instrument === "openhat" ? 5600 : 6800;
        const env = ctx.createGain();
        const dur = instrument === "cymbal" ? 0.85 : instrument === "openhat" ? 0.24 : 0.06;
        env.gain.setValueAtTime(instrument === "openhat" ? 0.34 : 0.35, when);
        env.gain.exponentialRampToValueAtTime(0.001, when + dur);
        src.connect(hp);
        hp.connect(env);
        env.connect(out);
        src.start(when);
        src.stop(when + dur + 0.02);
      }
      return;
    }

    if (instrument === "bass") {
      const osc = ctx.createOscillator();
      const lp = ctx.createBiquadFilter();
      const env = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(BASS_HZ[stepIndex % BASS_HZ.length], when);
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(520, when);
      lp.frequency.exponentialRampToValueAtTime(160, when + 0.22);
      env.gain.setValueAtTime(0.5, when);
      env.gain.exponentialRampToValueAtTime(0.001, when + 0.26);
      osc.connect(lp);
      lp.connect(env);
      env.connect(out);
      osc.start(when);
      osc.stop(when + 0.28);
      return;
    }

    if (instrument === "perc") {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(540 + (stepIndex % 4) * 140, when);
      osc.frequency.exponentialRampToValueAtTime(240, when + 0.07);
      env.gain.setValueAtTime(0.42, when);
      env.gain.exponentialRampToValueAtTime(0.001, when + 0.09);
      osc.connect(env);
      env.connect(out);
      osc.start(when);
      osc.stop(when + 0.1);
      return;
    }

    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const env = ctx.createGain();
    osc.type = instrument === "pad" ? "triangle" : "sawtooth";
    const baseFreq = PENTATONIC_HZ[stepIndex % PENTATONIC_HZ.length];
    osc.frequency.setValueAtTime(instrument === "pad" ? baseFreq * 0.5 : baseFreq, when);
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(instrument === "pad" ? 1100 : 2400, when);
    const dur = instrument === "pad" ? 0.36 : 0.2;
    env.gain.setValueAtTime(instrument === "pad" ? 0.28 : 0.34, when);
    env.gain.exponentialRampToValueAtTime(0.001, when + dur);
    osc.connect(lp);
    lp.connect(env);
    env.connect(out);
    osc.start(when);
    osc.stop(when + dur + 0.02);
  }

  public async renderOfflineWav(
    bpm: number,
    bars: number,
    events: Array<{
      step: number;
      instrument: InstrumentType;
      midi?: number;
      volume: number;
      pan: number;
    }>,
    audioClips?: Array<{
      buffer: AudioBuffer;
      startSec: number;
      durationSec: number;
      volume: number;
      pan: number;
      fxChain?: FxModuleInstance[];
      autoPitch?: AutoPitchSettings;
    }>,
  ): Promise<Blob> {
    const sampleRate = 44100;
    const stepSec = 60 / bpm / 4;
    let totalSec = bars * 16 * stepSec + 0.8;
    if (audioClips) {
      for (const c of audioClips) {
        totalSec = Math.max(totalSec, c.startSec + c.durationSec + 0.8);
      }
    }
    const offline = new OfflineAudioContext(2, Math.ceil(totalSec * sampleRate), sampleRate);
    const noiseBuf = this.createNoiseBuffer(offline);

    const master = offline.createGain();
    master.gain.value = 0.85;
    master.connect(offline.destination);

    for (const ev of events) {
      const when = ev.step * stepSec;
      if (ev.midi !== undefined && (ev.instrument === "synth" || ev.instrument === "bass" || ev.instrument === "pad")) {
        const osc = offline.createOscillator();
        const env = offline.createGain();
        const panner = offline.createStereoPanner();
        panner.pan.value = ev.pan;
        osc.type = ev.instrument === "pad" ? "triangle" : "sawtooth";
        osc.frequency.setValueAtTime(midiToHz(ev.midi), when);
        env.gain.setValueAtTime(0.001, when);
        env.gain.linearRampToValueAtTime(ev.volume * 0.28, when + 0.01);
        env.gain.exponentialRampToValueAtTime(0.001, when + 0.26);
        osc.connect(env);
        env.connect(panner);
        panner.connect(master);
        osc.start(when);
        osc.stop(when + 0.28);
      } else {
        this.scheduleVoiceOnContext(offline, master, noiseBuf, ev.instrument, ev.step, when, ev.volume, false, ev.pan);
      }
    }

    // Mix real recorded vocal takes & imported audio stems into the offline WAV bounce!
    if (audioClips && audioClips.length > 0) {
      const liveCtx = this.ensureContext();
      for (const clip of audioClips) {
        try {
          let bufToPlay = clip.buffer;
          if (liveCtx && clip.autoPitch?.enabled && (clip.autoPitch.strength ?? 0) > 0) {
            const fxName = clip.autoPitch.effectName ?? clip.autoPitch.mode ?? "Classic";
            const leadShift = fxName === "Chip" ? 7 : fxName === "Gorgon" ? -12 : 0;
            bufToPlay = this.getAutoPitchedBuffer(liveCtx, clip.buffer, clip.autoPitch, leadShift, fxName === "Chip");
          }
          const src = offline.createBufferSource();
          src.buffer = bufToPlay;
          const g = offline.createGain();
          g.gain.value = Math.max(0, Math.min(1.25, clip.volume));
          const p = offline.createStereoPanner();
          p.pan.value = Math.max(-1, Math.min(1, clip.pan));
          src.connect(g);
          g.connect(p);
          p.connect(master);
          src.start(Math.max(0, clip.startSec), 0, Math.min(bufToPlay.duration, clip.durationSec));
        } catch {
          // skip corrupt clip
        }
      }
    }

    const rendered = await offline.startRendering();
    return encodeWavBlob(rendered);
  }

  public stopPreview(): void {
    if (this.previewTimer !== null) {
      window.clearInterval(this.previewTimer);
      this.previewTimer = null;
    }
  }

  public startGroovePreview(seed: number, bpm: number, onStop?: () => void, bars = 2): void {
    this.stopPreview();
    this.ensureContext();
    let step = 0;
    const totalSteps = bars * 16;
    const stepMs = (60 / Math.max(70, Math.min(180, bpm)) / 4) * 1000;

    const tick = () => {
      if (step >= totalSteps) {
        this.stopPreview();
        onStop?.();
        return;
      }
      if (step % 4 === 0 || (seed % 2 === 0 && step % 16 === 10)) {
        this.triggerVoice("kick", step, 0.72);
      }
      if (step % 8 === 4) {
        this.triggerVoice("snare", step, 0.58);
      }
      if (step % 2 === 0 || (seed % 3 === 0 && step % 4 === 3)) {
        this.triggerVoice("hihat", step, 0.36);
      }
      if ((step + seed) % 4 === 0) {
        this.triggerVoice("bass", step + seed, 0.52);
      }
      if ((step * 3 + seed) % 5 === 0) {
        this.triggerVoice("synth", step + seed, 0.42);
      }
      step += 1;
    };

    tick();
    this.previewTimer = window.setInterval(tick, stepMs);
  }

  public startStemSplitPreview(
    bpm: number,
    getLevels: () => { vocals: number; drums: number; bass: number; other: number },
    onTick?: (step: number) => void,
  ): void {
    this.stopPreview();
    this.ensureContext();
    let step = 0;
    const stepMs = (60 / bpm / 4) * 1000;

    const tick = () => {
      const s = step % 16;
      const lv = getLevels();
      onTick?.(s);

      if (lv.drums > 0.02) {
        if (s % 4 === 0 || s === 10) this.triggerVoice("kick", s, 0.82 * lv.drums);
        if (s === 4 || s === 12) this.triggerVoice("snare", s, 0.65 * lv.drums);
        if (s % 2 === 0) this.triggerVoice("hihat", s, 0.38 * lv.drums);
      }
      if (lv.bass > 0.02 && (s === 0 || s === 6 || s === 10 || s === 14)) {
        this.triggerMidiNote(36 + (s === 10 ? 3 : s === 14 ? 5 : 0), "bass", 0.8 * lv.bass, 0, undefined, 0.28);
      }
      if (lv.other > 0.02 && (s === 0 || s === 4 || s === 8 || s === 12)) {
        this.triggerMidiNote(60 + (s === 8 ? 3 : 0), "pad", 0.65 * lv.other, -0.2, undefined, 0.38);
      }
      if (lv.vocals > 0.02 && (s === 2 || s === 5 || s === 9 || s === 13)) {
        const melody = [72, 75, 79, 77];
        this.triggerMidiNote(melody[s % 4], "synth", 0.65 * lv.vocals, 0.15, undefined, 0.24);
      }
      step += 1;
    };

    tick();
    this.previewTimer = window.setInterval(tick, stepMs);
  }

  public runPolyphonyStressBurst(voiceCount: number): {
    voicesScheduled: number;
    scheduleMs: number;
    sampleRate: number;
  } {
    const ctx = this.ensureContext();
    if (!ctx || !this.lowShelf) {
      return { voicesScheduled: 0, scheduleMs: 0, sampleRate: 0 };
    }
    const start = performance.now();
    const now = ctx.currentTime;
    const gainScale = Math.min(0.18, 0.65 / Math.max(1, voiceCount));

    for (let i = 0; i < voiceCount; i++) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();
      osc.type = i % 2 === 0 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(110 + ((i * 37) % 660), now);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1400 + (i % 5) * 280, now);
      const offset = (i % 16) * 0.015;
      env.gain.setValueAtTime(0.0001, now + offset);
      env.gain.linearRampToValueAtTime(gainScale, now + offset + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.32);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.lowShelf);

      osc.start(now + offset);
      osc.stop(now + offset + 0.34);
    }

    const scheduleMs = Number((performance.now() - start).toFixed(2));
    return {
      voicesScheduled: voiceCount,
      scheduleMs,
      sampleRate: ctx.sampleRate,
    };
  }

  private reverbIrCache = new Map<string, AudioBuffer>();

  private getReverbImpulse(
    ctx: BaseAudioContext,
    durationSec: number,
    style: "studio" | "space" | "spring" | "ambience" | "hall" | "shimmer" = "studio",
  ): AudioBuffer {
    const dur = Math.min(6.0, Math.max(0.22, durationSec));
    const key = `${style}:${dur.toFixed(1)}:${ctx.sampleRate}`;
    const cached = this.reverbIrCache.get(key);
    if (cached) return cached;

    const len = Math.max(1024, Math.floor(ctx.sampleRate * dur));
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    const decayExp =
      style === "ambience"
        ? 3.4
        : style === "spring"
          ? 2.6
          : style === "space" || style === "hall"
            ? 2.1
            : style === "shimmer"
              ? 1.85
              : 2.5;
    const preDelaySamples =
      style === "ambience"
        ? Math.floor(ctx.sampleRate * 0.004)
        : style === "hall" || style === "space"
          ? Math.floor(ctx.sampleRate * 0.022)
          : Math.floor(ctx.sampleRate * 0.012);

    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      let lp = 0;
      const alpha = style === "shimmer" ? 0.55 : style === "spring" ? 0.35 : 0.42;
      for (let i = 0; i < len; i++) {
        if (i < preDelaySamples) {
          data[i] = 0;
          continue;
        }
        const t = (i - preDelaySamples) / Math.max(1, len - preDelaySamples);
        const env = Math.pow(1 - t, decayExp);
        const white = Math.random() * 2 - 1;
        // Smooth stereo-decorrelated diffusion filter
        lp = lp + alpha * (white - lp);
        let sample = lp * env * 0.72;
        if (style === "spring") {
          // Spring tank metallic chirp modulation
          sample *= 0.7 + 0.3 * Math.sin(i * 0.045 + ch * 1.4);
        } else if (style === "shimmer") {
          // Bright airy shimmer upper tail
          sample = (sample * 0.65 + white * env * 0.35) * 0.78;
        }
        data[i] = sample;
      }
      // Subtle early reflection taps for realistic studio room depth
      const taps = style === "ambience" ? [0.007, 0.013, 0.021, 0.031] : [0.015, 0.029, 0.047];
      taps.forEach((sec, idx) => {
        const pos = Math.floor((sec + ch * 0.0023) * ctx.sampleRate);
        if (pos < len) {
          data[pos] += (idx % 2 === 0 ? 1 : -1) * (0.28 / (idx + 1));
        }
      });
    }
    this.reverbIrCache.set(key, ir);
    return ir;
  }

  private makeDriveCurve(
    amount: number,
    style: "overdrive" | "fuzz" | "tube" | "tape" | "bitcrush" = "overdrive",
  ): Float32Array<ArrayBuffer> {
    const n = 512;
    const curve = new Float32Array(new ArrayBuffer(n * 4));
    if (style === "bitcrush") {
      // Quantized amplitude staircase based on bit depth (amount = bits 2..16)
      const bits = Math.max(2, Math.min(16, Math.round(amount)));
      const steps = Math.pow(2, Math.min(bits, 10) - 1);
      for (let i = 0; i < n; i++) {
        const x = (i * 2) / n - 1;
        curve[i] = Math.round(x * steps) / steps;
      }
      return curve;
    }
    const drive = Math.max(0.5, amount);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      if (style === "fuzz") {
        // Aggressive hard asymmetrical fuzz clipping
        const g = 2 + drive * 0.25;
        const v = Math.tanh(x * g * 2.2);
        curve[i] = v > 0 ? Math.min(0.92, v * 1.15) : Math.max(-0.85, v * 1.05);
      } else if (style === "tube") {
        // Warm asymmetrical even-harmonic tube saturation
        const g = 1 + drive * 0.08;
        const shifted = x * g + 0.12;
        curve[i] = Math.tanh(shifted) - Math.tanh(0.12);
      } else if (style === "tape") {
        // Smooth 2-inch analog tape compression glue
        const g = 1 + drive * 0.045;
        curve[i] = Math.tanh(x * g) / Math.tanh(g);
      } else {
        // Classic soft-clipping overdrive
        const k = Math.max(1, drive * 0.9);
        curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
      }
    }
    return curve;
  }

  private connectThroughFxChain(
    ctx: BaseAudioContext,
    input: AudioNode,
    destination: AudioNode,
    fxChain?: FxModuleInstance[],
    durationSec = 4.0,
    trackOscs = false,
    modulators?: OscillatorNode[],
  ): void {
    if (!fxChain || fxChain.length === 0) {
      input.connect(destination);
      return;
    }

    const now = ctx.currentTime;
    const stopAt = now + Math.max(0.5, durationSec) + 2.5;
    const registerLfo = (osc: OscillatorNode) => {
      if (trackOscs) {
        this.activeClipSources.add(osc);
        osc.onended = () => this.activeClipSources.delete(osc);
      }
      osc.start(now);
      if (modulators) modulators.push(osc);
      else osc.stop(stopAt);
    };

    let current: AudioNode = input;
    for (const mod of fxChain) {
      if (!mod.enabled) continue;
      const def = getPluginById(mod.pluginId);
      if (!def) continue;

      try {
        if (def.dspKind === "eq3") {
          const low = ctx.createBiquadFilter();
          low.type = "lowshelf";
          low.frequency.value = 130;
          low.gain.value = Math.max(-24, Math.min(24, Number(mod.params.low ?? 0) || 0));

          const mid = ctx.createBiquadFilter();
          mid.type = "peaking";
          mid.frequency.value = 1350;
          mid.Q.value = 0.95;
          mid.gain.value = Math.max(-24, Math.min(24, Number(mod.params.mid ?? 0) || 0));

          const high = ctx.createBiquadFilter();
          high.type = "highshelf";
          high.frequency.value = 6200;
          high.gain.value = Math.max(-24, Math.min(24, Number(mod.params.high ?? 0) || 0));

          current.connect(low);
          low.connect(mid);
          mid.connect(high);
          current = high;
        } else if (def.dspKind === "graphicEq") {
          // Full 7-band Graphic EQ (100, 200, 400, 800, 1.6k, 3.2k, 6.4k) + Level
          const bands: Array<{ key: string; freq: number; type: BiquadFilterType }> = [
            { key: "b100", freq: 100, type: "lowshelf" },
            { key: "b200", freq: 200, type: "peaking" },
            { key: "b400", freq: 400, type: "peaking" },
            { key: "b800", freq: 800, type: "peaking" },
            { key: "b1600", freq: 1600, type: "peaking" },
            { key: "b3200", freq: 3200, type: "peaking" },
            { key: "b6400", freq: 6400, type: "highshelf" },
          ];
          for (const b of bands) {
            const val = Number(mod.params[b.key] ?? 0) || 0;
            if (Math.abs(val) < 0.05) continue;
            const filt = ctx.createBiquadFilter();
            filt.type = b.type;
            filt.frequency.value = b.freq;
            filt.Q.value = 1.25;
            filt.gain.value = Math.max(-18, Math.min(18, val));
            current.connect(filt);
            current = filt;
          }
          const levelDb = Number(mod.params.level ?? 0) || 0;
          if (Math.abs(levelDb) >= 0.05) {
            const outGain = ctx.createGain();
            outGain.gain.value = Math.max(0.1, Math.min(2.5, Math.pow(10, Math.max(-15, Math.min(15, levelDb)) / 20)));
            current.connect(outGain);
            current = outGain;
          }
        } else if (def.dspKind === "compressor" || def.dspKind === "limiter") {
          const comp = ctx.createDynamicsCompressor();
          const isOpto = def.id === "teclab-ba2a" || def.id === "fbk-comp";
          const isFet = def.id === "yart-1176";
          const isLimiter = def.dspKind === "limiter";
          comp.threshold.value = Math.max(
            -100,
            Math.min(0, Number(mod.params.threshold ?? mod.params.ceiling ?? -18) || -18),
          );
          comp.ratio.value = Math.max(1, Math.min(20, isLimiter ? 20 : Number(mod.params.ratio ?? 4) || 4));
          comp.knee.value = isLimiter ? 0 : isOpto ? 14 : isFet ? 3 : 8;
          comp.attack.value = Math.max(
            0.001,
            Math.min(1, (Number(mod.params.attack ?? (isFet ? 3 : isOpto ? 18 : 8)) || 8) / 1000),
          );
          comp.release.value = Math.max(
            0.01,
            Math.min(1, (Number(mod.params.release ?? (isOpto ? 220 : 110)) || 110) / 1000),
          );
          const makeup = ctx.createGain();
          const boostDb = Math.max(-12, Math.min(18, Number(mod.params.makeup ?? mod.params.gain ?? mod.params.drive ?? 0) || 0));
          makeup.gain.value = Math.min(2.4, Math.pow(10, boostDb / 20));
          current.connect(comp);
          comp.connect(makeup);
          current = makeup;
        } else if (def.dspKind === "gate") {
          if (def.id === "gater") {
            // Rhythmic trance-gate chopper
            const gateGain = ctx.createGain();
            const depth = Math.max(0.2, Math.min(1, (Math.abs(Number(mod.params.threshold ?? -28)) - 6) / 54));
            gateGain.gain.value = 1 - depth * 0.48;
            const lfo = ctx.createOscillator();
            lfo.type = "square";
            const speedMs = Math.max(40, Math.min(400, Number(mod.params.release ?? 120) || 120));
            lfo.frequency.value = 1000 / (speedMs * 2);
            const lfoDepth = ctx.createGain();
            lfoDepth.gain.value = depth * 0.48;
            lfo.connect(lfoDepth);
            lfoDepth.connect(gateGain.gain);
            registerLfo(lfo);
            current.connect(gateGain);
            current = gateGain;
          } else {
            // Noise Gate / Voice Cleaner: high-pass room rumble cut + hiss control
            const hp = ctx.createBiquadFilter();
            hp.type = "highpass";
            hp.frequency.value = def.id === "voice-cleaner" ? 95 : 75;
            hp.Q.value = 0.7;
            current.connect(hp);
            current = hp;
          }
        } else if (def.dspKind === "deesser") {
          const notch = ctx.createBiquadFilter();
          notch.type = "peaking";
          notch.frequency.value = Math.max(3000, Math.min(14000, Number(mod.params.freq ?? 6800) || 6800));
          notch.Q.value = 3.2;
          notch.gain.value = -Math.max(0, Math.min(18, Number(mod.params.reduction ?? 4.5) || 4.5));
          current.connect(notch);
          current = notch;
        } else if (def.dspKind === "filter") {
          const freq = Math.max(80, Math.min(18000, Number(mod.params.freq ?? 2800) || 2800));
          const q = Math.max(0.2, Math.min(14, Number(mod.params.q ?? 1.4) || 1.4));
          if (def.id === "guitar-cab") {
            const hp = ctx.createBiquadFilter();
            hp.type = "highpass";
            hp.frequency.value = 85;
            const peak = ctx.createBiquadFilter();
            peak.type = "peaking";
            peak.frequency.value = 2300;
            peak.Q.value = 1.4;
            peak.gain.value = 3.5;
            const lp = ctx.createBiquadFilter();
            lp.type = "lowpass";
            lp.frequency.value = freq;
            lp.Q.value = q;
            current.connect(hp);
            hp.connect(peak);
            peak.connect(lp);
            current = lp;
          } else if (freq < 1800) {
            // Telephone / radio bandpass mode on Multi Filter
            const bp = ctx.createBiquadFilter();
            bp.type = "bandpass";
            bp.frequency.value = Math.max(400, freq);
            bp.Q.value = Math.max(1.2, q);
            const makeup = ctx.createGain();
            makeup.gain.value = 1.45;
            current.connect(bp);
            bp.connect(makeup);
            current = makeup;
          } else {
            const lp = ctx.createBiquadFilter();
            lp.type = "lowpass";
            lp.frequency.value = freq;
            lp.Q.value = q;
            current.connect(lp);
            current = lp;
          }
        } else if (def.dspKind === "bitcrusher") {
          const bits = Math.max(2, Math.min(16, Number(mod.params.bits ?? 8) || 8));
          const shaper = ctx.createWaveShaper();
          shaper.curve = this.makeDriveCurve(bits, "bitcrush");
          shaper.oversample = "none";
          const aliasFilter = ctx.createBiquadFilter();
          aliasFilter.type = "lowpass";
          aliasFilter.frequency.value = Math.max(1200, Math.min(14000, bits * 950));
          aliasFilter.Q.value = 2.2;
          const mix = Math.min(1, Math.max(0, (Number(mod.params.mix ?? 45) || 45) / 100));
          const wet = ctx.createGain();
          const dry = ctx.createGain();
          const sum = ctx.createGain();
          dry.gain.value = Math.cos(mix * Math.PI * 0.5);
          wet.gain.value = Math.sin(mix * Math.PI * 0.5);
          current.connect(dry);
          dry.connect(sum);
          current.connect(shaper);
          shaper.connect(aliasFilter);
          aliasFilter.connect(wet);
          wet.connect(sum);
          current = sum;
        } else if (def.dspKind === "overdrive" || def.dspKind === "customJs") {
          const driveVal = Math.max(0, Math.min(100, Number(mod.params.drive ?? mod.params.param1 ?? 40) || 40));
          const curveStyle: "overdrive" | "fuzz" | "tube" | "tape" =
            def.id === "fuzz-box"
              ? "fuzz"
              : def.id === "tube-amp" || def.id === "bass-cab"
                ? "tube"
                : def.id === "tape-saturator"
                  ? "tape"
                  : "overdrive";
          const preGain = ctx.createGain();
          preGain.gain.value = 1 + (driveVal / 100) * (curveStyle === "fuzz" ? 2.6 : 1.5);
          const shaper = ctx.createWaveShaper();
          shaper.curve = this.makeDriveCurve(driveVal, curveStyle);
          shaper.oversample = "2x";
          const tone = ctx.createBiquadFilter();
          tone.type = "lowpass";
          tone.frequency.value = Math.max(300, Math.min(16000, Number(mod.params.tone ?? mod.params.param2 ?? 4200) || 4200));
          const postTrim = ctx.createGain();
          postTrim.gain.value = 1 / Math.sqrt(preGain.gain.value);

          const mix = Math.min(1, Math.max(0, (Number(mod.params.mix ?? 65) || 65) / 100));
          const wet = ctx.createGain();
          const dry = ctx.createGain();
          const sum = ctx.createGain();
          dry.gain.value = Math.cos(mix * Math.PI * 0.5);
          wet.gain.value = Math.sin(mix * Math.PI * 0.5);
          current.connect(dry);
          dry.connect(sum);
          current.connect(preGain);
          preGain.connect(shaper);
          shaper.connect(tone);
          tone.connect(postTrim);
          postTrim.connect(wet);
          wet.connect(sum);
          current = sum;
        } else if (def.dspKind === "delay") {
          const delaySec = Math.min(0.95, Math.max(0.03, (Number(mod.params.time ?? 260) || 260) / 1000));
          const fbVal = Math.min(0.84, Math.max(0, (Number(mod.params.feedback ?? 35) || 35) / 100));
          const mix = Math.min(1, Math.max(0, (Number(mod.params.mix ?? 25) || 25) / 100));
          const toneHz = Math.max(300, Math.min(16000, Number(mod.params.tone ?? 4200) || 4200));

          const sum = ctx.createGain();
          const dry = ctx.createGain();
          dry.gain.value = Math.max(0.35, 1 - mix * 0.5);
          current.connect(dry);
          dry.connect(sum);

          if (def.id === "ping-pong-delay") {
            // True stereo L/R bouncing ping-pong delay with feedback
            const delayL = ctx.createDelay(1.2);
            const delayR = ctx.createDelay(1.2);
            delayL.delayTime.value = delaySec;
            delayR.delayTime.value = delaySec;

            const toneL = ctx.createBiquadFilter();
            toneL.type = "lowpass";
            toneL.frequency.value = toneHz;
            const toneR = ctx.createBiquadFilter();
            toneR.type = "lowpass";
            toneR.frequency.value = toneHz;

            const fbL = ctx.createGain();
            const fbR = ctx.createGain();
            fbL.gain.value = fbVal;
            fbR.gain.value = fbVal;

            const panL = ctx.createStereoPanner();
            panL.pan.value = -0.82;
            const panR = ctx.createStereoPanner();
            panR.pan.value = 0.82;

            const wet = ctx.createGain();
            wet.gain.value = mix * 0.9;

            current.connect(delayL);
            delayL.connect(toneL);
            toneL.connect(panL);
            panL.connect(wet);
            toneL.connect(fbL);
            fbL.connect(delayR);

            delayR.connect(toneR);
            toneR.connect(panR);
            panR.connect(wet);
            toneR.connect(fbR);
            fbR.connect(delayL);

            wet.connect(sum);
          } else {
            // Repeating feedback delay with HP + LP echo loop
            const delay = ctx.createDelay(1.2);
            delay.delayTime.value = delaySec;

            if (def.id === "tape-delay") {
              // Subtle analog tape wow/flutter
              const wow = ctx.createOscillator();
              wow.type = "sine";
              wow.frequency.value = 0.7;
              const wowDepth = ctx.createGain();
              wowDepth.gain.value = 0.0025;
              wow.connect(wowDepth);
              wowDepth.connect(delay.delayTime);
              registerLfo(wow);
            }

            const hp = ctx.createBiquadFilter();
            hp.type = "highpass";
            hp.frequency.value = def.id === "filter-echo" ? 380 : 180;

            const lp = ctx.createBiquadFilter();
            lp.type = def.id === "filter-echo" ? "bandpass" : "lowpass";
            lp.frequency.value = toneHz;
            if (def.id === "filter-echo") lp.Q.value = 1.4;

            const fb = ctx.createGain();
            fb.gain.value = fbVal;

            const wet = ctx.createGain();
            wet.gain.value = mix * 0.95;

            current.connect(delay);
            delay.connect(hp);
            hp.connect(lp);
            lp.connect(wet);
            wet.connect(sum);

            if (fbVal > 0.01) {
              lp.connect(fb);
              fb.connect(delay);
            }
          }
          current = sum;
        } else if (def.dspKind === "reverb") {
          const revStyle: "studio" | "space" | "spring" | "ambience" | "hall" | "shimmer" =
            def.id === "space-maker"
              ? "space"
              : def.id === "spring-reverb"
                ? "spring"
                : def.id === "ambience"
                  ? "ambience"
                  : def.id === "hall-reverb"
                    ? "hall"
                    : def.id === "shimmer-verb"
                      ? "shimmer"
                      : "studio";
          const hpSend = ctx.createBiquadFilter();
          hpSend.type = "highpass";
          hpSend.frequency.value = revStyle === "spring" ? 280 : 180;

          const conv = ctx.createConvolver();
          conv.buffer = this.getReverbImpulse(
            ctx,
            Math.max(0.25, Math.min(6, Number(mod.params.size ?? 1.6) || 1.6)),
            revStyle,
          );
          const tone = ctx.createBiquadFilter();
          tone.type = "lowpass";
          tone.frequency.value = Math.max(400, Math.min(16000, Number(mod.params.tone ?? 5800) || 5800));

          const mix = Math.min(1, Math.max(0, (Number(mod.params.mix ?? 24) || 24) / 100));
          const dry = ctx.createGain();
          const wet = ctx.createGain();
          const sum = ctx.createGain();
          dry.gain.value = Math.cos(mix * Math.PI * 0.5);
          wet.gain.value = Math.sin(mix * Math.PI * 0.5) * 1.15;

          current.connect(dry);
          dry.connect(sum);
          current.connect(hpSend);
          hpSend.connect(conv);
          conv.connect(tone);
          tone.connect(wet);
          wet.connect(sum);
          current = sum;
        } else if (def.dspKind === "exciter") {
          // Real harmonic exciter: isolate high band -> soft-clip harmonics -> blend air
          const hp = ctx.createBiquadFilter();
          hp.type = "highpass";
          hp.frequency.value = Math.max(1500, Math.min(14000, Number(mod.params.freq ?? 5500) || 5500));
          const shaper = ctx.createWaveShaper();
          shaper.curve = this.makeDriveCurve(32, "tube");
          const amount = Math.max(0, Math.min(1, (Number(mod.params.amount ?? 35) || 35) / 100));
          const wet = ctx.createGain();
          wet.gain.value = amount * 0.55;
          const sum = ctx.createGain();
          current.connect(sum);
          current.connect(hp);
          hp.connect(shaper);
          shaper.connect(wet);
          wet.connect(sum);
          current = sum;
        } else if (def.dspKind === "gain") {
          const g = ctx.createGain();
          g.gain.value = Math.max(0.05, Math.min(2.5, Math.pow(10, (Number(mod.params.gainDb ?? 0) || 0) / 20)));
          current.connect(g);
          current = g;
        } else if (def.dspKind === "chorus") {
          // Real LFO-modulated stereo chorus / vibrato
          const rate = Math.max(0.1, Math.min(10, Number(mod.params.rate ?? 1.4) || 1.4));
          const depthPct = Math.max(0, Math.min(1, (Number(mod.params.depth ?? 45) || 45) / 100));
          const mix = Math.max(0, Math.min(1, (Number(mod.params.mix ?? 35) || 35) / 100));
          const isVibrato = def.id === "vibrato";

          const delayL = ctx.createDelay(0.1);
          const delayR = ctx.createDelay(0.1);
          delayL.delayTime.value = isVibrato ? 0.008 : 0.018;
          delayR.delayTime.value = isVibrato ? 0.008 : 0.023;

          const lfo = ctx.createOscillator();
          lfo.type = "sine";
          lfo.frequency.value = rate;
          const depthL = ctx.createGain();
          const depthR = ctx.createGain();
          const modSec = depthPct * (isVibrato ? 0.0045 : 0.006);
          depthL.gain.value = modSec;
          depthR.gain.value = -modSec;
          lfo.connect(depthL);
          lfo.connect(depthR);
          depthL.connect(delayL.delayTime);
          depthR.connect(delayR.delayTime);
          registerLfo(lfo);

          const panL = ctx.createStereoPanner();
          panL.pan.value = -0.65;
          const panR = ctx.createStereoPanner();
          panR.pan.value = 0.65;

          const dry = ctx.createGain();
          const wet = ctx.createGain();
          const sum = ctx.createGain();
          dry.gain.value = isVibrato ? 1 - mix : Math.cos(mix * Math.PI * 0.5);
          wet.gain.value = isVibrato ? mix : Math.sin(mix * Math.PI * 0.5) * 0.78;

          current.connect(dry);
          dry.connect(sum);
          current.connect(delayL);
          current.connect(delayR);
          delayL.connect(panL);
          delayR.connect(panR);
          panL.connect(wet);
          panR.connect(wet);
          wet.connect(sum);
          current = sum;
        } else if (def.dspKind === "phaser") {
          const rate = Math.max(0.08, Math.min(8, Number(mod.params.rate ?? 0.8) || 0.8));
          const depthPct = Math.max(0, Math.min(1, (Number(mod.params.depth ?? 60) || 60) / 100));

          if (def.id === "flanger") {
            // Classic jet-plane flanger: 1-7ms modulated delay + metallic feedback
            const delay = ctx.createDelay(0.05);
            delay.delayTime.value = 0.004;
            const lfo = ctx.createOscillator();
            lfo.type = "triangle";
            lfo.frequency.value = rate;
            const lfoGain = ctx.createGain();
            lfoGain.gain.value = 0.0028 * depthPct;
            lfo.connect(lfoGain);
            lfoGain.connect(delay.delayTime);
            registerLfo(lfo);

            const fb = ctx.createGain();
            fb.gain.value = Math.min(0.75, 0.25 + depthPct * 0.5);
            const wet = ctx.createGain();
            wet.gain.value = 0.65;
            const sum = ctx.createGain();
            current.connect(sum);
            current.connect(delay);
            delay.connect(fb);
            fb.connect(delay);
            delay.connect(wet);
            wet.connect(sum);
            current = sum;
          } else {
            // 4-stage cascaded allpass phaser swept by LFO
            const lfo = ctx.createOscillator();
            lfo.type = "sine";
            lfo.frequency.value = rate;
            const lfoGain = ctx.createGain();
            lfoGain.gain.value = 900 * depthPct;
            lfo.connect(lfoGain);
            registerLfo(lfo);

            const stages = [450, 900, 1600, 2800].map((baseHz) => {
              const ap = ctx.createBiquadFilter();
              ap.type = "allpass";
              ap.frequency.value = baseHz;
              ap.Q.value = 1.6;
              lfoGain.connect(ap.frequency);
              return ap;
            });
            current.connect(stages[0]);
            for (let s = 0; s < stages.length - 1; s++) {
              stages[s].connect(stages[s + 1]);
            }
            const wet = ctx.createGain();
            wet.gain.value = 0.72;
            const sum = ctx.createGain();
            current.connect(sum);
            stages[stages.length - 1].connect(wet);
            wet.connect(sum);
            current = sum;
          }
        } else if (def.dspKind === "tremolo") {
          const rate = Math.max(0.5, Math.min(240, Number(mod.params.rate ?? 5) || 5));
          const depthPct = Math.max(0, Math.min(1, (Number(mod.params.depth ?? 55) || 55) / 100));
          if (def.id === "ring-mod") {
            // Metallic carrier ring modulator
            const ring = ctx.createGain();
            ring.gain.value = 0;
            const carrier = ctx.createOscillator();
            carrier.type = "sine";
            carrier.frequency.value = rate;
            carrier.connect(ring.gain);
            registerLfo(carrier);

            const dry = ctx.createGain();
            const wet = ctx.createGain();
            const sum = ctx.createGain();
            dry.gain.value = 1 - depthPct * 0.8;
            wet.gain.value = depthPct;
            current.connect(dry);
            dry.connect(sum);
            current.connect(ring);
            ring.connect(wet);
            wet.connect(sum);
            current = sum;
          } else {
            // Classic amp tremolo amplitude LFO
            const trem = ctx.createGain();
            trem.gain.value = 1 - depthPct * 0.45;
            const lfo = ctx.createOscillator();
            lfo.type = "sine";
            lfo.frequency.value = rate;
            const lfoDepth = ctx.createGain();
            lfoDepth.gain.value = depthPct * 0.45;
            lfo.connect(lfoDepth);
            lfoDepth.connect(trem.gain);
            registerLfo(lfo);
            current.connect(trem);
            current = trem;
          }
        } else if (def.dspKind === "autopan") {
          const rate = Math.max(0.1, Math.min(10, Number(mod.params.rate ?? 1.5) || 1.5));
          const depthPct = Math.max(0, Math.min(1, (Number(mod.params.depth ?? 70) || 70) / 100));
          const panner = ctx.createStereoPanner();
          panner.pan.value = 0;
          const lfo = ctx.createOscillator();
          lfo.type = "sine";
          lfo.frequency.value = rate;
          const lfoDepth = ctx.createGain();
          lfoDepth.gain.value = depthPct * 0.92;
          lfo.connect(lfoDepth);
          lfoDepth.connect(panner.pan);
          registerLfo(lfo);
          current.connect(panner);
          current = panner;
        } else if (def.dspKind === "widener") {
          // True Haas stereo widener: dry Left + 12ms delayed Right
          const width = Math.max(0, Math.min(1, (Number(mod.params.width ?? 48) || 48) / 100));
          const panL = ctx.createStereoPanner();
          panL.pan.value = -0.6 * width;
          const delayR = ctx.createDelay(0.05);
          delayR.delayTime.value = 0.008 + width * 0.011;
          const panR = ctx.createStereoPanner();
          panR.pan.value = 0.65 * width;
          const rightGain = ctx.createGain();
          rightGain.gain.value = 0.72 + width * 0.25;
          const sum = ctx.createGain();
          current.connect(panL);
          panL.connect(sum);
          current.connect(delayR);
          delayR.connect(rightGain);
          rightGain.connect(panR);
          panR.connect(sum);
          current = sum;
        }
      } catch {
        // Never allow a single FX parameter error to silence audio playback
      }
    }

    current.connect(destination);
  }

  public triggerInstrumentNote(
    midi: number,
    voice: VirtualInstrumentPatch["engineVoice"],
    volume = 0.75,
    pan = 0,
    fxChain?: FxModuleInstance[],
    autoPitch?: AutoPitchSettings,
    durationSec?: number,
    timing?: number | { ctx: OfflineAudioContext; when: number },
  ): void {
    const offline = typeof timing === "object" ? timing : undefined;
    const ctx = offline?.ctx ?? this.ensureContext();
    const destination = offline?.ctx.destination ?? this.lowShelf;
    if (!ctx || !destination || volume <= 0) return;
    const now = typeof timing === "number" ? timing : offline?.when ?? ctx.currentTime;

    // Optional AutoPitch harmony intervals
    const intervals =
      autoPitch?.enabled && autoPitch.mode === "Duet"
        ? [0, 12]
        : autoPitch?.enabled && autoPitch.mode === "Big Harmony"
          ? [0, 4, 7]
          : [0];

    const voiceOut = ctx.createGain();
    voiceOut.gain.value = 1 / Math.sqrt(intervals.length);
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));
    voiceOut.connect(panner);
    this.connectThroughFxChain(ctx, panner, destination, fxChain, now - ctx.currentTime + (durationSec ?? 1));

    for (const semitoneOffset of intervals) {
      const freq = midiToHz(midi + semitoneOffset);
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();

      let attack = 0.008;
      let dur = 0.32;
      let cutoff = 2800;

      switch (voice) {
        case "piano":
          osc1.type = "triangle";
          osc2.type = "sine";
          osc2.frequency.setValueAtTime(freq * 2, now);
          cutoff = 4200;
          dur = 0.42;
          break;
        case "rhodes":
          osc1.type = "sine";
          osc2.type = "triangle";
          osc2.frequency.setValueAtTime(freq * 3, now);
          cutoff = 2400;
          dur = 0.48;
          break;
        case "organ":
          osc1.type = "sawtooth";
          osc2.type = "sine";
          osc2.frequency.setValueAtTime(freq * 2, now);
          cutoff = 1900;
          dur = 0.45;
          break;
        case "bell":
          osc1.type = "sine";
          osc2.type = "triangle";
          osc2.frequency.setValueAtTime(freq * 2.756, now);
          cutoff = 6500;
          dur = 0.52;
          break;
        case "pluck":
          osc1.type = "sawtooth";
          osc2.type = "triangle";
          osc2.frequency.setValueAtTime(freq * 1.003, now);
          cutoff = 3600;
          dur = 0.18;
          break;
        case "bass808":
          osc1.type = "sine";
          osc2.type = "triangle";
          osc1.frequency.setValueAtTime(freq * 1.4, now);
          osc1.frequency.exponentialRampToValueAtTime(freq, now + 0.055);
          osc2.frequency.setValueAtTime(freq * 0.5, now);
          cutoff = 420;
          dur = 0.52;
          break;
        case "subBass":
          osc1.type = "sawtooth";
          osc2.type = "sine";
          osc2.frequency.setValueAtTime(freq * 0.5, now);
          cutoff = 520;
          dur = 0.34;
          break;
        case "guitar":
          osc1.type = "sawtooth";
          osc2.type = "triangle";
          osc2.frequency.setValueAtTime(freq * 1.002, now);
          cutoff = 2600;
          dur = 0.36;
          break;
        case "strings":
        case "pad":
          osc1.type = "sawtooth";
          osc2.type = "triangle";
          osc2.frequency.setValueAtTime(freq * 1.006, now);
          attack = 0.06;
          cutoff = 1500;
          dur = 0.56;
          break;
        case "brass":
          osc1.type = "sawtooth";
          osc2.type = "sawtooth";
          osc2.frequency.setValueAtTime(freq * 1.004, now);
          attack = 0.025;
          cutoff = 2400;
          dur = 0.36;
          break;
        default:
          osc1.type = autoPitch?.enabled && autoPitch.mode === "Robot" ? "square" : "sawtooth";
          osc2.type = "triangle";
          osc2.frequency.setValueAtTime(freq * 1.005, now);
          cutoff = 3100;
          break;
      }

      dur = Math.max(0.01, durationSec ?? dur);
      attack = Math.min(attack, dur * 0.5);
      if (voice !== "bass808") {
        osc1.frequency.setValueAtTime(freq, now);
      }

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(cutoff, now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(140, cutoff * 0.42), now + dur);

      const level = Math.max(0.001, Math.min(0.85, volume * 0.34));
      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(level, now + attack);
      env.gain.exponentialRampToValueAtTime(0.001, now + dur);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(env);
      env.connect(voiceOut);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + dur + 0.04);
      osc2.stop(now + dur + 0.04);
    }

    if (offline) return;
    this.activeNodesCount += 1;
    window.setTimeout(() => {
      try {
        panner.disconnect();
      } catch {
        // ignore
      }
      this.activeNodesCount = Math.max(0, this.activeNodesCount - 1);
    }, Math.ceil((now - ctx.currentTime + (durationSec ?? 0.56)) * 1000) + 500);
  }

  public triggerSamplerPad(
    padIndex: number,
    options: { pitchSemitones?: number; gain?: number; customBuffer?: AudioBuffer | null; fxChain?: FxModuleInstance[] },
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.lowShelf) return;
    const now = ctx.currentTime;
    const gainNode = ctx.createGain();
    gainNode.gain.value = Math.max(0.05, Math.min(1.2, options.gain ?? 0.85));
    this.connectThroughFxChain(ctx, gainNode, this.lowShelf, options.fxChain);

    if (options.customBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = options.customBuffer;
      src.playbackRate.value = Math.pow(2, (options.pitchSemitones ?? 0) / 12);
      src.connect(gainNode);
      src.start(now);
      return;
    }

    const pitchMult = Math.pow(2, (options.pitchSemitones ?? 0) / 12);
    const padVoices: InstrumentType[] = [
      "kick", "snare", "hihat", "clap",
      "openhat", "perc", "bass", "synth",
      "pad", "kick", "snare", "synth",
      "bass", "perc", "pad", "hihat",
    ];
    const baseMidi = [48, 50, 52, 55, 57, 60, 62, 64, 67, 69, 71, 72, 43, 45, 59, 74][padIndex % 16];
    if (padIndex < 6) {
      this.scheduleVoiceOnContext(ctx, gainNode, this.noiseBuffer, padVoices[padIndex], padIndex, now, 0.9, false, 0);
    } else {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = padIndex % 3 === 0 ? "triangle" : padIndex % 2 === 0 ? "sawtooth" : "sine";
      osc.frequency.setValueAtTime(midiToHz(baseMidi) * pitchMult, now);
      env.gain.setValueAtTime(0.45, now);
      env.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(env);
      env.connect(gainNode);
      osc.start(now);
      osc.stop(now + 0.36);
    }
  }

  private auditionVocalBuffer: AudioBuffer | null = null;

  private getAuditionVocalBuffer(ctx: AudioContext): AudioBuffer {
    if (this.auditionVocalBuffer && this.auditionVocalBuffer.sampleRate === ctx.sampleRate) {
      return this.auditionVocalBuffer;
    }
    // Synthesize a realistic 2.2s singing vocal phrase ("aaah-oooh-eeeh") with natural pitch drift
    // so clicking Audition demonstrates AutoPitch snapping & every category's vocal DSP unmistakably
    const sr = ctx.sampleRate;
    const dur = 2.2;
    const len = Math.floor(sr * dur);
    const buf = ctx.createBuffer(1, len, sr);
    const out = buf.getChannelData(0);

    // Slightly off-pitch sung melody (Hz) so AutoPitch quantization is immediately audible
    const notes = [
      { t0: 0.0, t1: 0.52, hzStart: 252, hzEnd: 268 }, // drifts around C4 (261.6Hz)
      { t0: 0.54, t1: 1.06, hzStart: 302, hzEnd: 319 }, // drifts around D#4 (311.1Hz)
      { t0: 1.08, t1: 1.62, hzStart: 382, hzEnd: 402 }, // drifts around G4 (392.0Hz)
      { t0: 1.64, t1: 2.18, hzStart: 340, hzEnd: 355 }, // drifts around F4 (349.2Hz)
    ];

    let phase = 0;
    // Simple 2-pole resonant formant filters (F1=720Hz, F2=1280Hz — "ah" vowel)
    let y1a = 0, y2a = 0, y1b = 0, y2b = 0;
    const r1 = Math.exp((-Math.PI * 90) / sr);
    const c1 = 2 * r1 * Math.cos((2 * Math.PI * 720) / sr);
    const r2 = Math.exp((-Math.PI * 130) / sr);
    const c2 = 2 * r2 * Math.cos((2 * Math.PI * 1280) / sr);

    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const seg = notes.find((n) => t >= n.t0 && t < n.t1);
      if (!seg) {
        out[i] = 0;
        continue;
      }
      const u = (t - seg.t0) / (seg.t1 - seg.t0);
      const env = Math.sin(Math.min(1, u * 10) * (Math.PI / 2)) * Math.sin(Math.min(1, (1 - u) * 8) * (Math.PI / 2));
      const vib = Math.sin(2 * Math.PI * 5.2 * t) * 4.5;
      const hz = seg.hzStart + (seg.hzEnd - seg.hzStart) * u + vib;

      phase += hz / sr;
      if (phase >= 1) phase -= 1;
      // Glottal pulse wave (rich vocal harmonics)
      const glottal = (2 * phase - 1) * 0.55 + Math.sin(2 * Math.PI * phase) * 0.45;

      const f1 = glottal * 0.14 + c1 * y1a - r1 * r1 * y2a;
      y2a = y1a;
      y1a = f1;

      const f2 = glottal * 0.09 + c2 * y1b - r2 * r2 * y2b;
      y2b = y1b;
      y1b = f2;

      out[i] = Math.max(-0.9, Math.min(0.9, (f1 * 0.72 + f2 * 0.55) * env * 0.65));
    }

    this.auditionVocalBuffer = buf;
    return buf;
  }

  public triggerAutoPitchDemo(settings: AutoPitchSettings, fxChain?: FxModuleInstance[]): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.stopAllAudioClips();
    const vocalBuf = this.getAuditionVocalBuffer(ctx);
    this.playAudioBufferClip(vocalBuf, 0.85, 0, fxChain, 0, vocalBuf.duration, { ...settings, enabled: true });
  }

  public playReferenceTone(hz: number, durationSec = 0.8): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(hz, now);
    env.gain.setValueAtTime(0.001, now);
    env.gain.linearRampToValueAtTime(0.28, now + 0.04);
    env.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + durationSec + 0.04);
  }

  private activeClipSources: Set<AudioScheduledSourceNode> = new Set();

  public stopAllAudioClips(): void {
    this.activeClipSources.forEach((src) => {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    });
    this.activeClipSources.clear();
    this.trackBuses.forEach((bus) => {
      bus.modulators.forEach((osc) => osc.stop());
      bus.input.disconnect();
      bus.panner.disconnect();
    });
    this.trackBuses.clear();
  }

  private autoPitchCache = new WeakMap<AudioBuffer, Map<string, AudioBuffer>>();

  /**
   * Industry-standard YIN (CMNDF) pitch detector + TD-PSOLA pitch-synchronous overlap-add resynthesis.
   * Preserves vocal formants and exact clip timing while snapping voiced pitch cleanly to the target Key & Scale.
   */
  private getAutoPitchedBuffer(
    ctx: BaseAudioContext,
    buffer: AudioBuffer,
    settings: AutoPitchSettings,
    extraSemitones = 0,
    shiftFormants = false,
  ): AudioBuffer {
    const strength = Math.max(0, Math.min(100, Math.round(settings.strength ?? 65)));
    const effectKey = settings.effectName ?? settings.mode;
    const algo = settings.algorithm ?? "Original";
    const customSig = settings.scale === "Custom" ? (settings.customScaleNotes ?? []).join(",") : "";
    const flex = Math.max(0, Math.min(100, settings.flex ?? 0)) / 100;
    const natural = Math.max(0, Math.min(100, settings.natural ?? 0)) / 100;
    const formant = Math.max(-12, Math.min(12, settings.formant ?? 0));
    extraSemitones += Math.max(-12, Math.min(12, settings.transpose ?? 0));
    const cacheKey = `${flex}:${natural}:${formant}:${settings.key}:${settings.scale}:${customSig}:${settings.mode}:${effectKey}:${algo}:${strength}:${extraSemitones}:${shiftFormants ? 1 : 0}`;
    let perBuf = this.autoPitchCache.get(buffer);
    if (!perBuf) {
      perBuf = new Map<string, AudioBuffer>();
      this.autoPitchCache.set(buffer, perBuf);
    }
    const existing = perBuf.get(cacheKey);
    if (existing) return existing;

    if (buffer.duration > 45) return buffer;

    const keyOffsets: Record<string, number> = {
      C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11,
    };
    const rootPc = keyOffsets[settings.key] ?? 0;
    const allowedPcs =
      settings.scale === "Custom" && settings.customScaleNotes && settings.customScaleNotes.length > 0
        ? new Set(settings.customScaleNotes)
        : new Set(
            (settings.scale === "Major"
              ? [0, 2, 4, 5, 7, 9, 11]
              : settings.scale === "Minor"
                ? [0, 2, 3, 5, 7, 8, 10]
                : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
            ).map((iv) => (rootPc + iv) % 12),
          );

    const sr = buffer.sampleRate;
    const len = buffer.length;
    const outBuf = ctx.createBuffer(buffer.numberOfChannels, len, sr);
    const refData = buffer.getChannelData(0);

    const isRobotLock = effectKey === "Robot" || effectKey === "Amped" || effectKey === "Krafty";
    const hardLock =
      isRobotLock ||
      algo === "Low-Latency" ||
      effectKey === "Modern Rap" ||
      effectKey === "Play Card" ||
      effectKey === "Ultrashift" ||
      effectKey === "Hyper" ||
      effectKey === "Bitz" ||
      effectKey === "Chip";
    const strengthFactor = isRobotLock ? 1 : effectKey === "Natural" ? (strength / 100) * 0.65 : strength / 100;

    // 1. Frame-level YIN (Cumulative Mean Normalized Difference Function) pitch analysis
    const winSize = 1024;
    const halfWin = 512;
    const analysisHop = 256;
    const minTau = Math.max(24, Math.floor(sr / 820));
    const maxTau = Math.min(halfWin - 2, Math.floor(sr / 75));
    const numFrames = Math.max(1, Math.floor((len - winSize) / analysisHop) + 1);

    const detectedPeriods = new Float32Array(numFrames); // 0 = unvoiced
    const targetPeriods = new Float32Array(numFrames);
    const diffBuf = new Float32Array(maxTau + 2);
    const cmndf = new Float32Array(maxTau + 2);

    let prevTargetMidi = -1;

    for (let f = 0; f < numFrames; f++) {
      const start = f * analysisHop;
      let energy = 0;
      for (let i = 0; i < halfWin; i += 2) {
        const s = refData[start + i];
        energy += s * s;
      }
      const rms = Math.sqrt(energy / (halfWin / 2));
      if (rms < 0.003) {
        detectedPeriods[f] = 0;
        targetPeriods[f] = 0;
        prevTargetMidi = -1;
        continue;
      }

      // Compute YIN difference function
      diffBuf[0] = 0;
      cmndf[0] = 1;
      let runningSum = 0;
      let bestTau = -1;
      let bestVal = 1.0;

      for (let tau = 1; tau <= maxTau; tau++) {
        let sum = 0;
        for (let i = 0; i < halfWin; i += 2) {
          const d = refData[start + i] - refData[start + i + tau];
          sum += d * d;
        }
        diffBuf[tau] = sum;
        runningSum += sum;
        const val = runningSum > 1e-9 ? (sum * tau) / runningSum : 1.0;
        cmndf[tau] = val;
        if (tau >= minTau && val < bestVal) {
          bestVal = val;
          bestTau = tau;
        }
      }

      // Pick first local minimum below 0.28 threshold (prevents octave-down errors)
      let chosenTau = -1;
      for (let tau = minTau + 1; tau < maxTau; tau++) {
        if (cmndf[tau] < 0.28 && cmndf[tau] <= cmndf[tau - 1] && cmndf[tau] <= cmndf[tau + 1]) {
          chosenTau = tau;
          break;
        }
      }
      if (chosenTau < 0 && bestVal < 0.42) {
        chosenTau = bestTau;
      }

      if (chosenTau <= 0) {
        detectedPeriods[f] = 0;
        targetPeriods[f] = 0;
        continue;
      }

      // Parabolic interpolation around chosenTau for sub-sample pitch accuracy
      let refinedTau = chosenTau;
      if (chosenTau > minTau && chosenTau < maxTau) {
        const s0 = cmndf[chosenTau - 1];
        const s1 = cmndf[chosenTau];
        const s2 = cmndf[chosenTau + 1];
        const denom = 2 * (2 * s1 - s2 - s0);
        if (Math.abs(denom) > 1e-6) {
          refinedTau = chosenTau + (s2 - s0) / denom;
        }
      }

      const detectedHz = sr / refinedTau;
      const detectedMidi = 69 + 12 * Math.log2(detectedHz / 440);
      let snappedNote = Math.round(detectedMidi);

      if (isRobotLock) {
        // Hard-lock to root or fifth in the selected key
        const candidates = [rootPc, (rootPc + 7) % 12];
        let bestDist = 99;
        for (let cand = Math.floor(detectedMidi) - 6; cand <= Math.ceil(detectedMidi) + 6; cand++) {
          const pc = ((cand % 12) + 12) % 12;
          if (!candidates.includes(pc)) continue;
          const d = Math.abs(cand - detectedMidi);
          if (d < bestDist) {
            bestDist = d;
            snappedNote = cand;
          }
        }
      } else {
        let bestDist = 99;
        for (let cand = Math.floor(detectedMidi) - 4; cand <= Math.ceil(detectedMidi) + 4; cand++) {
          const pc = ((cand % 12) + 12) % 12;
          if (!allowedPcs.has(pc)) continue;
          const d = Math.abs(cand - detectedMidi);
          if (d < bestDist) {
            bestDist = d;
            snappedNote = cand;
          }
        }
      }

      const delta = snappedNote - detectedMidi;
      const bend = Math.sign(delta) * Math.max(0, Math.abs(delta) - flex * 0.5);
      let targetMidi = detectedMidi + bend * strengthFactor + extraSemitones;
      if (prevTargetMidi > 0 && !hardLock) {
        const smooth = (effectKey === "Natural" ? 0.35 : 0.55) * (1 - natural * 0.85);
        targetMidi = prevTargetMidi + (targetMidi - prevTargetMidi) * smooth;
      }
      prevTargetMidi = targetMidi;

      const targetHz = 440 * Math.pow(2, (targetMidi - 69) / 12);
      detectedPeriods[f] = refinedTau;
      targetPeriods[f] = Math.max(minTau * 0.5, Math.min(maxTau * 2.2, sr / targetHz));
    }

    // 2. Find pitch-synchronous marks (exact local waveform peaks) across the buffer
    const marks: number[] = [];
    const markPeriods: number[] = [];
    let pos = 0;
    while (pos < len - 16) {
      const fIdx = Math.min(numFrames - 1, Math.floor(pos / analysisHop));
      const p = detectedPeriods[fIdx];
      if (p <= 0) {
        pos += 128;
        continue;
      }
      const searchR = Math.max(4, Math.floor(p * 0.25));
      const lo = Math.max(0, Math.floor(pos - searchR));
      const hi = Math.min(len - 1, Math.floor(pos + searchR));
      let peakIdx = Math.floor(pos);
      let peakVal = -1e9;
      for (let i = lo; i <= hi; i++) {
        if (refData[i] > peakVal) {
          peakVal = refData[i];
          peakIdx = i;
        }
      }
      marks.push(peakIdx);
      markPeriods.push(p);
      pos = peakIdx + p;
    }

    // 3. TD-PSOLA Resynthesis per channel (100% phase-aligned, formant-preserving, exact duration!)
    for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
      const inp = buffer.getChannelData(ch);
      const out = outBuf.getChannelData(ch);
      const norm = new Float32Array(len);

      // Copy unvoiced regions directly (preserves crisp breaths, "s", "t", "k" consonants!)
      for (let f = 0; f < numFrames; f++) {
        if (detectedPeriods[f] > 0) continue;
        const start = f * analysisHop;
        const end = Math.min(len, start + analysisHop);
        for (let i = start; i < end; i++) {
          out[i] += inp[i] * 0.5;
          norm[i] += 0.5;
        }
      }

      if (marks.length > 0) {
        let mCursor = 0;
        let synthPos = marks[0];

        while (synthPos < len - 16) {
          const fIdx = Math.min(numFrames - 1, Math.floor(synthPos / analysisHop));
          const tPer = targetPeriods[fIdx];
          const dPer = detectedPeriods[fIdx];

          if (tPer <= 0 || dPer <= 0) {
            while (mCursor < marks.length && marks[mCursor] <= synthPos + 64) mCursor++;
            if (mCursor >= marks.length) break;
            synthPos = marks[mCursor];
            continue;
          }

          while (mCursor + 1 < marks.length && Math.abs(marks[mCursor + 1] - synthPos) <= Math.abs(marks[mCursor] - synthPos)) {
            mCursor++;
          }

          const srcCenter = marks[mCursor];
          const srcPeriod = markPeriods[mCursor];
          const allowFormantShift = shiftFormants && algo !== "Formant-Preserving";
          const formantScale = Math.pow(2, formant / 12) * (allowFormantShift ? Math.max(0.55, Math.min(1.85, srcPeriod / tPer)) : 1.0);
          const halfGrain = Math.max(20, Math.round(allowFormantShift ? tPer : srcPeriod));
          const grainLen = halfGrain * 2;
          const dstCenter = Math.round(synthPos);

          for (let i = -halfGrain; i < halfGrain; i++) {
            const dstIdx = dstCenter + i;
            if (dstIdx < 0 || dstIdx >= len) continue;
            const w = 0.5 * (1 + Math.cos((Math.PI * i) / halfGrain));
            const srcPos = srcCenter + i * formantScale;
            const idx0 = Math.floor(srcPos);
            const frac = srcPos - idx0;
            if (idx0 >= 0 && idx0 + 1 < len) {
              const sample = inp[idx0] * (1 - frac) + inp[idx0 + 1] * frac;
              out[dstIdx] += sample * w;
              norm[dstIdx] += w;
            }
          }

          synthPos += tPer;
          if (grainLen <= 0) break;
        }
      }

      for (let i = 0; i < len; i++) {
        out[i] = norm[i] > 1e-4 ? out[i] / norm[i] : 0;
      }
    }

    if (perBuf.size >= 8) {
      const firstKey = perBuf.keys().next().value;
      if (firstKey) perBuf.delete(firstKey);
    }
    perBuf.set(cacheKey, outBuf);
    return outBuf;
  }

  private trackBuses = new Map<string, TrackBus>();
  private monitorStream: MediaStream | null = null;
  private monitorSource: MediaStreamAudioSourceNode | null = null;
  private monitorAnalyser: AnalyserNode | null = null;
  private monitorBus: TrackBus | null = null;
  private monitorSession = 0;

  private getTrackBus(ctx: AudioContext, trackId: string): TrackBus | null {
    if (!this.lowShelf) return null;
    const existing = this.trackBuses.get(trackId);
    if (existing && existing.gain.context === ctx) return existing;
    const gain = ctx.createGain();
    const panner = ctx.createStereoPanner();
    gain.connect(panner);
    panner.connect(this.lowShelf);
    const bus: TrackBus = { input: ctx.createGain(), gain, panner, modulators: [] };
    this.trackBuses.set(trackId, bus);
    return bus;
  }

  private setBusEffects(bus: TrackBus, effects: FxModuleInstance[]): void {
    if (bus.effects === effects || (!effects.length && bus.effects?.length === 0)) return;
    const ctx = bus.input.context;
    bus.input.disconnect();
    const output = ctx.createGain();
    const modulators: OscillatorNode[] = [];
    this.connectThroughFxChain(ctx, bus.input, output, effects, 0, false, modulators);
    output.connect(bus.gain);
    if (bus.output) {
      const previous = bus.output;
      previous.disconnect();
      bus.modulators.forEach((osc) => osc.stop());
    }
    bus.output = output;
    bus.effects = effects;
    bus.modulators = modulators;
  }

  public updateTrackMix(trackId: string, volume: number, pan: number, audible: boolean, fxChain?: FxModuleInstance[]): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const bus = this.trackBuses.get(trackId);
    if (!bus) return;
    const now = ctx.currentTime;
    if (fxChain) this.setBusEffects(bus, fxChain);
    const targetVol = audible ? Math.max(0, Math.min(1.25, volume)) : 0;
    bus.gain.gain.setTargetAtTime(targetVol, now, 0.015);
    bus.panner.pan.setTargetAtTime(Math.max(-1, Math.min(1, pan)), now, 0.015);
  }

  public async startLiveMonitoring(fxChain?: FxModuleInstance[], constraints?: MediaTrackConstraints): Promise<boolean> {
    this.stopLiveMonitoring();
    const session = this.monitorSession;
    const ctx = this.ensureContext();
    if (!ctx || !this.lowShelf || !navigator.mediaDevices?.getUserMedia) return false;
    try {
      if (ctx.state === "suspended") await ctx.resume();
      if (session !== this.monitorSession) return false;
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: constraints ?? { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
      if (session !== this.monitorSession) {
        stream.getTracks().forEach((track) => track.stop());
        return false;
      }
      this.monitorStream = stream;
      this.monitorSource = ctx.createMediaStreamSource(stream);
      this.monitorAnalyser = ctx.createAnalyser();
      this.monitorAnalyser.fftSize = 2048;
      const input = ctx.createGain();
      const gain = ctx.createGain();
      const panner = ctx.createStereoPanner();
      this.monitorBus = { input, gain, panner, modulators: [] };
      this.monitorSource.connect(this.monitorAnalyser).connect(input);
      gain.connect(panner).connect(this.lowShelf);
      this.updateMonitorMix(0.85, 0, fxChain);
      return true;
    } catch {
      if (session === this.monitorSession) this.stopLiveMonitoring();
      return false;
    }
  }

  public getMonitorAnalyser(): AnalyserNode | null {
    return this.monitorAnalyser;
  }

  public updateMonitorMix(volume: number, pan: number, fxChain?: FxModuleInstance[]): void {
    const bus = this.monitorBus;
    if (!bus) return;
    this.setBusEffects(bus, fxChain ?? []);
    const now = bus.input.context.currentTime;
    bus.gain.gain.setTargetAtTime(volume, now, 0.015);
    bus.panner.pan.setTargetAtTime(pan, now, 0.015);
  }

  public stopLiveMonitoring(): void {
    this.monitorSession += 1;
    this.monitorSource?.disconnect();
    this.monitorBus?.modulators.forEach((osc) => osc.stop());
    this.monitorBus?.panner.disconnect();
    this.monitorBus?.input.disconnect();
    this.monitorStream?.getTracks().forEach((t) => t.stop());
    this.monitorStream = null;
    this.monitorSource = null;
    this.monitorAnalyser = null;
    this.monitorBus = null;
  }

  public getMonitorLevel(): number {
    if (!this.monitorAnalyser) return 0;
    const data = new Uint8Array(this.monitorAnalyser.fftSize);
    this.monitorAnalyser.getByteTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      const v = (data[i] - 128) / 128;
      sum += v * v;
    }
    return Math.min(1, Math.sqrt(sum / data.length) * 3.5);
  }

  private offlineNoise = new WeakMap<OfflineAudioContext, AudioBuffer>();

  public renderDrum(
    ctx: OfflineAudioContext,
    instrument: InstrumentType,
    step: number,
    when: number,
    volume: number,
    pan: number,
    fxChain?: FxModuleInstance[],
  ): void {
    let noise = this.offlineNoise.get(ctx);
    if (!noise) {
      noise = this.createNoiseBuffer(ctx);
      this.offlineNoise.set(ctx, noise);
    }
    const input = ctx.createGain();
    this.connectThroughFxChain(ctx, input, ctx.destination, fxChain, when + 1);
    this.scheduleVoiceOnContext(ctx, input, noise, instrument, step, when, volume, false, pan);
  }

  public renderAudioClip(
    ctx: OfflineAudioContext,
    buffer: AudioBuffer,
    track: DawTrack,
    clip: TimelineClip,
    secPerBar: number,
  ): void {
    this.playAudioBufferClip(
      buffer, track.volume, track.pan, track.fxChain, clip.sampleOffsetSec ?? 0,
      clip.lengthBars * secPerBar, track.autoPitch, undefined, clip, clip.startBar * secPerBar, ctx,
    );
  }

  public playAudioBufferClip(
    buffer: AudioBuffer,
    volume = 0.8,
    pan = 0,
    fxChain?: FxModuleInstance[],
    offsetSec = 0,
    durationSec?: number,
    autoPitch?: AutoPitchSettings,
    trackId?: string,
    regionEdits?: {
      gainDb?: number;
      pitchShift?: number;
      playbackRate?: number;
      reversed?: boolean;
      fadeInSec?: number;
      fadeOutSec?: number;
    },
    whenSec?: number,
    offline?: OfflineAudioContext,
  ): AudioBufferSourceNode | null {
    const ctx = offline ?? this.ensureContext();
    const destination = offline?.destination ?? this.lowShelf;
    if (!ctx || !destination) return null;
    if (!offline && ctx.state === "suspended") void ctx.resume();
    const registerSource = (source: AudioScheduledSourceNode) => {
      if (offline) return;
      this.activeClipSources.add(source);
      source.onended = () => this.activeClipSources.delete(source);
    };

    const safeOffset = Math.max(0, offsetSec);
    if (safeOffset >= buffer.duration || (durationSec !== undefined && durationSec <= 0)) return null;
    const safeDur = durationSec !== undefined ? Math.min(buffer.duration - safeOffset, durationSec) : undefined;
    const effectiveDur = safeDur ?? buffer.duration - safeOffset;

    const liveBus = trackId && ctx instanceof AudioContext ? this.getTrackBus(ctx, trackId) : null;
    if (liveBus) {
      liveBus.gain.gain.setValueAtTime(Math.max(0, Math.min(1.25, volume)), ctx.currentTime);
      liveBus.panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), ctx.currentTime);
    }

    const regionGainLin = regionEdits?.gainDb ? Math.pow(10, Math.max(-24, Math.min(18, regionEdits.gainDb)) / 20) : 1;
    const baseGain = (liveBus ? 1.0 : Math.max(0, Math.min(1.25, volume))) * regionGainLin;

    const masterSum = ctx.createGain();
    const startAt = Math.max(ctx.currentTime, whenSec ?? ctx.currentTime);
    const fadeIn = Math.max(0, Math.min(effectiveDur * 0.45, regionEdits?.fadeInSec ?? 0));
    const fadeOut = Math.max(0, Math.min(effectiveDur * 0.45, regionEdits?.fadeOutSec ?? 0));
    if (fadeIn > 0.005) {
      masterSum.gain.setValueAtTime(0.0001, startAt);
      masterSum.gain.linearRampToValueAtTime(baseGain, startAt + fadeIn);
    } else {
      masterSum.gain.setValueAtTime(baseGain, startAt);
    }
    if (fadeOut > 0.005 && effectiveDur > fadeOut) {
      masterSum.gain.setValueAtTime(baseGain, startAt + effectiveDur - fadeOut);
      masterSum.gain.linearRampToValueAtTime(0.0001, startAt + effectiveDur);
    }

    const panner = ctx.createStereoPanner();
    panner.pan.value = liveBus ? 0 : Math.max(-1, Math.min(1, pan));

    const apActive = Boolean(autoPitch?.enabled && (autoPitch.strength > 0 || autoPitch.transpose || autoPitch.formant));
    const apStrength = apActive ? Math.max(0, Math.min(1, (autoPitch?.strength ?? 65) / 100)) : 0;
    const harmScale = Math.max(0, Math.min(1.4, ((autoPitch?.harmonyMix ?? 65) / 65)));
    const fxName = autoPitch?.effectName ?? autoPitch?.mode ?? "Classic";

    // Exact lead-voice shifts (Chip = +7 st helium, Gorgon = -12 st deep octave)
    const leadShift = !apActive ? 0 : fxName === "Chip" ? 7 : fxName === "Gorgon" ? -12 : 0;
    const shiftFormants = fxName === "Chip";

    // Apply real scale-aware YIN + TD-PSOLA pitch correction when AutoPitch is enabled
    let playBuf = buffer;
    if (apActive && autoPitch) {
      try {
        playBuf = this.getAutoPitchedBuffer(ctx, buffer, autoPitch, leadShift, shiftFormants);
      } catch {
        playBuf = buffer;
      }
    }

    // Apply real Reverse Region DSP when enabled
    if (regionEdits?.reversed) {
      const rev = ctx.createBuffer(playBuf.numberOfChannels, playBuf.length, playBuf.sampleRate);
      for (let ch = 0; ch < playBuf.numberOfChannels; ch++) {
        const srcCh = playBuf.getChannelData(ch);
        const dstCh = rev.getChannelData(ch);
        for (let i = 0, j = srcCh.length - 1; i < srcCh.length; i++, j--) {
          dstCh[i] = srcCh[j];
        }
      }
      playBuf = rev;
    }

    const src = ctx.createBufferSource();
    src.buffer = playBuf;
    const speedFactor = Math.max(0.5, Math.min(2, regionEdits?.playbackRate ?? 1));
    const pitchFactor = Math.pow(2, Math.max(-12, Math.min(12, regionEdits?.pitchShift ?? 0)) / 12);
    const combinedRate = Math.max(0.25, Math.min(4, speedFactor * pitchFactor));
    if (Math.abs(combinedRate - 1) > 0.001) {
      src.playbackRate.value = combinedRate;
    }

    let routed = false;
    if (apActive && autoPitch) {
      try {
        const thirdUp = autoPitch.scale === "Major" ? 4 : 3;
        const thirdDown = autoPitch.scale === "Major" ? -3 : -4;
        const keyMap: Record<string, number> = {
          C: 130.81, "C#": 138.59, D: 146.83, "D#": 155.56, E: 164.81, F: 174.61,
          "F#": 185.0, G: 196.0, "G#": 207.65, A: 220.0, "A#": 233.08, B: 246.94,
        };
        const carrierHz = keyMap[autoPitch.key] ?? 130.81;

        // 1. Vocal presence EQ + AutoPitch leveling
        const presence = ctx.createBiquadFilter();
        presence.type = "peaking";
        presence.frequency.value = fxName === "Natural" ? 6500 : fxName === "Play Card" ? 3800 : 3200;
        presence.Q.value = 1.1;
        presence.gain.value =
          fxName === "Natural"
            ? 2.2 * apStrength
            : fxName === "Play Card" || fxName === "Modern Rap"
              ? 3.0 + apStrength * 3.8
              : 2.0 + apStrength * 2.8;

        const tightComp = ctx.createDynamicsCompressor();
        tightComp.threshold.value = fxName === "Play Card" ? -30 : -24;
        tightComp.ratio.value = Math.min(20, fxName === "Play Card" ? 12 : 4 + apStrength * 8);
        tightComp.attack.value = 0.003;
        tightComp.release.value = 0.075;

        src.connect(presence);
        presence.connect(tightComp);
        let leadOut: AudioNode = tightComp;

        // 2. Exact character DSP for Telephone, Hyper, Bitz, Amped, Krafty, Ocean, Futurescape, Drone
        if (fxName === "Telephone") {
          const bp = ctx.createBiquadFilter();
          bp.type = "bandpass";
          bp.frequency.value = 1450;
          bp.Q.value = 1.8;
          const drive = ctx.createWaveShaper();
          drive.curve = this.makeDriveCurve(26, "overdrive");
          const boost = ctx.createGain();
          boost.gain.value = 1.8;
          leadOut.connect(bp);
          bp.connect(drive);
          drive.connect(boost);
          leadOut = boost;
        } else if (fxName === "Bitz") {
          const crusher = ctx.createWaveShaper();
          crusher.curve = this.makeDriveCurve(5, "bitcrush");
          crusher.oversample = "none";
          const dryG = ctx.createGain();
          const wetG = ctx.createGain();
          const mixG = ctx.createGain();
          dryG.gain.value = 0.32;
          wetG.gain.value = 0.85 * apStrength;
          leadOut.connect(dryG);
          dryG.connect(mixG);
          leadOut.connect(crusher);
          crusher.connect(wetG);
          wetG.connect(mixG);
          leadOut = mixG;
        } else if (fxName === "Hyper" || fxName === "Amped") {
          const sat = ctx.createWaveShaper();
          sat.curve = this.makeDriveCurve(fxName === "Hyper" ? 65 : 42, "overdrive");
          const trim = ctx.createGain();
          trim.gain.value = 0.88;
          leadOut.connect(sat);
          sat.connect(trim);
          leadOut = trim;
        } else if (fxName === "Krafty") {
          // Krafty: Autofilter & Wah LFO modulation
          const wah = ctx.createBiquadFilter();
          wah.type = "bandpass";
          wah.frequency.value = 1350;
          wah.Q.value = 2.6;
          const lfo = ctx.createOscillator();
          lfo.type = "sine";
          lfo.frequency.value = 4.2;
          const lfoG = ctx.createGain();
          lfoG.gain.value = 900 * apStrength;
          lfo.connect(lfoG);
          lfoG.connect(wah.frequency);
          registerSource(lfo);
          lfo.start(startAt);
          lfo.stop(startAt + effectiveDur + 0.05);

          const dryG = ctx.createGain();
          const wetG = ctx.createGain();
          const mixG = ctx.createGain();
          dryG.gain.value = 0.38;
          wetG.gain.value = 1.45;
          leadOut.connect(dryG);
          dryG.connect(mixG);
          leadOut.connect(wah);
          wah.connect(wetG);
          wetG.connect(mixG);
          leadOut = mixG;
        } else if (fxName === "Ocean" || fxName === "Futurescape" || fxName === "Drone") {
          // Lush stereo space / chorus shimmer tail
          const conv = ctx.createConvolver();
          conv.buffer = this.getReverbImpulse(ctx, fxName === "Drone" ? 3.8 : 2.2, fxName === "Drone" ? "shimmer" : "space");
          const dryG = ctx.createGain();
          const wetG = ctx.createGain();
          const mixG = ctx.createGain();
          dryG.gain.value = 0.78;
          wetG.gain.value = (fxName === "Drone" ? 0.65 : 0.42) * apStrength;
          leadOut.connect(dryG);
          dryG.connect(mixG);
          leadOut.connect(conv);
          conv.connect(wetG);
          wetG.connect(mixG);
          leadOut = mixG;
        }

        const isVocoder = fxName === "Robot" || fxName === "Amped";
        if (isVocoder) {
          const ringGain = ctx.createGain();
          ringGain.gain.value = 0;
          const osc = ctx.createOscillator();
          osc.type = "sawtooth";
          osc.frequency.value = fxName === "Amped" ? carrierHz * 1.5 : carrierHz;
          const oscDepth = ctx.createGain();
          oscDepth.gain.value = 0.9;
          osc.connect(oscDepth);
          oscDepth.connect(ringGain.gain);

          const dryMix = ctx.createGain();
          dryMix.gain.value = fxName === "Amped" ? 0.55 : Math.max(0.28, 1 - apStrength * 0.62);
          const wetMix = ctx.createGain();
          wetMix.gain.value = fxName === "Amped" ? 0.45 * apStrength : 0.42 + apStrength * 0.62;

          leadOut.connect(dryMix);
          dryMix.connect(masterSum);
          leadOut.connect(ringGain);
          ringGain.connect(wetMix);
          wetMix.connect(masterSum);

          registerSource(osc);
          osc.start(startAt);
          osc.stop(startAt + effectiveDur + 0.05);
        } else {
          leadOut.connect(masterSum);
        }

        // 3. Exact harmony intervals for all 24 official AutoPitch effects (scaled by Harmony Mix!)
        const harmonyMap: Record<string, Array<{ semitones: number; gain: number; panVal: number }>> = {
          // Essentials
          Duet: [{ semitones: thirdUp, gain: 0.42 * apStrength * harmScale, panVal: 0.35 }],
          "Big Harmony": [
            { semitones: -12, gain: 0.34 * apStrength * harmScale, panVal: -0.6 },
            { semitones: thirdUp, gain: 0.32 * apStrength * harmScale, panVal: 0.6 },
            { semitones: 7, gain: 0.28 * apStrength * harmScale, panVal: 0.0 },
          ],
          Third: [{ semitones: thirdDown, gain: 0.46 * apStrength * harmScale, panVal: 0.25 }],
          // Hip Hop
          "Modern Rap": [{ semitones: -12, gain: 0.42 * apStrength * harmScale, panVal: 0.0 }],
          Stone: [{ semitones: 5, gain: 0.46 * apStrength * harmScale, panVal: 0.3 }],
          Yummy: [{ semitones: -7, gain: 0.48 * apStrength * harmScale, panVal: -0.25 }],
          "Play Card": [
            { semitones: -12, gain: 0.38 * apStrength * harmScale, panVal: -0.45 },
            { semitones: -5, gain: 0.36 * apStrength * harmScale, panVal: 0.45 },
          ],
          Ocean: [{ semitones: thirdDown, gain: 0.44 * apStrength * harmScale, panVal: 0.5 }],
          // Hyperpop
          Simulacrum: [
            { semitones: -12, gain: 0.28 * apStrength * harmScale, panVal: -0.55 },
            { semitones: 7, gain: 0.26 * apStrength * harmScale, panVal: 0.55 },
            { semitones: 12, gain: 0.24 * apStrength * harmScale, panVal: 0.0 },
          ],
          Ultrashift: [
            { semitones: 7, gain: 0.42 * apStrength * harmScale, panVal: 0.6 },
            { semitones: -5, gain: 0.4 * apStrength * harmScale, panVal: -0.6 },
          ],
          Hyper: [{ semitones: thirdUp, gain: 0.44 * apStrength * harmScale, panVal: 0.45 }],
          AppleX: [
            { semitones: thirdDown, gain: 0.42 * apStrength * harmScale, panVal: -0.75 },
            { semitones: thirdDown, gain: 0.42 * apStrength * harmScale, panVal: 0.75 },
          ],
          // Sci-Fi
          Futurescape: [
            { semitones: 5, gain: 0.34 * apStrength * harmScale, panVal: -0.65 },
            { semitones: 12, gain: 0.32 * apStrength * harmScale, panVal: 0.65 },
          ],
          Halo: [
            { semitones: thirdUp, gain: 0.32 * apStrength * harmScale, panVal: -0.55 },
            { semitones: 7, gain: 0.32 * apStrength * harmScale, panVal: 0.55 },
            { semitones: 12, gain: 0.28 * apStrength * harmScale, panVal: 0.0 },
          ],
          Drone: [
            { semitones: -12, gain: 0.5 * apStrength * harmScale, panVal: -0.4 },
            { semitones: 0, gain: 0.3 * apStrength * harmScale, panVal: 0.4 },
          ],
        };

        const harmonySpecs = harmonyMap[fxName] ?? [];
        for (const h of harmonySpecs) {
          if (h.gain <= 0.005) continue;
          const hBuf = this.getAutoPitchedBuffer(ctx, buffer, autoPitch, h.semitones, false);
          const hSrc = ctx.createBufferSource();
          hSrc.buffer = hBuf;
          const hGain = ctx.createGain();
          hGain.gain.value = h.gain;
          const hPan = ctx.createStereoPanner();
          hPan.pan.value = h.panVal;
          hSrc.connect(hGain);
          hGain.connect(hPan);
          hPan.connect(masterSum);
          registerSource(hSrc);
          hSrc.start(startAt, safeOffset, safeDur);
        }

        routed = true;
      } catch {
        routed = false;
      }
    }

    if (!routed) {
      src.connect(masterSum);
    }

    // Handle Pitch Shifter FX module cleanly (duration-preserving shift blended by mix)
    const pitchMod = fxChain?.find((m) => m.enabled && getPluginById(m.pluginId)?.dspKind === "pitch");
    if (pitchMod) {
      const semi = Math.max(-12, Math.min(12, Math.round(Number(pitchMod.params.semitones ?? 0) || 0)));
      const mix = Math.max(0, Math.min(1, (Number(pitchMod.params.mix ?? 50) || 50) / 100));
      if (semi !== 0 && mix > 0.01) {
        try {
          const shiftedBuf = this.getAutoPitchedBuffer(
            ctx,
            playBuf,
            { enabled: true, strength: 0, mode: "Classic", key: "C", scale: "Chromatic" },
            semi,
          );
          const pSrc = ctx.createBufferSource();
          pSrc.buffer = shiftedBuf;
          const pGain = ctx.createGain();
          pGain.gain.value = mix;
          pSrc.connect(pGain);
          pGain.connect(masterSum);
          registerSource(pSrc);
          pSrc.start(startAt, safeOffset, safeDur);
        } catch {
          // ignore pitch shifter error
        }
      }
    }

    masterSum.connect(panner);
    if (liveBus) {
      this.setBusEffects(liveBus, fxChain ?? []);
      panner.connect(liveBus.input);
    } else {
      this.connectThroughFxChain(ctx, panner, destination, fxChain, startAt - ctx.currentTime + effectiveDur, !offline);
    }

    registerSource(src);
    src.start(startAt, safeOffset, safeDur);
    return src;
  }
}

export function detectPitchFromSamples(
  buf: Float32Array,
  sampleRate: number,
): { hz: number; note: string; cents: number } | null {
  let rms = 0;
  for (let i = 0; i < buf.length; i++) rms += buf[i] * buf[i];
  rms = Math.sqrt(rms / buf.length);
  if (rms < 0.012) return null;

  let bestOffset = -1;
  let bestCorrelation = 0;
  const minPeriod = Math.floor(sampleRate / 1000);
  const maxPeriod = Math.floor(sampleRate / 65);
  for (let offset = minPeriod; offset < Math.min(maxPeriod, buf.length / 2); offset++) {
    let corr = 0;
    for (let i = 0; i < buf.length / 2; i++) {
      corr += buf[i] * buf[i + offset];
    }
    if (corr > bestCorrelation) {
      bestCorrelation = corr;
      bestOffset = offset;
    }
  }
  if (bestOffset <= 0) return null;
  const hz = sampleRate / bestOffset;
  if (!Number.isFinite(hz) || hz < 55 || hz > 1200) return null;
  const noteNum = 12 * (Math.log(hz / 440) / Math.log(2)) + 69;
  const nearest = Math.round(noteNum);
  const cents = Math.round((noteNum - nearest) * 100);
  const names = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const note = `${names[((nearest % 12) + 12) % 12]}${Math.floor(nearest / 12) - 1}`;
  return { hz: Number(hz.toFixed(1)), note, cents };
}

function encodeWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length * numChannels * 2;
  const arrayBuffer = new ArrayBuffer(44 + length);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + length, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, length, true);

  let offset = 44;
  for (let i = 0; i < buffer.length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: "audio/wav" });
}

export const yartAudio = new YartAudioEngine();

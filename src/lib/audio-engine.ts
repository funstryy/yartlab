import {
  getPluginById,
  type AutoPitchSettings,
  type FxModuleInstance,
  type VirtualInstrumentPatch,
} from "@/lib/plugins-and-presets";

export type InstrumentType =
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
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.lowShelf) return;
    this.scheduleVoiceOnContext(ctx, this.lowShelf, this.noiseBuffer, instrument, stepIndex, ctx.currentTime, volume, extraDsp, pan);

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

    if (instrument === "kick") {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(148, when);
      osc.frequency.exponentialRampToValueAtTime(42, when + 0.14);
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

    if (instrument === "hihat" || instrument === "openhat") {
      if (noiseBuf) {
        const src = ctx.createBufferSource();
        src.buffer = noiseBuf;
        const hp = ctx.createBiquadFilter();
        hp.type = "highpass";
        hp.frequency.value = instrument === "openhat" ? 5600 : 6800;
        const env = ctx.createGain();
        const dur = instrument === "openhat" ? 0.24 : 0.06;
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
  ): Promise<Blob> {
    const sampleRate = 44100;
    const stepSec = 60 / bpm / 4;
    const totalSec = bars * 16 * stepSec + 0.8;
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

  private getReverbImpulse(ctx: AudioContext, durationSec: number): AudioBuffer {
    const key = durationSec.toFixed(1);
    const cached = this.reverbIrCache.get(key);
    if (cached && cached.sampleRate === ctx.sampleRate) return cached;
    const len = Math.max(1024, Math.floor(ctx.sampleRate * Math.min(4.5, Math.max(0.25, durationSec))));
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const decay = Math.pow(1 - i / len, 2.4);
        data[i] = (Math.random() * 2 - 1) * decay * 0.65;
      }
    }
    this.reverbIrCache.set(key, ir);
    return ir;
  }

  private makeDriveCurve(amount: number): Float32Array<ArrayBuffer> {
    const n = 256;
    const curve = new Float32Array(new ArrayBuffer(n * 4));
    const k = Math.max(1, amount * 0.85);
    for (let i = 0; i < n; i++) {
      const x = (i * 2) / n - 1;
      curve[i] = ((3 + k) * x * 20 * (Math.PI / 180)) / (Math.PI + k * Math.abs(x));
    }
    return curve;
  }

  private connectThroughFxChain(
    ctx: AudioContext,
    input: AudioNode,
    destination: AudioNode,
    fxChain?: FxModuleInstance[],
  ): void {
    if (!fxChain || fxChain.length === 0) {
      input.connect(destination);
      return;
    }

    let current: AudioNode = input;
    for (const mod of fxChain) {
      if (!mod.enabled) continue;
      const def = getPluginById(mod.pluginId);
      if (!def) continue;

      try {
        if (def.dspKind === "eq3" || def.dspKind === "graphicEq") {
          const low = ctx.createBiquadFilter();
          low.type = "lowshelf";
          low.frequency.value = 140;
          low.gain.value = Math.max(-24, Math.min(24, Number(mod.params.low ?? mod.params.b100 ?? 0) || 0));

          const mid = ctx.createBiquadFilter();
          mid.type = "peaking";
          mid.frequency.value = 1400;
          mid.Q.value = 1.0;
          mid.gain.value = Math.max(-24, Math.min(24, Number(mod.params.mid ?? mod.params.b1600 ?? 0) || 0));

          const high = ctx.createBiquadFilter();
          high.type = "highshelf";
          high.frequency.value = 6400;
          high.gain.value = Math.max(-24, Math.min(24, Number(mod.params.high ?? mod.params.b6400 ?? 0) || 0));

          current.connect(low);
          low.connect(mid);
          mid.connect(high);
          current = high;
        } else if (def.dspKind === "compressor" || def.dspKind === "limiter") {
          const comp = ctx.createDynamicsCompressor();
          comp.threshold.value = Math.max(-100, Math.min(0, Number(mod.params.threshold ?? mod.params.ceiling ?? -18) || -18));
          comp.ratio.value = Math.max(1, Math.min(20, def.dspKind === "limiter" ? 18 : Number(mod.params.ratio ?? 4) || 4));
          comp.attack.value = Math.max(0.001, Math.min(1, (Number(mod.params.attack ?? 8) || 8) / 1000));
          comp.release.value = 0.12;
          const makeup = ctx.createGain();
          const boostDb = Math.max(-12, Math.min(18, Number(mod.params.makeup ?? mod.params.drive ?? 0) || 0));
          makeup.gain.value = Math.min(2.2, Math.pow(10, boostDb / 20));
          current.connect(comp);
          comp.connect(makeup);
          current = makeup;
        } else if (def.dspKind === "deesser") {
          const notch = ctx.createBiquadFilter();
          notch.type = "peaking";
          notch.frequency.value = Math.max(1000, Math.min(16000, Number(mod.params.freq ?? 6800) || 6800));
          notch.Q.value = 2.4;
          notch.gain.value = -Math.max(0, Math.min(18, Number(mod.params.reduction ?? 4) || 4));
          current.connect(notch);
          current = notch;
        } else if (def.dspKind === "filter") {
          const f = ctx.createBiquadFilter();
          f.type = "lowpass";
          f.frequency.value = Math.max(80, Math.min(18000, Number(mod.params.freq ?? 2800) || 2800));
          f.Q.value = Math.max(0.1, Math.min(18, Number(mod.params.q ?? 1.4) || 1.4));
          current.connect(f);
          current = f;
        } else if (def.dspKind === "overdrive" || def.dspKind === "bitcrusher" || def.dspKind === "customJs") {
          const shaper = ctx.createWaveShaper();
          const driveVal = Math.max(0, Math.min(100, Number(mod.params.drive ?? mod.params.param1 ?? (18 - (mod.params.bits ?? 8)) * 6) || 20));
          shaper.curve = this.makeDriveCurve(driveVal);
          shaper.oversample = "2x";
          const tone = ctx.createBiquadFilter();
          tone.type = "lowpass";
          tone.frequency.value = Math.max(200, Math.min(18000, Number(mod.params.tone ?? mod.params.param2 ?? 4800) || 4800));
          const mix = Math.min(1, Math.max(0, (Number(mod.params.mix ?? 60) || 60) / 100));
          const wet = ctx.createGain();
          const dry = ctx.createGain();
          const sum = ctx.createGain();
          wet.gain.value = mix;
          dry.gain.value = 1 - mix * 0.65;
          current.connect(dry);
          dry.connect(sum);
          current.connect(shaper);
          shaper.connect(tone);
          tone.connect(wet);
          wet.connect(sum);
          current = sum;
        } else if (def.dspKind === "delay") {
          const delay = ctx.createDelay(1.0);
          delay.delayTime.value = Math.min(0.85, Math.max(0.04, (Number(mod.params.time ?? 260) || 260) / 1000));
          const tone = ctx.createBiquadFilter();
          tone.type = "lowpass";
          tone.frequency.value = Math.max(200, Math.min(18000, Number(mod.params.tone ?? 3800) || 3800));
          const wet = ctx.createGain();
          wet.gain.value = Math.min(0.85, Math.max(0, (Number(mod.params.mix ?? 24) || 24) / 100));
          const sum = ctx.createGain();
          current.connect(sum);
          current.connect(delay);
          delay.connect(tone);
          tone.connect(wet);
          wet.connect(sum);
          current = sum;
        } else if (def.dspKind === "reverb") {
          const conv = ctx.createConvolver();
          conv.buffer = this.getReverbImpulse(ctx, Math.max(0.2, Math.min(6, Number(mod.params.size ?? 1.6) || 1.6)));
          const tone = ctx.createBiquadFilter();
          tone.type = "lowpass";
          tone.frequency.value = Math.max(300, Math.min(18000, Number(mod.params.tone ?? 5800) || 5800));
          const mix = Math.min(0.85, Math.max(0, (Number(mod.params.mix ?? 24) || 24) / 100));
          const wet = ctx.createGain();
          wet.gain.value = mix;
          const sum = ctx.createGain();
          current.connect(sum);
          current.connect(conv);
          conv.connect(tone);
          tone.connect(wet);
          wet.connect(sum);
          current = sum;
        } else if (def.dspKind === "exciter") {
          const shelf = ctx.createBiquadFilter();
          shelf.type = "highshelf";
          shelf.frequency.value = Math.max(1000, Math.min(16000, Number(mod.params.freq ?? 5500) || 5500));
          shelf.gain.value = Math.max(0, Math.min(12, ((Number(mod.params.amount ?? 35) || 35) / 100) * 6));
          current.connect(shelf);
          current = shelf;
        } else if (def.dspKind === "gain") {
          const g = ctx.createGain();
          g.gain.value = Math.max(0.05, Math.min(2.5, Math.pow(10, (Number(mod.params.gainDb ?? 0) || 0) / 20)));
          current.connect(g);
          current = g;
        } else if (def.dspKind === "chorus" || def.dspKind === "phaser" || def.dspKind === "widener") {
          const delay = ctx.createDelay(0.1);
          delay.delayTime.value = def.dspKind === "widener" ? 0.016 : 0.022;
          const wet = ctx.createGain();
          wet.gain.value = Math.min(0.65, Math.max(0, ((Number(mod.params.mix ?? mod.params.width ?? 35) || 35) / 100) * 0.65));
          const sum = ctx.createGain();
          current.connect(sum);
          current.connect(delay);
          delay.connect(wet);
          wet.connect(sum);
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
    durationSec = 0.32,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.lowShelf) return;
    const now = ctx.currentTime;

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
    this.connectThroughFxChain(ctx, panner, this.lowShelf, fxChain);

    for (const semitoneOffset of intervals) {
      const freq = midiToHz(midi + semitoneOffset);
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();

      let attack = 0.008;
      let dur = durationSec;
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

    this.activeNodesCount += 1;
    window.setTimeout(() => {
      try {
        panner.disconnect();
      } catch {
        // ignore
      }
      this.activeNodesCount = Math.max(0, this.activeNodesCount - 1);
    }, Math.ceil(durationSec * 1000) + 500);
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

  public triggerAutoPitchDemo(settings: AutoPitchSettings, fxChain?: FxModuleInstance[]): void {
    const keyOffsets: Record<string, number> = {
      C: 0, "C#": 1, D: 2, "D#": 3, E: 4, F: 5, "F#": 6, G: 7, "G#": 8, A: 9, "A#": 10, B: 11,
    };
    const root = 60 + (keyOffsets[settings.key] ?? 0);
    const phrase = settings.scale === "Major" ? [0, 4, 7, 9, 7] : [0, 3, 7, 10, 7];
    phrase.forEach((semi, idx) => {
      window.setTimeout(() => {
        this.triggerInstrumentNote(
          root + semi,
          settings.mode === "Robot" ? "synthLead" : "rhodes",
          0.72,
          0,
          fxChain,
          { ...settings, enabled: true },
          0.22,
        );
      }, idx * 170);
    });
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
  }

  public playAudioBufferClip(
    buffer: AudioBuffer,
    volume = 0.8,
    pan = 0,
    fxChain?: FxModuleInstance[],
    offsetSec = 0,
    durationSec?: number,
    autoPitch?: AutoPitchSettings,
  ): AudioBufferSourceNode | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.lowShelf) return null;
    if (ctx.state === "suspended") {
      void ctx.resume();
    }

    const safeOffset = Math.max(0, Math.min(buffer.duration - 0.02, offsetSec));
    if (safeOffset >= buffer.duration - 0.01) return null;
    const safeDur = durationSec !== undefined ? Math.max(0.05, Math.min(buffer.duration - safeOffset, durationSec)) : undefined;

    const masterSum = ctx.createGain();
    masterSum.gain.value = Math.max(0, Math.min(1.25, volume));
    const panner = ctx.createStereoPanner();
    panner.pan.value = Math.max(-1, Math.min(1, pan));

    // Primary dry/lead vocal source (always audible!)
    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const apActive = Boolean(autoPitch?.enabled && (autoPitch.strength ?? 0) > 0);
    const apStrength = apActive ? Math.max(0, Math.min(1, (autoPitch?.strength ?? 65) / 100)) : 0;

    let routed = false;
    if (apActive && autoPitch) {
      try {
        // Vocal presence & tight auto-leveling polish
        const presence = ctx.createBiquadFilter();
        presence.type = "peaking";
        presence.frequency.value = 3200;
        presence.Q.value = 1.2;
        presence.gain.value = 2.5 + apStrength * 3.5;

        const tightComp = ctx.createDynamicsCompressor();
        tightComp.threshold.value = -24;
        tightComp.ratio.value = Math.min(20, 4 + apStrength * 8);
        tightComp.attack.value = 0.004;
        tightComp.release.value = 0.08;

        src.connect(presence);
        presence.connect(tightComp);

        if (autoPitch.mode === "Robot") {
          // Audible ring-modulator vocoder effect mixed with lead vocal
          const keyMap: Record<string, number> = {
            C: 130.81, "C#": 138.59, D: 146.83, "D#": 155.56, E: 164.81, F: 174.61,
            "F#": 185.0, G: 196.0, "G#": 207.65, A: 220.0, "A#": 233.08, B: 246.94,
          };
          const carrierHz = keyMap[autoPitch.key] ?? 130.81;
          const ringGain = ctx.createGain();
          ringGain.gain.value = 0;
          const osc = ctx.createOscillator();
          osc.type = "sawtooth";
          osc.frequency.value = carrierHz;
          const oscDepth = ctx.createGain();
          oscDepth.gain.value = 0.85;
          osc.connect(oscDepth);
          oscDepth.connect(ringGain.gain);

          const dryMix = ctx.createGain();
          dryMix.gain.value = Math.max(0.28, 1 - apStrength * 0.62);
          const wetMix = ctx.createGain();
          wetMix.gain.value = 0.35 + apStrength * 0.65;

          tightComp.connect(dryMix);
          dryMix.connect(masterSum);
          tightComp.connect(ringGain);
          ringGain.connect(wetMix);
          wetMix.connect(masterSum);

          this.activeClipSources.add(osc);
          osc.onended = () => this.activeClipSources.delete(osc);
          osc.start(ctx.currentTime);
          osc.stop(ctx.currentTime + (safeDur ?? buffer.duration - safeOffset) + 0.05);
        } else {
          tightComp.connect(masterSum);

          // Real harmony / doubler voices for Classic, Modern Rap, Duet, and Big Harmony
          const harmonySpecs: Array<{ detuneCents: number; gain: number; panVal: number }> =
            autoPitch.mode === "Big Harmony"
              ? [
                  { detuneCents: -1200, gain: 0.28 * apStrength, panVal: -0.55 },
                  { detuneCents: 700, gain: 0.26 * apStrength, panVal: 0.55 },
                  { detuneCents: 1200, gain: 0.18 * apStrength, panVal: 0.0 },
                ]
              : autoPitch.mode === "Duet"
                ? [{ detuneCents: 1200, gain: 0.34 * apStrength, panVal: 0.35 }]
                : autoPitch.mode === "Modern Rap"
                  ? [
                      { detuneCents: -1200, gain: 0.24 * apStrength, panVal: -0.2 },
                      { detuneCents: 14, gain: 0.24 * apStrength, panVal: 0.25 },
                    ]
                  : [
                      { detuneCents: 12, gain: 0.2 * apStrength, panVal: 0.28 },
                      { detuneCents: -12, gain: 0.18 * apStrength, panVal: -0.28 },
                    ];

          for (const h of harmonySpecs) {
            const hSrc = ctx.createBufferSource();
            hSrc.buffer = buffer;
            hSrc.detune.value = h.detuneCents;
            const hGain = ctx.createGain();
            hGain.gain.value = h.gain;
            const hPan = ctx.createStereoPanner();
            hPan.pan.value = h.panVal;
            hSrc.connect(hGain);
            hGain.connect(hPan);
            hPan.connect(masterSum);
            this.activeClipSources.add(hSrc);
            hSrc.onended = () => this.activeClipSources.delete(hSrc);
            hSrc.start(ctx.currentTime, safeOffset, safeDur);
          }
        }
        routed = true;
      } catch {
        routed = false;
      }
    }

    if (!routed) {
      src.connect(masterSum);
    }

    masterSum.connect(panner);
    this.connectThroughFxChain(ctx, panner, this.lowShelf, fxChain);

    this.activeClipSources.add(src);
    src.onended = () => this.activeClipSources.delete(src);
    src.start(ctx.currentTime, safeOffset, safeDur);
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

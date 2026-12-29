"use client";

import React, { useEffect, useRef, useState } from "react";
import { Mic, MicOff, Volume2 } from "lucide-react";
import { detectPitchFromSamples, yartAudio } from "@/lib/audio-engine";

const TUNINGS: Record<string, Array<{ note: string; hz: number }>> = {
  "Guitar Standard": [
    { note: "E2", hz: 82.41 },
    { note: "A2", hz: 110.0 },
    { note: "D3", hz: 146.83 },
    { note: "G3", hz: 196.0 },
    { note: "B3", hz: 246.94 },
    { note: "E4", hz: 329.63 },
  ],
  "Guitar Drop D": [
    { note: "D2", hz: 73.42 },
    { note: "A2", hz: 110.0 },
    { note: "D3", hz: 146.83 },
    { note: "G3", hz: 196.0 },
    { note: "B3", hz: 246.94 },
    { note: "E4", hz: 329.63 },
  ],
  "Bass 4-String": [
    { note: "E1", hz: 41.2 },
    { note: "A1", hz: 55.0 },
    { note: "D2", hz: 73.42 },
    { note: "G2", hz: 98.0 },
  ],
  "Ukulele Standard": [
    { note: "G4", hz: 392.0 },
    { note: "C4", hz: 261.63 },
    { note: "E4", hz: 329.63 },
    { note: "A4", hz: 440.0 },
  ],
};

export function TunerPanel() {
  const [tuningName, setTuningName] = useState<string>("Guitar Standard");
  const [listening, setListening] = useState(false);
  const [detected, setDetected] = useState<{ note: string; hz: number; cents: number } | null>(null);
  const [status, setStatus] = useState<string>("Click Start Mic Tuner or tap a string note to hear reference pitch.");
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number>(0);

  const stopListening = () => {
    window.cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setListening(false);
  };

  useEffect(() => {
    return () => stopListening();
  }, []);

  const toggleMicTuner = async () => {
    if (listening) {
      stopListening();
      setStatus("Tuner stopped.");
      return;
    }
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      setStatus("Microphone input unavailable here — tap any string button below for a studio reference tone.");
      return;
    }
    try {
      const ctx = yartAudio.ensureContext();
      if (!ctx) return;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      setListening(true);
      setStatus("Listening via microphone...");

      const loop = () => {
        analyser.getFloatTimeDomainData(buf);
        const pitch = detectPitchFromSamples(buf, ctx.sampleRate);
        if (pitch) setDetected(pitch);
        rafRef.current = window.requestAnimationFrame(loop);
      };
      rafRef.current = window.requestAnimationFrame(loop);
    } catch {
      setStatus("Microphone permission denied — tap any string below to tune by ear.");
    }
  };

  const cents = detected?.cents ?? 0;
  const inTune = detected !== null && Math.abs(cents) <= 5;
  const clampedCents = Math.max(-50, Math.min(50, cents));

  return (
    <div className="flex h-full flex-col md:flex-row items-center justify-between gap-5 px-3">
      {/* LEFT: CHROMATIC GAUGE */}
      <div className="flex items-center gap-5">
        <div className="w-[240px] rounded-xl border border-[#262a36] bg-[#14161e] p-3.5 text-center space-y-2">
          <div className="flex items-center justify-between text-[10px] font-mono text-[#7c828f]">
            <span>-50¢</span>
            <span className={inTune ? "text-emerald-400 font-bold" : "text-white"}>0¢</span>
            <span>+50¢</span>
          </div>
          <div className="relative h-2.5 rounded-full bg-[#222532] overflow-hidden">
            <div className="absolute left-1/2 top-0 bottom-0 w-[2px] -translate-x-1/2 bg-emerald-400/70" />
            <div
              className={`absolute top-0 bottom-0 w-2.5 rounded-full transition-all ${
                inTune ? "bg-emerald-400" : "bg-[#3b5bff]"
              }`}
              style={{ left: `calc(${50 + clampedCents}% - 5px)` }}
            />
          </div>
          <div className="font-mono text-3xl font-bold text-white leading-none pt-1">
            {detected ? detected.note : "--"}
          </div>
          <div className="font-mono text-[11px] text-[#8e95a3]">
            {detected ? `${detected.hz} Hz · ${cents > 0 ? `+${cents}` : cents}¢` : "440.0 Hz · A4"}
          </div>
        </div>

        <div className="space-y-2">
          <button
            type="button"
            onClick={toggleMicTuner}
            className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold cursor-pointer ${
              listening ? "bg-red-600 text-white" : "bg-[#3b5bff] text-white hover:bg-[#2947e6]"
            }`}
          >
            {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
            {listening ? "Stop Mic Tuner" : "Start Mic Tuner"}
          </button>
          <p className="max-w-[230px] text-[11px] text-[#8e95a3] leading-snug">{status}</p>
        </div>
      </div>

      {/* RIGHT: TUNING PRESETS & REFERENCE TONES */}
      <div className="flex-1 max-w-lg space-y-2.5">
        <div className="flex flex-wrap gap-1.5">
          {Object.keys(TUNINGS).map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => setTuningName(name)}
              className={`rounded-full px-3 py-1 text-[11px] font-medium cursor-pointer ${
                tuningName === name ? "bg-white text-[#111214]" : "bg-[#1c1f28] text-[#9aa0ab] hover:text-white"
              }`}
            >
              {name}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {TUNINGS[tuningName].map((s) => (
            <button
              key={s.note}
              type="button"
              onClick={() => {
                yartAudio.playReferenceTone(s.hz);
                setDetected({ note: s.note, hz: s.hz, cents: 0 });
              }}
              className="flex items-center gap-2 rounded-lg border border-[#2a2e3b] bg-[#161822] px-3.5 py-2 text-xs font-semibold text-white hover:border-[#3b5bff] cursor-pointer"
            >
              <Volume2 className="h-3.5 w-3.5 text-[#3b5bff]" />
              <span>{s.note}</span>
              <span className="font-mono text-[10px] text-[#7c828f]">{s.hz}Hz</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

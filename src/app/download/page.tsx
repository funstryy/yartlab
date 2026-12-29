"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Laptop, Smartphone, Globe, Cpu, CheckCircle2, ArrowRight } from "lucide-react";
import { yartAudio } from "@/lib/audio-engine";

const PLATFORMS = [
  {
    name: "YartStudio Web",
    icon: Globe,
    status: "Live & Free",
    specs: "Multitrack DAW, Piano Roll, Drum Machine, Stem Splitter & WAV export right in Chrome, Safari, Firefox, or Edge.",
    href: "/studio",
    cta: "Launch Web Studio",
  },
  {
    name: "iOS & Android Mobile Web",
    icon: Smartphone,
    status: "Touch Optimized",
    specs: "Responsive touch sequencer, Explore feed, and instant loop auditioning with zero app-store subscriptions.",
    href: "/studio",
    cta: "Open Mobile Studio",
  },
  {
    name: "Desktop Standalone Ready",
    icon: Laptop,
    status: "Open Build",
    specs: "Next.js standalone server + WebMIDI/Audio ready to deploy on your own domain or wrap for macOS & Windows.",
    href: "/stress-test",
    cta: "Run Audio Benchmark",
  },
];

export default function DownloadPage() {
  const [diag, setDiag] = useState<{
    audioSupported: boolean;
    sampleRate: number;
    latencyMs: number;
    cores: number;
    canvasOk: boolean;
  } | null>(null);

  const runSystemCheck = () => {
    yartAudio.ensureContext();
    const info = yartAudio.getContextInfo();
    const testCanvas = document.createElement("canvas");
    setDiag({
      audioSupported: info.supported,
      sampleRate: info.sampleRate,
      latencyMs: info.baseLatencyMs,
      cores: navigator.hardwareConcurrency || 4,
      canvasOk: Boolean(testCanvas.getContext("2d")),
    });
  };

  return (
    <div className="bg-white text-[#222529]">
      <section className="border-b border-[#e5e9ee] bg-[#f0f3f5] py-14">
        <div className="mx-auto max-w-[1160px] px-5 sm:px-8 space-y-3">
          <span className="text-xs font-semibold uppercase tracking-widest text-[#3b5bff]">
            YartStudio Apps
          </span>
          <h1 className="text-[36px] leading-[44px] sm:text-[46px] sm:leading-[54px] font-medium tracking-[-0.025em]">
            Make music on any device, free.
          </h1>
          <p className="max-w-2xl text-[16px] leading-[26px] text-[#5d646e]">
            Use YartStudio directly in your browser across desktop and mobile, or inspect your system’s live Web Audio capabilities below.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-[1160px] px-5 py-12 sm:px-8 space-y-10">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {PLATFORMS.map((p) => {
            const Icon = p.icon;
            return (
              <div
                key={p.name}
                className="rounded-2xl border border-[#e2e7ec] bg-white p-6 flex flex-col justify-between space-y-6"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#f0f3f5] text-[#222529]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                      {p.status}
                    </span>
                  </div>
                  <h2 className="mt-5 text-lg font-semibold text-[#222529]">{p.name}</h2>
                  <p className="mt-2 text-sm text-[#5d646e] leading-relaxed">{p.specs}</p>
                </div>
                <Link
                  href={p.href}
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#222529] hover:text-[#3b5bff]"
                >
                  {p.cta} <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            );
          })}
        </div>

        <section id="capabilities" className="rounded-2xl border border-[#e2e7ec] bg-[#f8fafb] p-6 sm:p-8 space-y-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-xl font-semibold flex items-center gap-2">
                <Cpu className="h-5 w-5 text-[#3b5bff]" />
                Browser Audio &amp; Hardware Check
              </h2>
              <p className="mt-1 text-sm text-[#5d646e]">
                Verify sample rate, base audio latency, CPU threads, and Canvas acceleration.
              </p>
            </div>
            <button
              type="button"
              onClick={runSystemCheck}
              className="rounded-full bg-[#222529] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#3a3f46] cursor-pointer"
            >
              Run Check
            </button>
          </div>

          {diag && (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
              <div className="rounded-xl border border-[#e2e7ec] bg-white p-4">
                <div className="text-xs text-[#5d646e]">Web Audio</div>
                <div className="mt-1 flex items-center gap-1.5 font-mono text-sm font-bold text-emerald-600">
                  <CheckCircle2 className="h-4 w-4" />
                  {diag.audioSupported ? "Ready" : "Unavailable"}
                </div>
              </div>
              <div className="rounded-xl border border-[#e2e7ec] bg-white p-4">
                <div className="text-xs text-[#5d646e]">Sample Rate</div>
                <div className="mt-1 font-mono text-sm font-bold">{diag.sampleRate} Hz</div>
              </div>
              <div className="rounded-xl border border-[#e2e7ec] bg-white p-4">
                <div className="text-xs text-[#5d646e]">Base Latency</div>
                <div className="mt-1 font-mono text-sm font-bold text-[#3b5bff]">{diag.latencyMs} ms</div>
              </div>
              <div className="rounded-xl border border-[#e2e7ec] bg-white p-4">
                <div className="text-xs text-[#5d646e]">CPU Threads</div>
                <div className="mt-1 font-mono text-sm font-bold">{diag.cores}</div>
              </div>
              <div className="rounded-xl border border-[#e2e7ec] bg-white p-4">
                <div className="text-xs text-[#5d646e]">Canvas 2D</div>
                <div className="mt-1 font-mono text-sm font-bold text-emerald-600">
                  {diag.canvasOk ? "Ready" : "Fallback"}
                </div>
              </div>
            </div>
          )}
        </section>
      </section>
    </div>
  );
}

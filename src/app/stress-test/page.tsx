"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Activity,
  Cpu,
  Play,
  Download,
  AudioWaveform,
  Layers,
  Gauge,
  Database,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
} from "lucide-react";
import { yartAudio } from "@/lib/audio-engine";
import { generateSamples } from "@/lib/catalog-data";

interface BenchmarkResult {
  id: string;
  label: string;
  metric: string;
  detail: string;
  status: "pass" | "warn";
  timestamp: string;
}

export default function StressTestPage() {
  const [fps, setFps] = useState(60);
  const [frameMs, setFrameMs] = useState(16.7);
  const [domCount, setDomCount] = useState(0);

  const [voiceTarget, setVoiceTarget] = useState(64);
  const [ribbonCount, setRibbonCount] = useState(400);
  const [domTarget, setDomTarget] = useState(1000);
  const [stressNodes, setStressNodes] = useState<number[]>([]);
  const [canvasActive, setCanvasActive] = useState(false);
  const [runningSuite, setRunningSuite] = useState(false);
  const [results, setResults] = useState<BenchmarkResult[]>([]);

  const fpsHistoryRef = useRef<number[]>(Array.from({ length: 60 }, () => 60));
  const sparkCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const stressCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let rafId = 0;
    let last = performance.now();
    let frames = 0;
    let elapsed = 0;

    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      frames += 1;
      elapsed += dt;

      if (elapsed >= 400) {
        const avg = elapsed / frames;
        const curFps = Math.min(144, Math.round(1000 / Math.max(1, avg)));
        setFps(curFps);
        setFrameMs(Number(avg.toFixed(1)));
        setDomCount(document.getElementsByTagName("*").length);

        const hist = fpsHistoryRef.current;
        hist.push(curFps);
        if (hist.length > 60) hist.shift();

        const spark = sparkCanvasRef.current;
        if (spark) {
          const ctx = spark.getContext("2d");
          if (ctx) {
            const { width, height } = spark;
            ctx.fillStyle = "#111317";
            ctx.fillRect(0, 0, width, height);
            ctx.strokeStyle = "#3b5bff";
            ctx.lineWidth = 2;
            ctx.beginPath();
            hist.forEach((val, idx) => {
              const x = (idx / Math.max(1, hist.length - 1)) * width;
              const y = height - (Math.min(70, val) / 70) * (height - 10) - 5;
              if (idx === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            });
            ctx.stroke();
          }
        }
        frames = 0;
        elapsed = 0;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  useEffect(() => {
    if (!canvasActive) return;
    let rafId = 0;
    let phase = 0;
    const draw = () => {
      phase += 0.06;
      const canvas = stressCanvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const { width, height } = canvas;
          ctx.fillStyle = "rgba(17, 19, 23, 0.3)";
          ctx.fillRect(0, 0, width, height);
          for (let i = 0; i < ribbonCount; i++) {
            const yBase = ((i + 0.5) / ribbonCount) * height;
            const amp = 8 + (i % 14);
            ctx.strokeStyle = i % 2 === 0 ? "rgba(59,91,255,0.45)" : "rgba(16,185,129,0.4)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let x = 0; x <= width; x += 40) {
              const y = yBase + Math.sin(x * 0.02 + phase + i * 0.15) * amp;
              if (x === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.stroke();
          }
        }
      }
      rafId = window.requestAnimationFrame(draw);
    };
    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [canvasActive, ribbonCount]);

  const recordResult = (entry: Omit<BenchmarkResult, "timestamp">) => {
    setResults((prev) => [
      { ...entry, timestamp: new Date().toLocaleTimeString() },
      ...prev.filter((r) => r.id !== entry.id),
    ]);
  };

  const runAudioBenchmark = () => {
    const out = yartAudio.runPolyphonyStressBurst(voiceTarget);
    recordResult({
      id: "audio",
      label: "Web Audio Polyphony",
      metric: `${out.scheduleMs} ms`,
      detail: `Scheduled ${out.voicesScheduled} filtered oscillators @ ${out.sampleRate}Hz`,
      status: out.scheduleMs < 40 ? "pass" : "warn",
    });
  };

  const runDomBenchmark = () => {
    const t0 = performance.now();
    setStressNodes(Array.from({ length: domTarget }, (_, i) => i + 1));
    window.requestAnimationFrame(() => {
      const renderMs = Number((performance.now() - t0).toFixed(2));
      recordResult({
        id: "dom",
        label: "DOM & Layout Churn",
        metric: `${renderMs} ms`,
        detail: `Mounted ${domTarget.toLocaleString()} reactive mixer cells`,
        status: renderMs < 120 ? "pass" : "warn",
      });
    });
  };

  const runSearchBenchmark = () => {
    const dataset = generateSamples(5000);
    const queries = ["trap", "cobalt", "140", "house", "bass", "am", "synth", "drill"];
    const t0 = performance.now();
    let matches = 0;
    for (let iter = 0; iter < 50; iter++) {
      const q = queries[iter % queries.length];
      matches += dataset
        .filter((s) => `${s.title} ${s.genre} ${s.bpm} ${s.musicalKey}`.toLowerCase().includes(q))
        .sort((a, b) => b.bpm - a.bpm).length;
    }
    const avgMs = Number((Math.max(0.1, performance.now() - t0) / 50).toFixed(2));
    recordResult({
      id: "search",
      label: "Catalog Filter & Sort",
      metric: `${avgMs} ms/query`,
      detail: `50 queries over 5,000 loops (${matches.toLocaleString()} total matches)`,
      status: avgMs < 20 ? "pass" : "warn",
    });
  };

  const runCanvasBenchmark = () => {
    setCanvasActive(true);
    window.setTimeout(() => {
      const recent = fpsHistoryRef.current.slice(-4);
      const avgFps = Math.round(recent.reduce((a, b) => a + b, 0) / Math.max(1, recent.length));
      recordResult({
        id: "canvas",
        label: "Canvas 60fps Ribbons",
        metric: `${avgFps} FPS`,
        detail: `Sustained ${ribbonCount} animated waveform paths`,
        status: avgFps >= 45 ? "pass" : "warn",
      });
    }, 1800);
  };

  const runFullSuite = () => {
    setRunningSuite(true);
    runAudioBenchmark();
    runSearchBenchmark();
    runDomBenchmark();
    runCanvasBenchmark();
    window.setTimeout(() => setRunningSuite(false), 2000);
  };

  const exportJson = () => {
    const blob = new Blob(
      [JSON.stringify({ app: "YartStudio Stress Lab", exportedAt: new Date().toISOString(), telemetry: { fps, frameMs, domNodes: domCount }, results }, null, 2)],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "yartstudio-stress-report.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white text-[#222529]">
      <section className="border-b border-[#e5e9ee] bg-[#f0f3f5] py-12">
        <div className="mx-auto max-w-[1160px] px-5 sm:px-8 flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#3b5bff] border border-[#e2e7ec]">
              <Activity className="h-3.5 w-3.5" /> Performance &amp; Stress Lab
            </span>
            <h1 className="text-[34px] leading-[42px] sm:text-[42px] sm:leading-[50px] font-medium tracking-[-0.025em]">
              YartStudio Stress-Test Suite
            </h1>
            <p className="text-sm text-[#5d646e] max-w-2xl">
              Benchmark Web Audio polyphony, Canvas 60fps rendering, React DOM churn, and 5,000-loop search throughput directly in the browser.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={runFullSuite}
              disabled={runningSuite}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-[#222529] px-5 text-sm font-medium text-white hover:bg-[#3a3f46] disabled:opacity-50 cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              {runningSuite ? "Running..." : "Run Full Suite"}
            </button>
            <button
              type="button"
              onClick={exportJson}
              disabled={results.length === 0}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#d5dce3] bg-white px-4 text-xs font-semibold text-[#222529] disabled:opacity-40 cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" /> Export JSON
            </button>
            <button
              type="button"
              onClick={() => {
                setCanvasActive(false);
                setStressNodes([]);
                setResults([]);
              }}
              className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#d5dce3] bg-white px-4 text-xs font-semibold text-[#5d646e] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Reset
            </button>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1160px] px-5 py-10 sm:px-8 space-y-8">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-2xl border border-[#e2e7ec] bg-[#f8fafb] p-4">
              <div className="text-xs text-[#5d646e] flex items-center gap-1.5">
                <Gauge className="h-3.5 w-3.5 text-emerald-600" /> Live FPS
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#222529]">{fps}</div>
            </div>
            <div className="rounded-2xl border border-[#e2e7ec] bg-[#f8fafb] p-4">
              <div className="text-xs text-[#5d646e] flex items-center gap-1.5">
                <Cpu className="h-3.5 w-3.5 text-[#3b5bff]" /> Frame Time
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#222529]">{frameMs} ms</div>
            </div>
            <div className="rounded-2xl border border-[#e2e7ec] bg-[#f8fafb] p-4">
              <div className="text-xs text-[#5d646e] flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-[#222529]" /> DOM Nodes
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#222529]">{domCount.toLocaleString()}</div>
            </div>
            <div className="rounded-2xl border border-[#e2e7ec] bg-[#f8fafb] p-4">
              <div className="text-xs text-[#5d646e] flex items-center gap-1.5">
                <AudioWaveform className="h-3.5 w-3.5 text-[#3b5bff]" /> Audio Nodes
              </div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#222529]">{yartAudio.getActiveNodesCount()}</div>
            </div>
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-[#e2e7ec] bg-[#111317] p-3 text-white">
            <div className="flex justify-between font-mono text-[10px] text-[#9ca3af] px-1 mb-1">
              <span>FPS TRACE</span>
              <span>60 FPS TARGET</span>
            </div>
            <canvas ref={sparkCanvasRef} width={340} height={54} className="w-full h-[54px] rounded-lg" />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-[#e2e7ec] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold flex items-center gap-2">
                <AudioWaveform className="h-4 w-4 text-[#3b5bff]" /> 1. Web Audio Polyphony
              </h2>
              <span className="font-mono text-xs text-[#3b5bff] font-semibold">{voiceTarget} voices</span>
            </div>
            <input
              type="range"
              min={16}
              max={128}
              step={16}
              value={voiceTarget}
              onChange={(e) => setVoiceTarget(Number(e.target.value))}
              className="w-full accent-[#3b5bff]"
            />
            <button
              type="button"
              onClick={runAudioBenchmark}
              className="rounded-full bg-[#222529] px-4 py-2 text-xs font-medium text-white hover:bg-[#3a3f46] cursor-pointer"
            >
              Trigger {voiceTarget}-Voice Burst
            </button>
          </div>

          <div className="rounded-2xl border border-[#e2e7ec] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold flex items-center gap-2">
                <Database className="h-4 w-4 text-[#3b5bff]" /> 2. Catalog Search &amp; Sort
              </h2>
              <span className="font-mono text-xs text-[#5d646e]">5,000 loops × 50</span>
            </div>
            <p className="text-xs text-[#5d646e]">
              Executes 50 filter + BPM sort passes over 5,000 generated loops.
            </p>
            <button
              type="button"
              onClick={runSearchBenchmark}
              className="rounded-full bg-[#222529] px-4 py-2 text-xs font-medium text-white hover:bg-[#3a3f46] cursor-pointer"
            >
              Run Search Test
            </button>
          </div>

          <div className="rounded-2xl border border-[#e2e7ec] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold flex items-center gap-2">
                <Gauge className="h-4 w-4 text-[#3b5bff]" /> 3. Canvas Waveform Stress
              </h2>
              <span className="font-mono text-xs text-[#5d646e]">{ribbonCount} paths</span>
            </div>
            <input
              type="range"
              min={100}
              max={1000}
              step={100}
              value={ribbonCount}
              onChange={(e) => setRibbonCount(Number(e.target.value))}
              className="w-full accent-[#3b5bff]"
            />
            <canvas ref={stressCanvasRef} width={520} height={100} className="w-full h-[100px] rounded-xl bg-[#111317]" />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={runCanvasBenchmark}
                className="rounded-full bg-[#222529] px-4 py-2 text-xs font-medium text-white hover:bg-[#3a3f46] cursor-pointer"
              >
                {canvasActive ? "Sample FPS" : "Start Canvas Stress"}
              </button>
              {canvasActive && (
                <button
                  type="button"
                  onClick={() => setCanvasActive(false)}
                  className="rounded-full border border-[#d5dce3] px-3 py-2 text-xs cursor-pointer"
                >
                  Stop
                </button>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-[#e2e7ec] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#3b5bff]" /> 4. DOM &amp; Layout Node Stress
              </h2>
              <span className="font-mono text-xs text-[#5d646e]">{domTarget.toLocaleString()} cells</span>
            </div>
            <input
              type="range"
              min={250}
              max={2500}
              step={250}
              value={domTarget}
              onChange={(e) => setDomTarget(Number(e.target.value))}
              className="w-full accent-[#3b5bff]"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={runDomBenchmark}
                className="rounded-full bg-[#222529] px-4 py-2 text-xs font-medium text-white hover:bg-[#3a3f46] cursor-pointer"
              >
                Mount {domTarget.toLocaleString()} Cells
              </button>
              {stressNodes.length > 0 && (
                <button
                  type="button"
                  onClick={() => setStressNodes([])}
                  className="rounded-full border border-[#d5dce3] px-3 py-2 text-xs cursor-pointer"
                >
                  Clear ({stressNodes.length})
                </button>
              )}
            </div>
            {stressNodes.length > 0 && (
              <div className="grid grid-cols-10 gap-1 max-h-24 overflow-y-auto rounded-xl bg-[#f0f3f5] p-2">
                {stressNodes.map((n) => (
                  <div key={n} className="h-2.5 rounded-xs bg-[#3b5bff]/75" />
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-[#e2e7ec] bg-white p-6 space-y-4">
          <h2 className="text-base font-semibold">Benchmark Results</h2>
          {results.length === 0 ? (
            <p className="text-sm text-[#5d646e]">Click Run Full Suite above to measure latency and FPS.</p>
          ) : (
            <div className="divide-y divide-[#eef1f5]">
              {results.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-4 py-3">
                  <div className="flex items-center gap-3">
                    {r.status === "pass" ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0" />
                    )}
                    <div>
                      <div className="text-sm font-semibold">{r.label}</div>
                      <div className="text-xs text-[#5d646e]">{r.detail}</div>
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="text-sm font-bold text-[#3b5bff]">{r.metric}</div>
                    <div className="text-[11px] text-[#8d96a5]">{r.timestamp}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

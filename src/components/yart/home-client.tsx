"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Play,
  Square,
  Zap,
  Infinity as InfinityIcon,
  Users,
  Star,
  ChevronRight,
  Upload,
} from "lucide-react";
import { BrandLogo } from "@/components/yart/brand-logo";
import { GoogleIcon } from "@/components/yart/google-icon";
import { MASTERING_PRESETS, yartAudio } from "@/lib/audio-engine";
import { CREATOR_REVIEWS, SOUND_PACKS } from "@/lib/catalog-data";
import { createStarterTracks } from "@/lib/projects-store";
import {
  MidiClipCanvas,
  WaveformCanvas,
  computeDrumClipPeaks,
  computeGroovePeaks,
} from "@/components/yart/real-waveform";

export function HomeClient() {
  const [masterPlaying, setMasterPlaying] = useState(false);
  const [masterBypass, setMasterBypass] = useState(false);
  const [masterPresetId, setMasterPresetId] = useState(MASTERING_PRESETS[0].id);
  const [masterProgress, setMasterProgress] = useState(0);

  const activePreset =
    MASTERING_PRESETS.find((p) => p.id === masterPresetId) ?? MASTERING_PRESETS[0];

  const previewTracks = useMemo(() => createStarterTracks(), []);
  const previewDrumPeaks = useMemo(() => {
    const drum = previewTracks[0];
    return drum?.drumPattern ? computeDrumClipPeaks(drum.drumPattern, 4, 80) : new Float32Array(240);
  }, [previewTracks]);

  const masteringPeaks = useMemo(
    () => computeGroovePeaks(11, 2, 260, !masterBypass, activePreset.makeupGain),
    [masterBypass, activePreset.makeupGain],
  );

  useEffect(() => {
    yartAudio.applyMasteringPreset(masterBypass ? null : activePreset);
  }, [activePreset, masterBypass]);

  useEffect(() => {
    if (!masterPlaying) return;
    const started = performance.now();
    const totalMs = (60 / 122 / 4) * 64 * 1000;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - started) / totalMs);
      setMasterProgress(p);
      if (p < 1) raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [masterPlaying]);

  useEffect(() => {
    return () => {
      yartAudio.stopPreview();
      yartAudio.applyMasteringPreset(null);
    };
  }, []);

  const toggleMasterSample = () => {
    if (masterPlaying) {
      yartAudio.stopPreview();
      setMasterPlaying(false);
      setMasterProgress(0);
      return;
    }
    yartAudio.ensureContext();
    yartAudio.applyMasteringPreset(masterBypass ? null : activePreset);
    setMasterProgress(0);
    setMasterPlaying(true);
    yartAudio.startGroovePreview(
      11,
      122,
      () => {
        setMasterPlaying(false);
        setMasterProgress(0);
      },
      4,
    );
  };

  return (
    <div className="bg-white text-[#222529]">
      {/* SECTION 0: PURE BLACK HERO -> DIAGONAL BEVEL INTO COOL GREY */}
      <section className="relative bg-[#f0f3f5]">
        <div
          aria-hidden="true"
          className="bevel-hero-bottom absolute inset-x-0 top-0 h-[690px] lg:h-[630px] bg-black"
        />

        <div className="relative mx-auto max-w-[1312px] px-5 pt-[124px] pb-16 sm:px-8 lg:px-10 lg:pt-[144px] lg:pb-16">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6 space-y-8 pb-4 lg:pb-12">
              <h1 className="text-[44px] leading-[50px] sm:text-[56px] sm:leading-[64px] lg:text-[64px] lg:leading-[72px] font-medium tracking-[-0.025em] text-white text-balance">
                The Future of Music. Here Today.
              </h1>
              <p className="max-w-[520px] text-[17px] leading-[28px] sm:text-[18px] sm:leading-[28px] font-normal tracking-[-0.01em] text-white/90">
                Make music anytime, anywhere. Collaborate with bands, master your tracks, and share your sound — 100% free forever.
              </p>
              <div className="pt-1">
                <Link
                  href="/studio"
                  className="inline-flex h-12 items-center justify-center rounded-full bg-white px-7 text-[16px] font-medium text-[#010101] transition hover:bg-[#e3e9ed]"
                >
                  Get Started
                </Link>
              </div>
            </div>

            <div className="lg:col-span-6 flex justify-center lg:justify-end">
              <div className="relative w-full max-w-[540px] lg:translate-y-4">
                <div className="hero-portrait-mask overflow-hidden bg-black">
                  <img
                    src="/images/hero-artist.jpg"
                    alt="Independent music producer and vocalist wearing studio headphones"
                    className="aspect-[4/3] w-full object-cover brightness-95 contrast-110"
                  />
                </div>
                <div className="absolute bottom-6 right-6 rounded-full bg-black/85 px-3.5 py-1.5 text-xs font-medium text-white backdrop-blur-sm border border-white/15">
                  @yart_originals
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* COOL GREY FEATURE STRIP — cleanly below diagonal bevel & keeps next section below 900px fold */}
        <div className="relative mx-auto max-w-[1312px] px-5 pt-14 pb-24 sm:px-8 lg:px-10 text-center">
          <p className="text-xs font-medium tracking-[0.06em] text-[#5d646e]">
            Everything included — 100% free forever
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-12 gap-y-4 text-[17px] font-semibold tracking-tight text-[#4c535e]">
            <span>Multitrack Studio</span>
            <span>Live Collab Rooms</span>
            <span>Revision History</span>
            <span>4-Stem Splitter</span>
            <span>Instant Mastering</span>
            <span>Lossless WAV</span>
          </div>
        </div>
      </section>

      {/* SECTION 1: MUSIC CREATION FOR ALL (Silver Monitor Frame with Real BandLab-Style DAW Waveforms) */}
      <section className="bg-white py-24 lg:py-[120px]">
        <div className="mx-auto max-w-[1160px] px-5 sm:px-8 text-center">
          <h2 className="mx-auto max-w-[560px] text-[34px] leading-[42px] sm:text-[40px] sm:leading-[48px] font-medium tracking-[-0.025em] text-[#222529]">
            Music creation for all.
          </h2>
          <p className="mx-auto mt-4 max-w-[540px] text-[16px] leading-[28px] text-[#5d646e]">
            Record, mix and collaborate on your music projects from start to finish with our browser Studio.
          </p>

          {/* Clean Silver Display Frame with authentic BandLab DAW chrome */}
          <div className="mx-auto mt-14 max-w-[960px]">
            <Link
              href="/studio"
              className="block rounded-[22px] border-[10px] border-[#eceff2] bg-[#111216] shadow-[0_24px_70px_rgba(0,0,0,0.16)] overflow-hidden text-left text-white ring-1 ring-[#d8dee6] hover:ring-[#3b5bff]/50 transition"
            >
              {/* Row 1 */}
              <div className="grid grid-cols-3 items-center h-9 border-b border-[#22252b] bg-[#141519] px-3 text-[11px]">
                <BrandLogo inverted compact />
                <span className="text-center font-medium text-white/90">Cobalt Session</span>
                <div className="flex justify-end gap-1.5">
                  <span className="rounded-full border border-[#343842] px-2.5 py-0.5 text-[10px] text-white/80">Save</span>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-[#111214]">Export</span>
                </div>
              </div>

              {/* Row 2 Transport */}
              <div className="flex items-center justify-between h-9 border-b border-[#22252b] bg-[#111216] px-3 text-[10px] text-[#9aa0ab]">
                <span className="font-mono">120 bpm · 4/4 · C min</span>
                <div className="flex items-center gap-2.5">
                  <span className="text-white/70">◀◀</span>
                  <span className="text-white">▶</span>
                  <span className="h-2 w-2 rounded-full bg-[#e5484d]" />
                  <span className="font-mono text-white">00:08.4</span>
                </div>
                <span className="rounded-full bg-[#3b5bff] px-2.5 py-0.5 font-sans font-semibold text-white">Invite (3)</span>
              </div>

              {/* Bar Ruler */}
              <div className="grid grid-cols-[155px_1fr] sm:grid-cols-[200px_1fr] h-6 border-b border-[#22252b] bg-[#141519] text-[10px] font-mono text-[#7c828f]">
                <div className="flex items-center border-r border-[#22252b] px-2.5 text-white/80">+ Add Track</div>
                <div className="grid grid-cols-6 items-center">
                  {[1, 2, 3, 4, 5, 6].map((b) => (
                    <div key={b} className="border-r border-[#22252b] px-1.5">
                      {b}
                    </div>
                  ))}
                </div>
              </div>

              {/* Real PCM & Exact MIDI Track Clips with vertical playhead */}
              <div className="relative divide-y divide-[#1c1e24] bg-[#0e0f12]">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-0 bottom-0 left-[44%] z-10 w-[1.5px] bg-white/90 shadow-[0_0_6px_rgba(255,255,255,0.65)]"
                />
                {previewTracks.map((track) => (
                  <div key={track.id} className="grid grid-cols-[155px_1fr] sm:grid-cols-[200px_1fr] h-[68px]">
                    <div className="flex items-center gap-2 border-r border-[#22252b] bg-[#141519] px-2.5 text-xs">
                      <div className="flex flex-col gap-0.5 text-[9px] font-semibold text-[#8e95a3]">
                        <span className="rounded-[2px] bg-[#242730] px-1">M</span>
                        <span className="rounded-[2px] bg-[#242730] px-1">S</span>
                      </div>
                      <div className="min-w-0">
                        <div className="truncate font-medium text-white text-[11px]">{track.name}</div>
                        <div className="truncate text-[10px] text-[#6d7380]">{track.addedBy}</div>
                      </div>
                    </div>

                    <div className="relative flex items-center px-1.5 py-1.5 overflow-hidden">
                      <div
                        style={{
                          width: track.id === "trk-vox" ? "82%" : "100%",
                          marginLeft: track.id === "trk-vox" ? "18%" : "0%",
                          backgroundColor: `${track.color}20`,
                          borderColor: `${track.color}bb`,
                        }}
                        className="h-full rounded-[4px] border overflow-hidden flex flex-col"
                      >
                        <div
                          style={{ backgroundColor: `${track.color}cc` }}
                          className="px-1.5 py-[1px] text-[9px] font-medium text-white truncate"
                        >
                          {track.clips[0]?.name}
                        </div>
                        <div className="flex-1 flex items-center px-0.5">
                          {track.kind === "drums" ? (
                            <WaveformCanvas peaks={previewDrumPeaks} color={track.color} height={38} />
                          ) : (
                            <MidiClipCanvas notes={track.midiNotes ?? []} lengthBars={4} color={track.color} height={38} />
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Link>

            <div className="mt-10 flex items-center justify-center">
              <Link
                href="/studio"
                className="inline-flex h-12 items-center justify-center rounded-full bg-[#222529] px-8 text-[15px] font-medium text-white hover:bg-[#3a3f46]"
              >
                Open Web Studio
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: 3-COLUMN VALUE PILLARS */}
      <section id="free-forever" className="bg-white py-20 border-t border-[#f0f3f5]">
        <div className="mx-auto max-w-[1160px] px-5 sm:px-8">
          <div className="grid grid-cols-1 gap-12 md:grid-cols-3 text-center">
            <div className="space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center text-[#222529]">
                <Zap className="h-9 w-9 stroke-[1.6]" />
              </div>
              <h3 className="text-xl font-semibold text-[#222529]">Fast</h3>
              <p className="mx-auto max-w-xs text-[15px] leading-[26px] text-[#5d646e]">
                Record vocals, program drums, play MIDI keys, and bounce lossless WAV stems right in your browser.
              </p>
            </div>

            <div className="space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center text-[#222529]">
                <InfinityIcon className="h-9 w-9 stroke-[1.6]" />
              </div>
              <h3 className="text-xl font-semibold text-[#222529]">Unlimited</h3>
              <p className="mx-auto max-w-xs text-[15px] leading-[26px] text-[#5d646e]">
                100% free forever. Unlimited projects, revisions, mastering, and stems with zero memberships.
              </p>
            </div>

            <div className="space-y-3">
              <div className="mx-auto flex h-12 w-12 items-center justify-center text-[#222529]">
                <Users className="h-9 w-9 stroke-[1.6]" />
              </div>
              <h3 className="text-xl font-semibold text-[#222529]">Social</h3>
              <p className="mx-auto max-w-xs text-[15px] leading-[26px] text-[#5d646e]">
                Invite collaborators into your Studio, leave bar-pinned mix notes, and fork tracks from the feed.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 3: TESTIMONIALS CAROUSEL (#f0f3f5 Bevel Band) */}
      <section className="bevel-grey-band bg-[#f0f3f5] py-28">
        <div className="mx-auto max-w-[1312px] px-5 sm:px-8 lg:px-10">
          <h2 className="text-center text-[34px] leading-[42px] sm:text-[40px] sm:leading-[48px] font-medium tracking-[-0.025em] text-[#222529]">
            What’s the word?
          </h2>

          <div className="mt-14 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {CREATOR_REVIEWS.map((rev) => (
              <div key={rev.author} className="flex flex-col justify-between gap-5">
                <div className="space-y-4">
                  <div className="flex items-center gap-1 text-[#ffaf13]">
                    {Array.from({ length: 5 }, (_, i) => (
                      <Star key={i} className="h-4 w-4 fill-current" />
                    ))}
                  </div>
                  <p className="text-[16px] leading-[26px] font-medium text-[#222529]">“{rev.quote}”</p>
                </div>
                <div className="text-xs text-[#5d646e]">
                  <span className="font-semibold text-[#222529]">{rev.author}</span> · {rev.source}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION 4: INTERACTIVE MASTERING WITH TRUE DYNAMICS WAVEFORM */}
      <section className="bg-white py-24">
        <div className="mx-auto max-w-[1312px] px-5 sm:px-8 lg:px-10">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-5">
              <BrandLogo suffix="Mastering" />
              <h2 className="text-[34px] leading-[42px] sm:text-[40px] sm:leading-[48px] font-medium tracking-[-0.025em] text-[#222529]">
                Sound like a pro. Get instant results.
              </h2>
              <p className="text-[16px] leading-[28px] text-[#5d646e]">
                Compare Original vs Mastered live and watch real loudness and dynamics respond across four studio presets.
              </p>
              <div className="pt-2">
                <Link
                  href="/mastering"
                  className="inline-flex h-12 items-center justify-center rounded-full bg-[#222529] px-7 text-[15px] font-medium text-white hover:bg-[#3a3f46]"
                >
                  Get Started
                </Link>
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="rounded-2xl bg-[#0e1014] p-6 text-white shadow-2xl border border-[#222630]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={toggleMasterSample}
                      className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#010101] hover:bg-[#e3e9ed] cursor-pointer"
                      aria-label={masterPlaying ? "Stop sample" : "Play sample"}
                    >
                      {masterPlaying ? <Square className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
                    </button>
                    <div>
                      <div className="text-sm font-semibold text-white">Sample Track</div>
                      <div className="font-mono text-xs text-[#9ca3af]">
                        {masterBypass ? "Original Mix (-15.2 LUFS)" : `${activePreset.name} · ${activePreset.targetLufs}`}
                      </div>
                    </div>
                  </div>

                  <Link
                    href="/mastering"
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-white/10"
                  >
                    <Upload className="h-3.5 w-3.5" /> Import Your Track
                  </Link>
                </div>

                <div className="mt-6 rounded-xl bg-[#15171e] px-3 py-2.5 border border-[#232630]">
                  <WaveformCanvas
                    peaks={masteringPeaks}
                    color={masterBypass ? "#64748b" : "#3b5bff"}
                    playedColor="#ffffff"
                    progress={masterProgress}
                    height={64}
                  />
                </div>

                <div className="mt-5 flex items-center justify-between flex-wrap gap-3">
                  <div className="inline-flex rounded-full bg-[#1a1d26] p-1 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => setMasterBypass(true)}
                      className={`rounded-full px-4 py-1.5 cursor-pointer ${
                        masterBypass ? "bg-white text-[#111214]" : "text-[#9ca3af] hover:text-white"
                      }`}
                    >
                      Original
                    </button>
                    <button
                      type="button"
                      onClick={() => setMasterBypass(false)}
                      className={`rounded-full px-4 py-1.5 cursor-pointer ${
                        !masterBypass ? "bg-white text-[#111214]" : "text-[#9ca3af] hover:text-white"
                      }`}
                    >
                      Mastered
                    </button>
                  </div>
                  <span className="text-xs text-[#9ca3af]">Try it yourself</span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {MASTERING_PRESETS.map((preset) => {
                    const selected = !masterBypass && masterPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setMasterBypass(false);
                          setMasterPresetId(preset.id);
                        }}
                        className={`rounded-xl border px-3 py-3 text-left transition cursor-pointer ${
                          selected
                            ? "border-[#3b5bff] bg-[#3b5bff]/20 text-white"
                            : "border-[#252a36] bg-[#161922] text-[#b4bcc8] hover:border-white/30"
                        }`}
                      >
                        <div className="text-sm font-semibold">{preset.name}</div>
                        <div className="mt-0.5 font-mono text-[10px] text-[#8d96a5]">{preset.targetLufs}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 5: SOUNDS LIBRARY & 5-COLUMN TRENDING PACKS */}
      <section className="bevel-black-top bg-black text-white pt-28 pb-24">
        <div className="mx-auto max-w-[1312px] px-5 sm:px-8 lg:px-10">
          <div className="mx-auto max-w-[600px] text-center space-y-5">
            <div className="flex justify-center">
              <BrandLogo inverted suffix="Sounds" />
            </div>
            <h2 className="text-[34px] leading-[42px] sm:text-[40px] sm:leading-[48px] font-medium tracking-[-0.025em] text-white">
              Find the right sounds for your next hit.
            </h2>
            <p className="text-[16px] leading-[28px] text-white/75">
              Explore royalty-free loops, breaks, and synth packs. Drop any loop straight into your YartStudio timeline.
            </p>
            <div className="pt-2">
              <Link
                href="/sounds"
                className="inline-flex h-12 items-center justify-center rounded-full bg-white px-7 text-[15px] font-medium text-[#010101] hover:bg-[#e3e9ed]"
              >
                Explore Sounds
              </Link>
            </div>
          </div>

          <div className="mt-16">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-medium text-white">Trending Packs</h3>
              <Link href="/sounds" className="inline-flex items-center gap-1 text-sm font-medium text-white/80 hover:text-white">
                View More <ChevronRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
              {SOUND_PACKS.map((pack) => (
                <Link key={pack.id} href="/sounds" className="group space-y-2.5">
                  <div className="aspect-square overflow-hidden rounded-lg bg-[#161920]">
                    <img
                      src={pack.cover}
                      alt={pack.title}
                      className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                    />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-white group-hover:text-[#7c94ff] transition-colors line-clamp-1">
                      {pack.title}
                    </div>
                    <div className="text-xs text-white/55">
                      {pack.genre} · {pack.sampleCount} loops
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 6: FULL-BLEED CREATOR COLLABORATION BANNER */}
      <section className="relative bevel-banner-bottom overflow-hidden bg-black py-36">
        <img
          src="/images/movement-banner.jpg"
          alt="Musicians collaborating in a recording studio"
          className="absolute inset-0 h-full w-full object-cover object-[center_22%] opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/45 to-black/55" />
        <div className="relative mx-auto max-w-[680px] px-5 text-center space-y-6">
          <h2 className="text-[34px] leading-[42px] sm:text-[42px] sm:leading-[50px] font-medium tracking-[-0.025em] text-white">
            Join a global community of creators and fans on YartStudio.
          </h2>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/signup"
              className="inline-flex h-12 items-center justify-center gap-2.5 rounded-full bg-white px-7 text-[15px] font-medium text-[#010101] hover:bg-[#e3e9ed]"
            >
              <GoogleIcon className="h-4 w-4" />
              Continue with Google
            </Link>
            <Link
              href="/signup"
              className="inline-flex h-12 items-center justify-center rounded-full border border-white/30 px-6 text-[15px] font-medium text-white hover:bg-white/10"
            >
              Sign up with Email
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

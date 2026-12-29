"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Play,
  Square,
  Heart,
  Repeat2,
  GitFork,
  Flame,
  BadgeCheck,
  Disc3,
  Sparkles,
  ArrowRight,
  Cpu,
} from "lucide-react";
import { SOUND_PACKS, generateExploreTracks } from "@/lib/catalog-data";
import { BUILTIN_FX_PRESETS } from "@/lib/plugins-and-presets";
import { WaveformCanvas, computeGroovePeaks } from "@/components/yart/real-waveform";
import { usePlayer } from "@/components/yart/global-player";

const FEED_GENRES = ["All", "Hip-Hop", "Trap", "Lo-Fi", "House", "Electronic", "Drill"];

function ExploreWave({ seed, isPlaying }: { seed: number; isPlaying: boolean }) {
  const peaks = useMemo(() => computeGroovePeaks(seed, 2, 200, true, 1.05), [seed]);
  return (
    <div className="rounded-xl bg-[#f4f6f8] px-2.5 py-1.5 border border-[#e8ecf0]">
      <WaveformCanvas peaks={peaks} color={isPlaying ? "#3b5bff" : "#8b95a5"} height={40} />
    </div>
  );
}

export default function ExplorePage() {
  const { currentTrack, isPlaying, toggleTrack } = usePlayer();
  const [genre, setGenre] = useState("All");
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [repostedIds, setRepostedIds] = useState<Record<string, boolean>>({});

  const tracks = useMemo(() => generateExploreTracks(16), []);
  const visibleTracks = useMemo(
    () => (genre === "All" ? tracks : tracks.filter((t) => t.genre === genre)),
    [tracks, genre],
  );
  const topCharts = useMemo(() => [...tracks].sort((a, b) => b.plays - a.plays).slice(0, 6), [tracks]);

  return (
    <div className="bg-[#f4f6f8] min-h-screen text-[#222529] pb-24">
      <div className="mx-auto max-w-[1360px] px-4 py-7 sm:px-6 space-y-8">
        {/* TOP BANNER */}
        <section className="rounded-3xl bg-[#0e1017] text-white p-6 sm:p-8 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#9bb0ff]">
              <Flame className="h-3.5 w-3.5" /> Explore YartStudio
            </span>
            <h1 className="text-[28px] sm:text-[36px] font-medium tracking-[-0.02em] leading-tight">
              Charts, Forkable Beats, Free Packs &amp; FX Presets
            </h1>
            <p className="text-xs sm:text-sm text-white/75">
              Listen in the global player, fork any track straight into Studio, or grab community presets &amp; royalty-free loops.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Link
              href="/feed"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-5 text-xs font-semibold text-[#111214] hover:bg-[#e5e9ee]"
            >
              For You Feed
            </Link>
            <Link
              href="/plugins"
              className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#3b5bff] px-5 text-xs font-semibold text-white hover:bg-[#2947e6]"
            >
              <Cpu className="h-3.5 w-3.5" /> Plugins &amp; BandLab Transfer
            </Link>
          </div>
        </section>

        {/* FEATURED SOUND PACKS STRIP */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-[#222529] flex items-center gap-2">
              <Disc3 className="h-4 w-4 text-[#3b5bff]" /> Featured Free Sound Packs
            </h2>
            <Link href="/sounds" className="text-xs font-semibold text-[#3b5bff] hover:underline inline-flex items-center gap-1">
              Browse all sounds <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {SOUND_PACKS.map((pack) => (
              <Link
                key={pack.id}
                href="/sounds"
                className="group rounded-2xl border border-[#e2e7ec] bg-white overflow-hidden hover:border-[#3b5bff]/50 transition"
              >
                <div className="aspect-square overflow-hidden">
                  <img
                    src={pack.cover}
                    alt={pack.title}
                    className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                  />
                </div>
                <div className="p-3">
                  <div className="truncate text-xs font-semibold text-[#222529]">{pack.title}</div>
                  <div className="text-[11px] text-[#5d646e] mt-0.5">
                    {pack.genre} · {pack.sampleCount} loops
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* MAIN 2-COLUMN EXPLORE STREAM + CHARTS */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-4">
            <div className="rounded-2xl border border-[#e2e7ec] bg-white p-3.5 flex flex-wrap items-center gap-2">
              {FEED_GENRES.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGenre(g)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
                    genre === g ? "bg-[#222529] text-white" : "bg-[#f0f3f5] text-[#5d646e] hover:text-[#222529]"
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {visibleTracks.map((track) => {
                const playingThis = currentTrack?.id === track.id && isPlaying;
                const liked = Boolean(likedIds[track.id]);
                const reposted = Boolean(repostedIds[track.id]);

                return (
                  <article key={track.id} className="rounded-2xl border border-[#e2e7ec] bg-white p-4 space-y-3">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <img src={track.cover} alt={track.title} className="h-12 w-12 rounded-xl object-cover shrink-0" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1">
                            <h3 className="truncate text-sm font-semibold text-[#222529]">{track.title}</h3>
                            {track.verified && <BadgeCheck className="h-3.5 w-3.5 text-[#3b5bff] shrink-0" />}
                          </div>
                          <div className="text-[11px] text-[#5d646e] truncate">
                            {track.artist} · {track.genre} · <span className="font-mono">{track.bpm} BPM</span>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          toggleTrack({
                            id: track.id,
                            title: track.title,
                            artist: track.artist,
                            handle: track.handle,
                            bpm: track.bpm,
                            seed: track.seed,
                            cover: track.cover,
                            genre: track.genre,
                          })
                        }
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full cursor-pointer ${
                          playingThis ? "bg-[#3b5bff] text-white" : "bg-[#222529] text-white hover:bg-[#3b5bff]"
                        }`}
                        aria-label={playingThis ? `Pause ${track.title}` : `Play ${track.title}`}
                      >
                        {playingThis ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current ml-0.5" />}
                      </button>
                    </div>

                    <ExploreWave seed={track.seed} isPlaying={playingThis} />

                    <div className="flex items-center justify-between pt-1 text-xs text-[#5d646e]">
                      <div className="flex items-center gap-3.5">
                        <button
                          type="button"
                          onClick={() => setLikedIds((p) => ({ ...p, [track.id]: !p[track.id] }))}
                          className={`inline-flex items-center gap-1 cursor-pointer ${liked ? "text-red-500 font-semibold" : "hover:text-[#222529]"}`}
                        >
                          <Heart className={`h-3.5 w-3.5 ${liked ? "fill-current" : ""}`} />
                          {track.likes + (liked ? 1 : 0)}
                        </button>
                        <button
                          type="button"
                          onClick={() => setRepostedIds((p) => ({ ...p, [track.id]: !p[track.id] }))}
                          className={`inline-flex items-center gap-1 cursor-pointer ${reposted ? "text-emerald-600 font-semibold" : "hover:text-[#222529]"}`}
                        >
                          <Repeat2 className="h-3.5 w-3.5" />
                          {track.reposts + (reposted ? 1 : 0)}
                        </button>
                      </div>
                      <Link
                        href={`/studio?fork=${encodeURIComponent(track.title)}&bpm=${track.bpm}`}
                        className="inline-flex items-center gap-1 rounded-full border border-[#d5dce3] px-3 py-1 text-[11px] font-semibold text-[#222529] hover:border-[#3b5bff] hover:text-[#3b5bff]"
                      >
                        <GitFork className="h-3 w-3" /> Fork ({track.forks})
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>

          {/* RIGHT SIDEBAR: CHARTS + PRESETS */}
          <aside id="charts" className="lg:col-span-4 space-y-5">
            <div className="rounded-2xl border border-[#e2e7ec] bg-white p-5 space-y-4">
              <h2 className="text-sm font-semibold text-[#222529] flex items-center gap-2">
                <Flame className="h-4 w-4 text-[#3b5bff]" /> Global Top Charts
              </h2>
              <div className="space-y-3">
                {topCharts.map((track, idx) => {
                  const playingThis = currentTrack?.id === track.id && isPlaying;
                  return (
                    <div key={track.id} className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono text-xs font-bold text-[#5d646e] w-4">{idx + 1}</span>
                        <button
                          type="button"
                          onClick={() =>
                            toggleTrack({
                              id: track.id,
                              title: track.title,
                              artist: track.artist,
                              bpm: track.bpm,
                              seed: track.seed,
                              cover: track.cover,
                            })
                          }
                          className="relative h-10 w-10 rounded-lg overflow-hidden shrink-0 group cursor-pointer"
                        >
                          <img src={track.cover} alt={track.title} className="h-full w-full object-cover" />
                          <div className="absolute inset-0 bg-black/40 flex items-center justify-center text-white opacity-0 group-hover:opacity-100 transition">
                            {playingThis ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
                          </div>
                        </button>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-[#222529]">{track.title}</div>
                          <div className="truncate text-[11px] text-[#5d646e]">{track.artist}</div>
                        </div>
                      </div>
                      <span className="font-mono text-[11px] text-[#5d646e] shrink-0">
                        {(track.plays / 1000).toFixed(1)}k
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl border border-[#e2e7ec] bg-white p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#222529] flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-[#3b5bff]" /> Trending FX Presets
                </h2>
                <Link href="/plugins" className="text-xs font-semibold text-[#3b5bff] hover:underline">
                  All
                </Link>
              </div>
              <div className="space-y-2">
                {BUILTIN_FX_PRESETS.slice(0, 5).map((p) => (
                  <Link
                    key={p.id}
                    href={`/studio?preset=${encodeURIComponent(p.id)}`}
                    className="flex items-center justify-between rounded-xl border border-[#eef1f5] bg-[#f8f9fb] px-3 py-2.5 hover:border-[#3b5bff] transition"
                  >
                    <div className="min-w-0 pr-2">
                      <div className="truncate text-xs font-semibold text-[#222529]">{p.name}</div>
                      <div className="text-[10px] text-[#5d646e]">{p.category} · {p.modules.length} pedals</div>
                    </div>
                    <span className="text-[11px] font-semibold text-[#3b5bff] shrink-0">Use →</span>
                  </Link>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

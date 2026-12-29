"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Play, Square, Search, Heart, Sliders, Music2 } from "lucide-react";
import { yartAudio } from "@/lib/audio-engine";
import { generateSamples, SOUND_PACKS } from "@/lib/catalog-data";

const GENRE_FILTERS = ["All", "Hip-Hop", "Trap", "Lo-Fi", "House", "Synthwave", "Drill", "Electronic", "Ambient"];

export default function SoundsPage() {
  const [query, setQuery] = useState("");
  const [genre, setGenre] = useState("All");
  const [maxBpm, setMaxBpm] = useState(160);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useState<Record<string, boolean>>({ "smp-1": true, "smp-3": true });
  const [playingId, setPlayingId] = useState<string | null>(null);

  useEffect(() => {
    return () => yartAudio.stopPreview();
  }, []);

  const allSamples = useMemo(() => generateSamples(48), []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allSamples.filter((s) => {
      if (genre !== "All" && s.genre !== genre) return false;
      if (s.bpm > maxBpm) return false;
      if (favoritesOnly && !favorites[s.id]) return false;
      if (q && !`${s.title} ${s.pack} ${s.genre} ${s.instrument} ${s.musicalKey}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [allSamples, query, genre, maxBpm, favoritesOnly, favorites]);

  const togglePlay = (id: string, bpm: number, seed: number) => {
    if (playingId === id) {
      yartAudio.stopPreview();
      setPlayingId(null);
      return;
    }
    setPlayingId(id);
    yartAudio.startGroovePreview(seed, bpm, () => setPlayingId(null), 2);
  };

  return (
    <div className="min-h-[calc(100vh-56px)] bg-[#08080a] text-white">
      {/* HEADER BAND */}
      <section className="bg-black text-white py-14">
        <div className="mx-auto max-w-[1312px] px-5 sm:px-8 lg:px-10">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl space-y-3">
              <span className="text-xs font-semibold uppercase tracking-widest text-[#7c94ff]">
                YartLab Sounds · 100% Free Royalty-Free
              </span>
              <h1 className="text-[36px] leading-[44px] sm:text-[46px] sm:leading-[54px] font-medium tracking-[-0.025em]">
                Packs, Loops &amp; One-Shots
              </h1>
              <p className="text-[15px] leading-[24px] text-white/75">
                Preview any loop live in your browser and open it straight inside the Studio. Zero credits, zero paywalls.
              </p>
            </div>

            <Link
              href="/studio"
              className="inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-[#121218] px-6 text-sm font-medium text-[#010101] hover:bg-[#e3e9ed]"
            >
              Open in Studio
            </Link>
          </div>

          {/* 5-COLUMN PACKS */}
          <div id="packs" className="mt-10 grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
            {SOUND_PACKS.map((pack) => (
              <button
                key={pack.id}
                type="button"
                onClick={() => setQuery(pack.title.split(" ")[0])}
                className="group text-left space-y-2.5 cursor-pointer"
              >
                <div className="aspect-square overflow-hidden rounded-lg bg-[#161920]">
                  <img
                    src={pack.cover}
                    alt={pack.title}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                </div>
                <div>
                  <div className="text-sm font-medium text-white group-hover:text-[#7c94ff] line-clamp-1">
                    {pack.title}
                  </div>
                  <div className="text-xs text-white/55">
                    {pack.genre} · {pack.sampleCount} loops
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* FILTER + SAMPLE BROWSER */}
      <section className="mx-auto max-w-[1312px] px-5 py-10 sm:px-8 lg:px-10 space-y-5">
        <div className="rounded-2xl border border-white/[0.08] bg-[#f8fafb] p-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/60" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search loops, packs, keys, instruments..."
              className="w-full rounded-full border border-white/[0.12] bg-[#121218] pl-10 pr-4 py-2 text-sm text-white focus:border-[#a855f7] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {GENRE_FILTERS.map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGenre(g)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium cursor-pointer ${
                  genre === g
                    ? "bg-[#222529] text-white"
                    : "bg-[#121218] border border-white/[0.08] text-white/60 hover:text-white"
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-xs text-white/60">
              <span className="font-mono font-semibold text-white">≤ {maxBpm} BPM</span>
              <input
                type="range"
                min={80}
                max={160}
                value={maxBpm}
                onChange={(e) => setMaxBpm(Number(e.target.value))}
                className="w-20 accent-[#3b5bff]"
              />
            </label>
            <button
              type="button"
              onClick={() => setFavoritesOnly((f) => !f)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer ${
                favoritesOnly
                  ? "border-red-300 bg-red-50 text-red-600"
                  : "border-white/[0.12] bg-[#121218] text-white/60"
              }`}
            >
              <Heart className={`h-3.5 w-3.5 ${favoritesOnly ? "fill-current" : ""}`} />
              Saved
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-white/60 px-1">
          <span>
            Showing <strong className="text-white">{filtered.length}</strong> of {allSamples.length} royalty-free loops
          </span>
          <span>100% Free · WAV &amp; Studio Ready</span>
        </div>

        <div className="rounded-2xl border border-white/[0.08] bg-[#121218] divide-y divide-[#eef1f5] max-h-[640px] overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="p-12 text-center text-sm text-white/60">
              <Music2 className="mx-auto h-8 w-8 text-[#9ca3af] mb-2" />
              No loops match your filters.
            </div>
          ) : (
            filtered.map((sample) => {
              const isPlaying = playingId === sample.id;
              const isFav = Boolean(favorites[sample.id]);
              return (
                <div
                  key={sample.id}
                  className="flex flex-wrap items-center justify-between gap-4 px-4 py-3 hover:bg-[#f8fafb]"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => togglePlay(sample.id, sample.bpm, sample.seed)}
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full cursor-pointer ${
                        isPlaying
                          ? "bg-[#7c3aed] text-white"
                          : "bg-[#0e0e13] text-white hover:bg-[#222529] hover:text-white"
                      }`}
                      aria-label={isPlaying ? `Stop ${sample.title}` : `Play ${sample.title}`}
                    >
                      {isPlaying ? (
                        <Square className="h-3.5 w-3.5 fill-current" />
                      ) : (
                        <Play className="h-3.5 w-3.5 fill-current ml-0.5" />
                      )}
                    </button>

                    <img
                      src={sample.cover}
                      alt={sample.pack}
                      className="h-10 w-10 rounded-md object-cover shrink-0"
                    />

                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-white">{sample.title}</div>
                      <div className="text-xs text-white/60">
                        {sample.pack} · {sample.instrument}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 text-xs font-mono text-white/60">
                    <span className="rounded-full bg-[#0e0e13] px-2.5 py-0.5 text-white font-sans font-medium">
                      {sample.genre}
                    </span>
                    <span>{sample.bpm} BPM</span>
                    <span className="w-10 text-center text-[#a855f7] font-semibold">{sample.musicalKey}</span>

                    <button
                      type="button"
                      onClick={() => setFavorites((prev) => ({ ...prev, [sample.id]: !prev[sample.id] }))}
                      className={`p-1.5 rounded-full cursor-pointer ${
                        isFav ? "text-red-500" : "text-[#9ca3af] hover:text-white"
                      }`}
                      aria-label={`Favorite ${sample.title}`}
                    >
                      <Heart className={`h-4 w-4 ${isFav ? "fill-current" : ""}`} />
                    </button>

                    <Link
                      href={`/studio?fork=${encodeURIComponent(sample.title)}&bpm=${sample.bpm}`}
                      className="hidden md:inline-flex items-center gap-1 rounded-full border border-white/[0.12] px-3 py-1 text-[11px] font-sans font-semibold text-white hover:bg-[#222529] hover:text-white"
                    >
                      <Sliders className="h-3 w-3" /> Studio
                    </Link>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}

"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  FolderOpen,
  Plus,
  Users,
  GitBranch,
  Trash2,
  ArrowRight,
  GitFork,
  Search,
  Play,
  Square,
  LayoutGrid,
  List,
  Disc3,
  Heart,
  Cpu,
  Sparkles,
  Music,
} from "lucide-react";
import {
  createDefaultProjects,
  deleteProjectFromStore,
  loadBandRooms,
  loadSavedProjects,
  type BandRoom,
  type SavedProject,
} from "@/lib/projects-store";
import {
  loadUserPlugins,
  loadUserPresets,
  type FxPluginDef,
  type FxPreset,
} from "@/lib/plugins-and-presets";
import { BASE_EXPLORE_TRACKS } from "@/lib/catalog-data";
import { usePlayer } from "@/components/yart/global-player";

type LibraryTab = "projects" | "tracks" | "albums" | "collections" | "likes" | "forks" | "bands" | "presets";

const COVERS = [
  "/images/pack-vinyl.jpg",
  "/images/pack-prism.jpg",
  "/images/pack-amber.jpg",
  "/images/pack-drums.jpg",
  "/images/pack-emerald.jpg",
];

export default function LibraryPage() {
  const { currentTrack, isPlaying, toggleTrack } = usePlayer();
  const [tab, setTab] = useState<LibraryTab>("projects");
  const [projects, setProjects] = useState<SavedProject[]>(() => createDefaultProjects());
  const [bands, setBands] = useState<BandRoom[]>([]);
  const [userPlugins, setUserPlugins] = useState<FxPluginDef[]>([]);
  const [userPresets, setUserPresets] = useState<FxPreset[]>([]);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"recent" | "name" | "bpm">("recent");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setProjects(loadSavedProjects());
      setBands(loadBandRooms());
      setUserPlugins(loadUserPlugins());
      setUserPresets(loadUserPresets());
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = projects.filter((p) => {
      if (tab === "forks" && !p.isFork) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.collabCode.toLowerCase().includes(q) ||
        p.genre.toLowerCase().includes(q)
      );
    });
    if (sortBy === "name") list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    if (sortBy === "bpm") list = [...list].sort((a, b) => b.bpm - a.bpm);
    return list;
  }, [projects, tab, search, sortBy]);

  const likedTracks = useMemo(() => BASE_EXPLORE_TRACKS.slice(0, 4), []);

  return (
    <div className="bg-[#f4f6f8] min-h-screen text-[#222529] pb-24">
      {/* BANDLAB LIBRARY HEADER */}
      <section className="border-b border-[#e5e9ee] bg-white">
        <div className="mx-auto max-w-[1280px] px-5 pt-7 pb-0 sm:px-8 space-y-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.02em] text-[#222529]">
                Library
              </h1>
              <p className="text-xs text-[#5d646e] mt-0.5">
                All your Projects, Revisions, Tracks, Albums, Bands, Transferred Presets &amp; Uploaded VSTs — unlimited &amp; free.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/plugins"
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#d5dce3] bg-white px-4 text-xs font-semibold text-[#222529] hover:border-[#3b5bff] hover:text-[#3b5bff]"
              >
                <Sparkles className="h-3.5 w-3.5 text-[#3b5bff]" /> Transfer Preset / VST
              </Link>
              <Link
                href="/studio"
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#3b5bff] px-5 text-xs font-semibold text-white hover:bg-[#2947e6]"
              >
                <Plus className="h-4 w-4" /> New Project
              </Link>
            </div>
          </div>

          {/* EXACT BANDLAB LIBRARY TABS */}
          <div className="flex items-center gap-1 overflow-x-auto">
            {(
              [
                ["projects", `Projects (${projects.length})`, FolderOpen],
                ["tracks", "Tracks", Music],
                ["albums", "Albums", Disc3],
                ["collections", "Collections", LayoutGrid],
                ["likes", `Liked (${likedTracks.length})`, Heart],
                ["forks", "Forked", GitFork],
                ["bands", `Bands (${bands.length})`, Users],
                ["presets", `Presets & VSTs (${userPresets.length + userPlugins.length})`, Cpu],
              ] as const
            ).map(([id, label, Icon]) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTab(id)}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-xs font-semibold transition cursor-pointer ${
                    active
                      ? "border-[#3b5bff] text-[#3b5bff]"
                      : "border-transparent text-[#5d646e] hover:text-[#222529]"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* MAIN LIBRARY CONTENT */}
      <section className="mx-auto max-w-[1280px] px-5 py-7 sm:px-8 space-y-5">
        {(tab === "projects" || tab === "forks" || tab === "tracks") && (
          <>
            {/* BandLab Filter / Search / Sort / Grid-List Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="h-4 w-4 text-[#8d96a5] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter your projects by name, genre, or room code..."
                  className="w-full h-9 rounded-full border border-[#e2e7ec] bg-white pl-9 pr-4 text-xs text-[#222529] focus:border-[#3b5bff] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as "recent" | "name" | "bpm")}
                  className="h-9 rounded-full border border-[#e2e7ec] bg-white px-3.5 text-xs font-medium text-[#222529]"
                >
                  <option value="recent">Sort: Last Modified</option>
                  <option value="name">Sort: Name (A–Z)</option>
                  <option value="bpm">Sort: Tempo (BPM)</option>
                </select>

                <div className="inline-flex rounded-full border border-[#e2e7ec] bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    className={`rounded-full p-1.5 cursor-pointer ${
                      viewMode === "list" ? "bg-[#222529] text-white" : "text-[#5d646e]"
                    }`}
                    aria-label="List view"
                  >
                    <List className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    className={`rounded-full p-1.5 cursor-pointer ${
                      viewMode === "grid" ? "bg-[#222529] text-white" : "text-[#5d646e]"
                    }`}
                    aria-label="Grid view"
                  >
                    <LayoutGrid className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {/* Projects List / Grid */}
            <div className={viewMode === "grid" ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" : "space-y-3"}>
              {filteredProjects.map((proj, idx) => {
                const playingThis = currentTrack?.id === proj.id && isPlaying;
                const cover = COVERS[idx % COVERS.length];
                return (
                  <div
                    key={proj.id}
                    className={`rounded-2xl border border-[#e2e7ec] bg-white p-4 hover:border-[#3b5bff]/40 transition ${
                      viewMode === "list"
                        ? "flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
                        : "flex flex-col justify-between gap-4"
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          toggleTrack({
                            id: proj.id,
                            title: proj.name,
                            artist: proj.collaborators[0]?.name ?? "You",
                            bpm: proj.bpm,
                            seed: idx + 3,
                            cover,
                            genre: proj.genre,
                          })
                        }
                        className="relative h-14 w-14 shrink-0 rounded-xl overflow-hidden group cursor-pointer"
                        aria-label={playingThis ? `Stop ${proj.name}` : `Play ${proj.name}`}
                      >
                        <img src={cover} alt={proj.name} className="h-full w-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 flex items-center justify-center text-white group-hover:bg-[#3b5bff]/80 transition">
                          {playingThis ? <Square className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
                        </div>
                      </button>

                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="truncate text-sm font-semibold text-[#222529]">{proj.name}</h2>
                          <span className="rounded-full bg-[#f0f3f5] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#3b5bff]">
                            {proj.collabCode}
                          </span>
                          {proj.isFork && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                              <GitFork className="h-3 w-3" /> Fork
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#5d646e]">
                          <span className="font-mono">{proj.bpm} BPM · {proj.musicalKey}</span>
                          <span>{proj.tracks.length} tracks</span>
                          <span className="inline-flex items-center gap-1">
                            <GitBranch className="h-3 w-3" /> v{proj.revisions[0]?.version ?? 1} ({proj.revisions.length} revs)
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3 w-3" /> {proj.collaborators.length}
                          </span>
                          <span>{proj.updatedAt}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Link
                        href={`/studio?project=${encodeURIComponent(proj.id)}`}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#222529] px-4 text-xs font-semibold text-white hover:bg-[#3b5bff] transition"
                      >
                        Open in Studio <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                      {projects.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setProjects(deleteProjectFromStore(proj.id))}
                          className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e2e7ec] text-[#5d646e] hover:border-red-300 hover:text-red-600 cursor-pointer"
                          aria-label={`Delete ${proj.name}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {tab === "albums" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { title: "Cobalt Midnight EP", tracks: 4, year: "2026", cover: "/images/pack-vinyl.jpg" },
              { title: "Free Tape Sketches", tracks: 6, year: "2026", cover: "/images/pack-amber.jpg" },
            ].map((alb) => (
              <div key={alb.title} className="rounded-2xl border border-[#e2e7ec] bg-white overflow-hidden">
                <img src={alb.cover} alt={alb.title} className="h-40 w-full object-cover" />
                <div className="p-4 flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-[#222529]">{alb.title}</div>
                    <div className="text-xs text-[#5d646e]">{alb.tracks} tracks · {alb.year}</div>
                  </div>
                  <Link href="/distribution" className="rounded-full bg-[#f0f3f5] px-3 py-1.5 text-xs font-semibold text-[#222529] hover:bg-[#3b5bff] hover:text-white">
                    Distribute
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}

        {tab === "collections" && (
          <div className="rounded-2xl border border-dashed border-[#cfd7e0] bg-white p-10 text-center space-y-3">
            <LayoutGrid className="h-7 w-7 text-[#3b5bff] mx-auto" />
            <div className="text-sm font-semibold text-[#222529]">Curate Track Collections &amp; Playlists</div>
            <p className="text-xs text-[#5d646e] max-w-md mx-auto">
              Save favorite beats from the For You feed into playlists to inspire your next Studio session.
            </p>
            <Link href="/feed" className="inline-flex h-9 items-center rounded-full bg-[#222529] px-5 text-xs font-semibold text-white hover:bg-[#3b5bff]">
              Browse For You Feed
            </Link>
          </div>
        )}

        {tab === "likes" && (
          <div className="space-y-3">
            {likedTracks.map((t) => {
              const playingThis = currentTrack?.id === t.id && isPlaying;
              return (
                <div key={t.id} className="rounded-2xl border border-[#e2e7ec] bg-white p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <img src={t.cover} alt={t.title} className="h-12 w-12 rounded-xl object-cover shrink-0" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[#222529]">{t.title}</div>
                      <div className="text-xs text-[#5d646e]">{t.artist} · {t.genre} · {t.bpm} BPM</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleTrack({ id: t.id, title: t.title, artist: t.artist, bpm: t.bpm, seed: t.seed, cover: t.cover })}
                      className="flex h-9 w-9 items-center justify-center rounded-full bg-[#222529] text-white hover:bg-[#3b5bff] cursor-pointer"
                    >
                      {playingThis ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current ml-0.5" />}
                    </button>
                    <Link
                      href={`/studio?fork=${encodeURIComponent(t.title)}&bpm=${t.bpm}`}
                      className="inline-flex h-9 items-center gap-1 rounded-full border border-[#d5dce3] px-3.5 text-xs font-semibold text-[#222529] hover:border-[#3b5bff] hover:text-[#3b5bff]"
                    >
                      <GitFork className="h-3.5 w-3.5" /> Fork
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {tab === "bands" && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {bands.map((room) => (
              <div key={room.id} className="rounded-2xl border border-[#e2e7ec] bg-white p-5 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-[#f0f3f5] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#3b5bff]">
                      {room.collabCode}
                    </span>
                    <span className="text-[11px] text-emerald-600 font-semibold">{room.lastActive}</span>
                  </div>
                  <h3 className="text-base font-semibold text-[#222529]">{room.name}</h3>
                  <p className="text-xs text-[#5d646e]">{room.description}</p>
                </div>
                <Link
                  href={`/studio?collab=${encodeURIComponent(room.collabCode)}&bpm=${room.bpm}`}
                  className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-[#222529] text-xs font-semibold text-white hover:bg-[#3b5bff]"
                >
                  Enter Collab Studio <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ))}
          </div>
        )}

        {tab === "presets" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="rounded-2xl border border-[#e2e7ec] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#222529]">
                  Transferred BandLab &amp; Custom Presets ({userPresets.length})
                </h2>
                <Link href="/plugins" className="text-xs font-semibold text-[#3b5bff] hover:underline">
                  + Transfer Preset
                </Link>
              </div>
              {userPresets.length === 0 ? (
                <p className="text-xs text-[#5d646e]">
                  No transferred presets yet. Visit Plugins &amp; VST to transfer any BandLab preset link or pedal chain.
                </p>
              ) : (
                userPresets.map((pr) => (
                  <div key={pr.id} className="flex items-center justify-between rounded-xl border border-[#eef1f5] bg-[#f8f9fb] p-3">
                    <div>
                      <div className="text-xs font-semibold text-[#222529]">{pr.name}</div>
                      <div className="text-[11px] text-[#5d646e]">{pr.modules.length} FX pedals</div>
                    </div>
                    <Link
                      href={`/studio?preset=${encodeURIComponent(pr.id)}`}
                      className="rounded-full bg-[#3b5bff] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#2947e6]"
                    >
                      Open in Studio
                    </Link>
                  </div>
                ))
              )}
            </div>

            <div className="rounded-2xl border border-[#e2e7ec] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#222529]">
                  Uploaded VSTs &amp; Custom Plugins ({userPlugins.length})
                </h2>
                <Link href="/plugins" className="text-xs font-semibold text-[#3b5bff] hover:underline">
                  + Upload VST
                </Link>
              </div>
              {userPlugins.length === 0 ? (
                <p className="text-xs text-[#5d646e]">
                  No custom VSTs uploaded yet. Upload .vst3, .dll, .component, .fxp, or .js plugins in the Plugins Hub.
                </p>
              ) : (
                userPlugins.map((pl) => (
                  <div key={pl.id} className="flex items-center justify-between rounded-xl border border-[#eef1f5] bg-[#f8f9fb] p-3">
                    <div>
                      <div className="text-xs font-semibold text-[#222529]">{pl.name}</div>
                      <div className="text-[11px] text-[#5d646e]">{pl.sourceFormat ?? "VST"} · {pl.params.length} params</div>
                    </div>
                    <Link
                      href="/studio"
                      className="rounded-full bg-[#222529] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#3b5bff]"
                    >
                      Use in Studio
                    </Link>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

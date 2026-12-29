/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  FolderOpen,
  Plus,
  Users,
  Trash2,
  Search,
  Play,
  Square,
  Heart,
  Sparkles,
  Lock,
  UserPlus,
  Upload,
  Sliders,
  Music2,
} from "lucide-react";
import {
  createDefaultProjects,
  deleteProjectFromCloud,
  deleteProjectFromStore,
  fetchCloudProjects,
  loadSavedProjects,
  saveProjectToStore,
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
import { useAuth } from "@/components/yart/auth-provider";
import { InviteCollaboratorsModal } from "@/components/yart/invite-collaborators-modal";
import { BandLabImportModal } from "@/components/yart/studio/bandlab-import-modal";

type LibraryFilter = "all" | "mine" | "collab" | "liked" | "presets";

const COVERS = [
  "/images/pack-vinyl.jpg",
  "/images/pack-prism.jpg",
  "/images/pack-amber.jpg",
  "/images/pack-drums.jpg",
  "/images/pack-emerald.jpg",
];

export default function LibraryPage() {
  const { currentTrack, isPlaying, toggleTrack } = usePlayer();
  const { user } = useAuth();
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [projects, setProjects] = useState<SavedProject[]>(() => createDefaultProjects());
  const [userPlugins, setUserPlugins] = useState<FxPluginDef[]>([]);
  const [userPresets, setUserPresets] = useState<FxPreset[]>([]);
  const [search, setSearch] = useState("");
  const [inviteTarget, setInviteTarget] = useState<SavedProject | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setProjects(loadSavedProjects());
      setUserPlugins(loadUserPlugins());
      setUserPresets(loadUserPresets());
      void fetchCloudProjects().then((merged) => {
        if (merged.length > 0) setProjects(merged);
      });
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (filter === "collab" && p.collaborators.length < 2) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.genre.toLowerCase().includes(q) ||
        p.musicalKey.toLowerCase().includes(q)
      );
    });
  }, [projects, filter, search]);

  const likedTracks = useMemo(() => BASE_EXPLORE_TRACKS.slice(0, 5), []);

  const handleDelete = (id: string) => {
    setProjects(deleteProjectFromStore(id));
    void deleteProjectFromCloud(id);
  };

  return (
    <div className="min-h-[calc(100vh-60px)] bg-black text-white pb-24">
      {/* BANDLAB LIBRARY SUB-HEADER (s01.png) */}
      <div className="border-b border-white/10">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 flex items-center gap-6 overflow-x-auto">
          {[
            { id: "all" as const, label: "Projects" },
            { id: "collab" as const, label: "Collaborations" },
            { id: "liked" as const, label: "Liked Music" },
            { id: "presets" as const, label: "Presets & VSTs" },
          ].map((tab) => {
            const active =
              tab.id === "all" ? filter === "all" || filter === "mine" : filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`py-3.5 text-sm font-semibold border-b-2 transition shrink-0 cursor-pointer ${
                  active
                    ? "border-white text-white"
                    : "border-transparent text-white/50 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* MAIN 2-COLUMN BANDLAB LIBRARY WORKSPACE (s01.png) */}
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-8 items-start">
        {/* LEFT SIDEBAR */}
        <aside className="space-y-1">
          {[
            { id: "all" as const, label: "All Projects", icon: Music2 },
            { id: "mine" as const, label: "My Projects", icon: FolderOpen },
            { id: "collab" as const, label: "Collaborations", icon: Users },
            { id: "liked" as const, label: "Liked Music", icon: Heart },
            { id: "presets" as const, label: "Presets & VSTs", icon: Sparkles },
          ].map((item) => {
            const Icon = item.icon;
            const active = filter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setFilter(item.id)}
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition cursor-pointer ${
                  active ? "bg-[#1a1a22] text-white" : "text-white/65 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </aside>

        {/* CENTER CONTENT */}
        <div className="max-w-3xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-base font-bold text-white">
              {filter === "liked"
                ? "Liked Music"
                : filter === "presets"
                  ? "My Presets & Uploaded VSTs"
                  : filter === "collab"
                    ? "Collaborations"
                    : "All Projects"}
            </h1>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setImportOpen(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-[#14141a] px-4 text-xs font-semibold text-white hover:border-[#a855f7] cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5 text-[#a855f7]" />
                Import BandLab
              </button>
              <Link
                href="/studio"
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-semibold text-black hover:bg-white/90"
              >
                <Plus className="h-4 w-4" />
                New
              </Link>
            </div>
          </div>

          {/* Dark Search Bar */}
          <div className="relative">
            <Search className="h-4 w-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search"
              className="w-full h-10 rounded-xl bg-[#16161c] border border-white/10 pl-10 pr-4 text-sm text-white placeholder:text-white/40 focus:border-[#a855f7] focus:outline-none"
            />
          </div>

          {/* LIST VIEWS */}
          {filter === "liked" ? (
            <div className="divide-y divide-white/10">
              {likedTracks.map((t) => {
                const playing = currentTrack?.id === t.id && isPlaying;
                return (
                  <div
                    key={t.id}
                    className="flex items-center justify-between gap-3 py-3 px-2 rounded-xl hover:bg-[#14141a] transition"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <button
                        type="button"
                        onClick={() =>
                          toggleTrack({
                            id: t.id,
                            title: t.title,
                            artist: t.artist,
                            bpm: t.bpm,
                            seed: t.seed,
                            cover: t.cover,
                            genre: t.genre,
                          })
                        }
                        className="relative h-12 w-12 rounded-lg overflow-hidden shrink-0 cursor-pointer"
                      >
                        <img src={t.cover} alt={t.title} className="h-full w-full object-cover" />
                        <span className="absolute inset-0 bg-black/45 flex items-center justify-center text-white">
                          {playing ? <Square className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
                        </span>
                      </button>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-white">{t.title}</div>
                        <div className="truncate text-xs text-white/50">
                          {t.artist} · {t.bpm} BPM · {t.genre}
                        </div>
                      </div>
                    </div>
                    <Link
                      href={`/studio?fork=${encodeURIComponent(t.title)}&bpm=${t.bpm}`}
                      className="rounded-full border border-white/15 px-3.5 py-1.5 text-xs font-semibold text-white hover:border-[#a855f7]"
                    >
                      Open in Studio
                    </Link>
                  </div>
                );
              })}
            </div>
          ) : filter === "presets" ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-white/50">
                  Saved Presets ({userPresets.length}) &amp; Uploaded VSTs ({userPlugins.length})
                </span>
                <Link
                  href="/plugins"
                  className="text-xs font-semibold text-[#a855f7] hover:underline"
                >
                  Open Plugins &amp; Preset Transfer &rarr;
                </Link>
              </div>
              {userPresets.length === 0 && userPlugins.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-white/15 bg-[#111116] p-8 text-center">
                  <Sparkles className="mx-auto h-6 w-6 text-[#a855f7]" />
                  <p className="mt-2 text-sm font-semibold text-white">No custom presets or VSTs yet</p>
                  <p className="mt-1 text-xs text-white/50">
                    Transfer a BandLab preset or upload a VST/plugin from the Plugins page or inside Studio.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {userPresets.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-[#14141a] px-4 py-3"
                    >
                      <div>
                        <div className="text-sm font-semibold text-white">{p.name}</div>
                        <div className="text-xs text-white/50">
                          {p.category} · {p.modules.length} effects
                        </div>
                      </div>
                      <Link
                        href={`/studio?preset=${encodeURIComponent(p.id)}`}
                        className="rounded-full bg-[#7c3aed] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#6d28d9]"
                      >
                        Load in Studio
                      </Link>
                    </div>
                  ))}
                  {userPlugins.map((pl) => (
                    <div
                      key={pl.id}
                      className="flex items-center justify-between rounded-xl border border-white/10 bg-[#14141a] px-4 py-3"
                    >
                      <div>
                        <div className="text-sm font-semibold text-white">{pl.name}</div>
                        <div className="text-xs text-white/50">{pl.sourceFormat ?? "Custom VST"}</div>
                      </div>
                      <Link
                        href="/studio"
                        className="rounded-full border border-white/15 px-3.5 py-1.5 text-xs font-semibold text-white hover:border-[#a855f7]"
                      >
                        Use in Studio
                      </Link>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="divide-y divide-white/10">
              {filteredProjects.map((proj, idx) => (
                <div
                  key={proj.id}
                  className="flex items-center justify-between gap-3 py-3 px-2 rounded-xl hover:bg-[#14141a] transition group"
                >
                  <Link
                    href={`/projects/${encodeURIComponent(proj.id)}`}
                    className="flex items-center gap-3.5 min-w-0 flex-1"
                  >
                    <img
                      src={COVERS[idx % COVERS.length]}
                      alt={proj.name}
                      className="h-12 w-12 rounded-lg object-cover shrink-0 border border-white/10"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-white group-hover:text-[#c084fc] transition">
                          {proj.name}
                        </span>
                        <Lock className="h-3 w-3 text-rose-400/80 shrink-0" />
                      </div>
                      <div className="truncate text-xs text-white/50 mt-0.5">
                        {user ? user.handle : proj.collaborators[0]?.handle.replace("@", "") ?? "you"}
                        {proj.collaborators.length > 1 ? ` + ${proj.collaborators.length - 1} other` : ""} · {proj.updatedAt} · {proj.bpm} BPM
                      </div>
                    </div>
                  </Link>

                  <div className="flex items-center gap-2 shrink-0">
                    <div className="hidden sm:flex items-center -space-x-1.5 mr-1">
                      {proj.collaborators.slice(0, 3).map((c) => (
                        <span
                          key={c.id}
                          title={c.name}
                          className="flex h-6 w-6 items-center justify-center rounded-full border border-black text-[10px] font-bold text-white"
                          style={{ backgroundColor: c.color }}
                        >
                          {c.name.slice(0, 1)}
                        </span>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => setInviteTarget(proj)}
                      title="Invite collaborators by username"
                      className="inline-flex h-8 items-center gap-1 rounded-full border border-white/15 bg-[#1a1a22] px-3 text-xs font-medium text-white/90 hover:border-[#a855f7] cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5 text-[#c084fc]" />
                      <span className="hidden sm:inline">Invite</span>
                    </button>

                    <Link
                      href={`/studio?project=${encodeURIComponent(proj.id)}`}
                      className="inline-flex h-8 items-center gap-1 rounded-full bg-[#241645] px-3 text-xs font-semibold text-white hover:bg-[#7c3aed]"
                    >
                      <Sliders className="h-3 w-3" />
                      Studio
                    </Link>

                    <button
                      type="button"
                      onClick={() => handleDelete(proj.id)}
                      aria-label={`Delete ${proj.name}`}
                      className="p-1.5 text-white/40 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <InviteCollaboratorsModal
        projectId={inviteTarget?.id ?? ""}
        projectName={inviteTarget?.name ?? ""}
        collabCode={inviteTarget?.collabCode}
        bpm={inviteTarget?.bpm}
        musicalKey={inviteTarget?.musicalKey}
        tracks={inviteTarget?.tracks}
        open={Boolean(inviteTarget)}
        onClose={() => setInviteTarget(null)}
        onCloudProjectLinked={(cloudId, cloudCode) => {
          if (!inviteTarget) return;
          const updated: SavedProject = {
            ...inviteTarget,
            id: cloudId,
            collabCode: cloudCode,
          };
          setInviteTarget(updated);
          setProjects(saveProjectToStore(updated));
        }}
      />

      <BandLabImportModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImportComplete={({ projectName: nextName, bpm: nextBpm, tracks }) => {
          const newId = `proj-imp-${Date.now()}`;
          const newProj: SavedProject = {
            id: newId,
            name: nextName || "Imported BandLab Project",
            collabCode: `YART-${1000 + projects.length}`,
            bpm: nextBpm || 120,
            musicalKey: "C Minor",
            genre: "Imported",
            updatedAt: "Just now",
            collaborators: createDefaultProjects()[0].collaborators.slice(0, 1),
            comments: [],
            revisions: [],
            tracks,
          };
          setProjects(saveProjectToStore(newProj));
          window.location.href = `/studio?project=${encodeURIComponent(newId)}`;
        }}
      />
    </div>
  );
}

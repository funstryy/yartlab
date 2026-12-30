/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AudioLines,
  CloudUpload,
  Disc3,
  FileAudio,
  FolderOpen,
  Grid2x2,
  Link2,
  LogOut,
  Mic,
  Music,
  Piano,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Shield,
  Sliders,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/components/yart/auth-provider";
import { isAdminUser } from "@/lib/admin";
import {
  deleteProjectFromStore,
  fetchCloudProjects,
  loadSavedProjects,
  saveProjectToStore,
  syncProjectToCloud,
  type DawTrack,
  type SavedProject,
} from "@/lib/projects-store";
import {
  DEFAULT_WITANE_PREFS,
  loadWitanePrefs,
  type WitanePrefs,
} from "@/lib/witane-theme";
import {
  WitaneSettingsMenu,
  WitaneSettingsModalHost,
  applyWitaneThemeToDom,
  type SettingsModalKind,
} from "@/components/yart/witane-settings-modals";
import { BandLabImportModal } from "@/components/yart/studio/bandlab-import-modal";

type LibraryTab = "all" | "collabs" | "deleted";
type SortMode = "newest" | "name" | "longest";

const TRASH_KEY = "yartlab_deleted_projects_v1";

function loadDeletedProjects(): SavedProject[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(TRASH_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedProject[]) : [];
  } catch {
    return [];
  }
}

function saveDeletedProjects(items: SavedProject[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TRASH_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

function estimateProjectBars(p: SavedProject): number {
  let maxBar = 8;
  for (const t of p.tracks ?? []) {
    for (const c of t.clips ?? []) {
      maxBar = Math.max(maxBar, c.startBar + c.lengthBars);
    }
  }
  return maxBar;
}

export function WitaneLibrary() {
  const router = useRouter();
  const { user, signOut } = useAuth();
  const [prefs, setPrefs] = useState<WitanePrefs>(DEFAULT_WITANE_PREFS);
  const [projects, setProjects] = useState<SavedProject[]>([]);
  const [deletedProjects, setDeletedProjects] = useState<SavedProject[]>([]);
  const [activeTab, setActiveTab] = useState<LibraryTab>("all");
  const [sortMode, setSortMode] = useState<SortMode>("newest");
  const [searchQuery, setSearchQuery] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<SettingsModalKind>(null);
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);
  const [bandLabOpen, setBandLabOpen] = useState(false);
  const [collabModalOpen, setCollabModalOpen] = useState(false);
  const [collabInput, setCollabInput] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isAdmin = isAdminUser(user);

  const flashToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  };

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      const loadedPrefs = loadWitanePrefs();
      setPrefs(loadedPrefs);
      applyWitaneThemeToDom(loadedPrefs.theme);
      setProjects(loadSavedProjects());
      setDeletedProjects(loadDeletedProjects());
    });

    void fetchCloudProjects().then((cloud) => {
      if (!active || cloud.length === 0) return;
      setProjects((prev) => {
        const byId = new Map<string, SavedProject>();
        for (const p of prev) byId.set(p.id, p);
        for (const p of cloud) byId.set(p.id, p);
        return Array.from(byId.values());
      });
    });

    return () => {
      active = false;
    };
  }, []);

  const filteredSongs = useMemo(() => {
    const base =
      activeTab === "deleted"
        ? deletedProjects
        : activeTab === "collabs"
          ? projects.filter((p) => (p.collaborators?.length ?? 0) > 1 || Boolean(p.collabCode))
          : projects;

    const q = searchQuery.trim().toLowerCase();
    const matched = q
      ? base.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            (p.musicalKey ?? "").toLowerCase().includes(q),
        )
      : [...base];

    if (sortMode === "name") {
      matched.sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortMode === "longest") {
      matched.sort((a, b) => estimateProjectBars(b) - estimateProjectBars(a));
    }
    return matched;
  }, [activeTab, deletedProjects, projects, searchQuery, sortMode]);

  const handleStartNew = (starterKind: "voice" | "instrument" | "drums" | "sampler" | "audio") => {
    setNewProjectModalOpen(false);
    router.push(`/studio?new=1&track=${starterKind}`);
  };

  const handleMoveToTrash = (proj: SavedProject) => {
    deleteProjectFromStore(proj.id);
    setProjects((prev) => prev.filter((p) => p.id !== proj.id));
    const nextDeleted = [proj, ...deletedProjects.filter((p) => p.id !== proj.id)];
    setDeletedProjects(nextDeleted);
    saveDeletedProjects(nextDeleted);
    flashToast(`Moved "${proj.name}" to Deleted`);
  };

  const handleRestore = (proj: SavedProject) => {
    saveProjectToStore(proj);
    setProjects((prev) => [proj, ...prev.filter((p) => p.id !== proj.id)]);
    const nextDeleted = deletedProjects.filter((p) => p.id !== proj.id);
    setDeletedProjects(nextDeleted);
    saveDeletedProjects(nextDeleted);
    flashToast(`Restored "${proj.name}"`);
  };

  const handlePermanentDelete = (proj: SavedProject) => {
    const nextDeleted = deletedProjects.filter((p) => p.id !== proj.id);
    setDeletedProjects(nextDeleted);
    saveDeletedProjects(nextDeleted);
    flashToast(`Permanently deleted "${proj.name}"`);
  };

  const handleOpenProjectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    try {
      if (file.name.endsWith(".json")) {
        const text = await file.text();
        const parsed = JSON.parse(text) as Partial<SavedProject>;
        const newId = `proj-file-${Date.now()}`;
        const imported: SavedProject = {
          id: newId,
          name: parsed.name || file.name.replace(/\.json$/i, ""),
          genre: parsed.genre || "Hip-Hop",
          bpm: parsed.bpm || 120,
          musicalKey: parsed.musicalKey || "C Minor",
          updatedAt: "Just now",
          tracks: Array.isArray(parsed.tracks) ? parsed.tracks : [],
          revisions: parsed.revisions ?? [],
          collaborators: parsed.collaborators ?? [],
          comments: parsed.comments ?? [],
          collabCode: parsed.collabCode || `YART-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
        };
        saveProjectToStore(imported);
        void syncProjectToCloud(imported);
        router.push(`/studio?project=${encodeURIComponent(newId)}`);
      } else {
        router.push(`/studio?new=1&track=audio`);
      }
    } catch {
      flashToast("Could not read that project file.");
    }
  };

  const handleBandLabImported = ({
    projectName,
    bpm,
    tracks,
  }: {
    projectName?: string;
    bpm?: number;
    tracks: DawTrack[];
  }) => {
    const newId = `proj-bl-${Date.now()}`;
    const imported: SavedProject = {
      id: newId,
      name: projectName || "BandLab Imported Project",
      genre: "Hip-Hop",
      bpm: bpm ?? 120,
      musicalKey: "C Minor",
      updatedAt: "Just now",
      tracks,
      revisions: [],
      collaborators: [],
      comments: [],
      collabCode: `YART-${Math.random().toString(36).slice(2, 6).toUpperCase()}`,
    };
    saveProjectToStore(imported);
    void syncProjectToCloud(imported);
    setProjects((prev) => [imported, ...prev]);
    setBandLabOpen(false);
    router.push(`/studio?project=${encodeURIComponent(newId)}`);
  };

  const handleJoinCollab = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = collabInput.trim();
    if (!raw) return;
    const match = raw.match(/collab=([^&\s]+)/i);
    const code = match ? match[1] : raw;
    setCollabModalOpen(false);
    router.push(`/studio?collab=${encodeURIComponent(code)}`);
  };

  return (
    <div className="relative flex min-h-screen flex-col bg-[var(--wl-bg)] text-[var(--wl-text)] select-none">
      {prefs.scanlines && (
        <div className="witane-scanlines pointer-events-none fixed inset-0 z-[120] opacity-50" />
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.yartlab.json,audio/*"
        className="hidden"
        onChange={handleOpenProjectFile}
      />

      {/* TOP HEADER BAR (Matches WitAnE-Studio Library bar) */}
      <header className="flex h-11 shrink-0 items-center justify-between border-b border-[var(--wl-border)]/70 bg-[var(--wl-bar)] px-3">
        <div className="flex items-center gap-2.5">
          <img
            src="/images/yartlab-mark.png"
            alt="YartLab"
            className="h-7 w-7 rounded-md object-contain"
          />
          <span className="text-[16px] font-bold tracking-tight">
            Yart<span className="text-[var(--wl-accent)]">Lab</span>
          </span>
          <span className="hidden sm:inline-flex items-center rounded border border-[var(--wl-border)] bg-[var(--wl-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--wl-accent)]">
            Cashout Studio 3.0
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isAdmin && (
            <Link
              href="/admin"
              className="inline-flex items-center gap-1 rounded-md border border-amber-400/60 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-amber-500/25 transition"
            >
              <Shield className="h-3.5 w-3.5" />
              Admin
            </Link>
          )}
          <Link
            href="/studio"
            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--wl-accent)] px-3 py-1 text-[12px] font-bold text-[var(--wl-accent-ink)] hover:brightness-110 transition sm:hidden"
          >
            <Play className="h-3 w-3 fill-current" /> Studio
          </Link>
          {user && (
            <div className="hidden sm:flex items-center gap-2 rounded-md border border-[var(--wl-border)]/70 bg-[var(--wl-surface)] px-2.5 py-1 text-[11px]">
              <span className="font-semibold text-[var(--wl-text)]">@{user.handle}</span>
              <button
                type="button"
                onClick={() => void signOut()}
                title="Sign out"
                className="text-[var(--wl-text-dim)] hover:text-rose-300 cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={() => setSettingsOpen((v) => !v)}
            aria-label="Settings"
            className="flex h-8 w-8 items-center justify-center rounded-md border border-[var(--wl-border)] bg-[var(--wl-panel)] text-[var(--wl-text)] hover:border-[var(--wl-accent)] hover:text-[var(--wl-accent)] transition cursor-pointer"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* BODY: Desktop Sidebar + Main Content */}
      <div className="flex flex-1 min-h-0">
        {/* LEFT SIDEBAR (Desktop) */}
        <aside className="hidden sm:flex w-52 shrink-0 flex-col justify-between border-r border-[var(--wl-border)]/60 bg-[var(--wl-surface)] p-3">
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => setNewProjectModalOpen(true)}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[var(--wl-accent)] text-[13px] font-bold text-[var(--wl-accent-ink)] shadow-[0_0_18px_rgba(31,216,238,0.28)] hover:brightness-110 transition cursor-pointer"
            >
              <Plus className="h-4 w-4 stroke-[2.8]" /> New project
            </button>

            <nav className="space-y-1">
              {[
                { id: "all" as const, label: "All songs", icon: AudioLines },
                { id: "collabs" as const, label: "Collabs", icon: Users },
                { id: "deleted" as const, label: "Deleted", icon: Trash2 },
              ].map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`flex w-full items-center gap-2.5 rounded-md px-3 py-2 text-[12px] font-semibold transition cursor-pointer ${
                      active
                        ? "border border-[var(--wl-accent)]/70 bg-[var(--wl-panel)] text-[var(--wl-text)]"
                        : "border border-transparent text-[var(--wl-text-muted)] hover:bg-[var(--wl-panel)]/50 hover:text-[var(--wl-text)]"
                    }`}
                  >
                    <Icon className="h-4 w-4 text-[var(--wl-accent)]" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="border-t border-[var(--wl-border)]/40 pt-3 space-y-1">
              <button
                type="button"
                onClick={() => setBandLabOpen(true)}
                className="flex w-full items-center gap-2.5 rounded-md px-3 py-1.5 text-[12px] text-[var(--wl-text-muted)] hover:bg-[var(--wl-panel)]/60 hover:text-[var(--wl-text)] transition cursor-pointer"
              >
                <CloudUpload className="h-4 w-4 text-[var(--wl-accent)]" />
                <span>Import from BandLab</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center gap-2.5 rounded-md px-3 py-1.5 text-[12px] text-[var(--wl-text-muted)] hover:bg-[var(--wl-panel)]/60 hover:text-[var(--wl-text)] transition cursor-pointer"
              >
                <FolderOpen className="h-4 w-4 text-[var(--wl-accent)]" />
                <span>Open a project file</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveModal("fl-guide")}
                className="flex w-full items-center gap-2.5 rounded-md px-3 py-1.5 text-[12px] text-[var(--wl-text-muted)] hover:bg-[var(--wl-panel)]/60 hover:text-[var(--wl-text)] transition cursor-pointer"
              >
                <Music className="h-4 w-4 text-[var(--wl-accent)]" />
                <span>From FL Studio</span>
              </button>
              <button
                type="button"
                onClick={() => setCollabModalOpen(true)}
                className="flex w-full items-center gap-2.5 rounded-md px-3 py-1.5 text-[12px] text-[var(--wl-text-muted)] hover:bg-[var(--wl-panel)]/60 hover:text-[var(--wl-text)] transition cursor-pointer"
              >
                <Link2 className="h-4 w-4 text-[var(--wl-accent)]" />
                <span>Open a collab link</span>
              </button>
            </div>
          </div>

          <div className="space-y-1.5 pt-4 border-t border-[var(--wl-border)]/40">
            <Link
              href="/studio"
              className="flex w-full items-center justify-center gap-2 rounded-md border border-[var(--wl-border)] bg-[var(--wl-panel)] py-2 text-[12px] font-semibold text-[var(--wl-text)] hover:border-[var(--wl-accent)] transition"
            >
              <Sliders className="h-3.5 w-3.5 text-[var(--wl-accent)]" />
              Open Studio DAW
            </Link>
            <div className="text-center text-[10px] text-[var(--wl-text-dim)]">
              YartLab · Cashout Studio 3.0.0
            </div>
          </div>
        </aside>

        {/* MAIN LIBRARY AREA */}
        <section className="flex flex-1 flex-col min-w-0 p-4 pb-20 sm:pb-4">
          {/* Search + Sort Bar */}
          <div className="flex flex-wrap items-center gap-2 mb-5">
            <div className="relative flex-1 min-w-[180px] max-w-xs">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--wl-text-dim)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search songs"
                className="h-8 w-full rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] pl-8 pr-3 text-[12px] text-[var(--wl-text)] placeholder:text-[var(--wl-text-dim)] outline-none focus:border-[var(--wl-accent)]"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {(["newest", "name", "longest"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSortMode(m)}
                  className={`h-8 rounded-md border px-3 text-[12px] font-semibold capitalize transition cursor-pointer ${
                    sortMode === m
                      ? "border-[var(--wl-accent)] bg-[var(--wl-accent)] text-[var(--wl-accent-ink)]"
                      : "border-[var(--wl-border)] bg-[var(--wl-panel)] text-[var(--wl-text-muted)] hover:text-[var(--wl-text)]"
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>

            {/* Mobile extra pills */}
            <div className="flex sm:hidden items-center gap-1.5">
              {(["all", "collabs", "deleted"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setActiveTab(t)}
                  className={`h-7 rounded-md border px-2.5 text-[11px] font-semibold capitalize ${
                    activeTab === t
                      ? "border-[var(--wl-accent)] bg-[var(--wl-panel-alt)] text-[var(--wl-accent)]"
                      : "border-[var(--wl-border)]/70 bg-[var(--wl-surface)] text-[var(--wl-text-muted)]"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <span className="ml-auto text-[11px] font-mono text-[var(--wl-text-dim)]">
              {filteredSongs.length} {filteredSongs.length === 1 ? "song" : "songs"}
            </span>
          </div>

          {/* Songs Grid or Empty State */}
          {filteredSongs.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center text-center px-4 py-12">
              <img
                src="/images/yartlab-mark.png"
                alt="YartLab"
                className="h-24 w-24 rounded-2xl object-contain mb-4 drop-shadow-[0_0_24px_rgba(31,216,238,0.28)]"
              />
              <h2 className="text-[18px] font-bold text-[var(--wl-text)]">
                {activeTab === "deleted"
                  ? "Nothing deleted"
                  : activeTab === "collabs"
                    ? "No collabs yet"
                    : "Your songs will live here"}
              </h2>
              <p className="mt-1 text-[12px] text-[var(--wl-text-muted)]">
                {activeTab === "deleted"
                  ? "Deleted songs appear here so you can restore them."
                  : activeTab === "collabs"
                    ? "Start a project and invite friends to collaborate live."
                    : "Start one, or bring in the ones you have"}
              </p>
              {activeTab !== "deleted" && (
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setNewProjectModalOpen(true)}
                    className="h-9 rounded-md bg-[var(--wl-accent)] px-6 text-[12px] font-bold text-[var(--wl-accent-ink)] hover:brightness-110 transition cursor-pointer"
                  >
                    New project
                  </button>
                  <button
                    type="button"
                    onClick={() => setBandLabOpen(true)}
                    className="h-9 rounded-md border border-[var(--wl-border)] bg-[var(--wl-panel)] px-5 text-[12px] font-semibold text-[var(--wl-text)] hover:border-[var(--wl-accent)] transition cursor-pointer"
                  >
                    Import from BandLab
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {filteredSongs.map((proj) => {
                const trackCount = proj.tracks?.length ?? 0;
                const clipCount = (proj.tracks ?? []).reduce((acc, t) => acc + (t.clips?.length ?? 0), 0);
                return (
                  <div
                    key={proj.id}
                    className="group flex flex-col justify-between rounded-lg border border-[var(--wl-border)]/80 bg-[var(--wl-panel)]/90 p-3.5 hover:border-[var(--wl-accent)] transition"
                  >
                    <div className="flex items-start gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[var(--wl-border)] bg-[var(--wl-surface)]">
                        <img
                          src="/images/yartlab-mark.png"
                          alt=""
                          className="h-8 w-8 object-contain"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14px] font-bold text-[var(--wl-text)]">
                          {proj.name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[var(--wl-text-muted)]">
                          <span className="font-mono text-[var(--wl-accent)]">{proj.bpm} BPM</span>
                          <span>·</span>
                          <span>{proj.musicalKey || "C Minor"}</span>
                          <span>·</span>
                          <span>{trackCount} tracks · {clipCount} clips</span>
                        </div>
                        <div className="mt-1 text-[10px] text-[var(--wl-text-dim)]">
                          Updated {proj.updatedAt || "Recently"}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2 border-t border-[var(--wl-border)]/40 pt-2.5">
                      {activeTab === "deleted" ? (
                        <>
                          <button
                            type="button"
                            onClick={() => handleRestore(proj)}
                            className="inline-flex items-center gap-1.5 rounded-md bg-[var(--wl-accent)] px-3 py-1 text-[11px] font-bold text-[var(--wl-accent-ink)] cursor-pointer"
                          >
                            <RotateCcw className="h-3.5 w-3.5" /> Restore
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePermanentDelete(proj)}
                            className="inline-flex items-center gap-1 rounded-md border border-rose-500/50 bg-rose-950/40 px-2.5 py-1 text-[11px] font-semibold text-rose-200 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Delete forever
                          </button>
                        </>
                      ) : (
                        <>
                          <div className="flex items-center gap-1.5">
                            <Link
                              href={`/studio?project=${encodeURIComponent(proj.id)}`}
                              className="inline-flex items-center gap-1.5 rounded-md bg-[var(--wl-accent)] px-3 py-1 text-[11px] font-bold text-[var(--wl-accent-ink)] hover:brightness-110 transition"
                            >
                              <Play className="h-3 w-3 fill-current" /> Open in Studio
                            </Link>
                            <Link
                              href={`/projects/${encodeURIComponent(proj.id)}`}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-2.5 py-1 text-[11px] font-semibold text-[var(--wl-text-muted)] hover:text-[var(--wl-text)] transition"
                            >
                              Overview
                            </Link>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleMoveToTrash(proj)}
                            title="Move to Deleted"
                            className="rounded-md p-1.5 text-[var(--wl-text-dim)] hover:bg-rose-950/50 hover:text-rose-300 transition cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* MOBILE BOTTOM BAR (390px layout matching WitAnE mobile) */}
      <div className="fixed bottom-0 inset-x-0 z-40 flex sm:hidden items-center justify-around border-t border-[var(--wl-border)] bg-[var(--wl-bar)] px-4 py-2.5">
        <button
          type="button"
          onClick={() => setBandLabOpen(true)}
          className="flex flex-col items-center gap-0.5 text-[10px] font-semibold text-[var(--wl-text-muted)]"
        >
          <CloudUpload className="h-4 w-4 text-[var(--wl-accent)]" />
          Import
        </button>
        <button
          type="button"
          onClick={() => setNewProjectModalOpen(true)}
          className="flex h-11 w-11 items-center justify-center rounded-full bg-[var(--wl-accent)] text-[var(--wl-accent-ink)] shadow-lg"
          aria-label="New project"
        >
          <Plus className="h-6 w-6 stroke-[2.8]" />
        </button>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex flex-col items-center gap-0.5 text-[10px] font-semibold text-[var(--wl-text-muted)]"
        >
          <FolderOpen className="h-4 w-4 text-[var(--wl-accent)]" />
          Open file
        </button>
      </div>

      {/* NEW PROJECT MODAL (Matches WitAnE-Studio New Project picker) */}
      {newProjectModalOpen && (
        <div
          className="fixed inset-0 z-[145] flex items-center justify-center bg-black/70 p-4 backdrop-blur-[2px]"
          onClick={() => setNewProjectModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-[var(--wl-border)] bg-[var(--wl-panel)] p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-[var(--wl-text)]">Start a new project</h3>
                <p className="text-[11px] text-[var(--wl-text-muted)]">Choose your first track in YartLab Studio</p>
              </div>
              <button
                type="button"
                onClick={() => setNewProjectModalOpen(false)}
                className="rounded p-1 text-[var(--wl-text-muted)] hover:bg-[var(--wl-panel-alt)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {[
                { label: "Voice", sub: "Record, tune & FX", icon: Mic, color: "#1FD8EE", onClick: () => handleStartNew("voice") },
                { label: "Instrument", sub: "Keys, synth, bass", icon: Piano, color: "#F59E0B", onClick: () => handleStartNew("instrument") },
                { label: "Drum machine", sub: "8-lane step beats", icon: Disc3, color: "#F97316", onClick: () => handleStartNew("drums") },
                { label: "Sampler", sub: "16-pad chop & play", icon: Grid2x2, color: "#C084FC", onClick: () => handleStartNew("sampler") },
                { label: "Audio or MIDI", sub: "WAV, MP3, M4A", icon: FileAudio, color: "#22C55E", onClick: () => handleStartNew("audio") },
                {
                  label: "From BandLab",
                  sub: "1-click song import",
                  icon: CloudUpload,
                  color: "#38BDF8",
                  onClick: () => {
                    setNewProjectModalOpen(false);
                    setBandLabOpen(true);
                  },
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.label}
                    type="button"
                    onClick={card.onClick}
                    className="flex flex-col items-start gap-2 rounded-lg border border-[var(--wl-border)]/80 bg-[var(--wl-surface)] p-3 text-left hover:border-[var(--wl-accent)] hover:bg-[var(--wl-panel-alt)] transition cursor-pointer"
                  >
                    <div
                      className="flex h-8 w-8 items-center justify-center rounded-md"
                      style={{ backgroundColor: `${card.color}22`, color: card.color }}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-[12px] font-bold text-[var(--wl-text)]">{card.label}</div>
                      <div className="text-[10px] text-[var(--wl-text-dim)]">{card.sub}</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 border-t border-[var(--wl-border)]/50 pt-3">
              <button
                type="button"
                onClick={() => {
                  setNewProjectModalOpen(false);
                  fileInputRef.current?.click();
                }}
                className="rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-3 py-1.5 text-[11px] font-semibold hover:border-[var(--wl-accent)] cursor-pointer"
              >
                Open a project file...
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewProjectModalOpen(false);
                  setActiveModal("fl-guide");
                }}
                className="rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-3 py-1.5 text-[11px] font-semibold hover:border-[var(--wl-accent)] cursor-pointer"
              >
                From FL Studio...
              </button>
              <button
                type="button"
                onClick={() => {
                  setNewProjectModalOpen(false);
                  setCollabModalOpen(true);
                }}
                className="rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-3 py-1.5 text-[11px] font-semibold hover:border-[var(--wl-accent)] cursor-pointer"
              >
                Open a collab link...
              </button>
            </div>
          </div>
        </div>
      )}

      {/* COLLAB LINK MODAL */}
      {collabModalOpen && (
        <div
          className="fixed inset-0 z-[145] flex items-center justify-center bg-black/70 p-4"
          onClick={() => setCollabModalOpen(false)}
        >
          <form
            onSubmit={handleJoinCollab}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-xl border border-[var(--wl-border)] bg-[var(--wl-panel)] p-4 space-y-3 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold">Open a collab link</span>
              <button type="button" onClick={() => setCollabModalOpen(false)} className="cursor-pointer">
                <X className="h-4 w-4 text-[var(--wl-text-muted)]" />
              </button>
            </div>
            <input
              type="text"
              value={collabInput}
              onChange={(e) => setCollabInput(e.target.value)}
              placeholder="Paste collab code or link (e.g. YART-AB12)"
              className="w-full rounded-md border border-[var(--wl-border)] bg-[var(--wl-surface)] px-3 py-2 text-xs outline-none focus:border-[var(--wl-accent)]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCollabModalOpen(false)}
                className="rounded-md border border-[var(--wl-border)] px-3 py-1.5 text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-[var(--wl-accent)] px-4 py-1.5 text-xs font-bold text-[var(--wl-accent-ink)] cursor-pointer"
              >
                Join session
              </button>
            </div>
          </form>
        </div>
      )}

      <WitaneSettingsMenu
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        prefs={prefs}
        onUpdatePrefs={setPrefs}
        onOpenModal={(m) => setActiveModal(m)}
      />

      <WitaneSettingsModalHost
        modal={activeModal}
        onClose={() => setActiveModal(null)}
        prefs={prefs}
        onUpdatePrefs={setPrefs}
        onOpenBandLabImport={() => setBandLabOpen(true)}
      />

      <BandLabImportModal
        open={bandLabOpen}
        onClose={() => setBandLabOpen(false)}
        onImportComplete={handleBandLabImported}
      />

      {toast && (
        <div className="fixed bottom-5 right-5 z-[160] rounded-lg border border-[var(--wl-accent)] bg-[var(--wl-panel)] px-4 py-2 text-xs font-semibold text-[var(--wl-text)] shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

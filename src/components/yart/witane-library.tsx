/* eslint-disable @next/next/no-img-element */
"use client";

import { DAW_LOGO, DAW_NAME } from "@/config/brand";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { cleanupImportedAudio, exportProjectFile, importProjectFile } from "@/lib/project-file";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CloudUpload,
  Disc3,
  FileAudio,
  FolderOpen,
  Grid2x2,
  Mic,
  Piano,
  Play,
  Plus,
  RotateCcw,
  Settings,
  Trash2,
  X,
} from "lucide-react";
import {
  DEFAULT_FX,
  deleteProjectFromStore,
  loadSavedProjects,
  saveProjectToStore,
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

type LibraryTab = "all" | "deleted";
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

function projectSeconds(p: SavedProject): number {
  let maxBar = 0;
  for (const t of p.tracks ?? []) {
    for (const c of t.clips ?? []) {
      maxBar = Math.max(maxBar, c.startBar + c.lengthBars);
    }
  }
  const [beats, unit] = (p.timeSig ?? "4 / 4").split("/").map(Number);
  return maxBar * (beats * 4 / unit) * 60 / p.bpm;
}

export function WitaneLibrary() {
  const router = useRouter();
  const [prefs, setPrefs] = useState<WitanePrefs>(DEFAULT_WITANE_PREFS);
  const [projects, setProjects] = useState<SavedProject[]>([]);
  const [deletedProjects, setDeletedProjects] = useState<SavedProject[]>([]);
  const [activeTab, setActiveTab] = useState<LibraryTab>("all");
  const [sortMode, setSortMode] = useState<SortMode>("newest");
  const [searchQuery, setSearchQuery] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<SettingsModalKind>(null);
  const [newProjectModalOpen, setNewProjectModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const mediaInput = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);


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

    return () => {
      active = false;
    };
  }, []);

  const filteredSongs = useMemo(() => {
    const base =
      activeTab === "deleted"
        ? deletedProjects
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
      matched.sort((a, b) => projectSeconds(b) - projectSeconds(a));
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

  const startFromMedia = async (file: File) => {
    const id = crypto.randomUUID();
    const midi = /\.midi?$/i.test(file.name);
    const name = file.name.replace(/\.[^.]+$/, "");
    const { saveAudioBlob, deleteAudioBlob } = await import("@/lib/audio-storage");
    try {
      const data = await file.arrayBuffer();
      const notes = midi ? (await import("@/lib/bandlab")).midiNotes(new Uint8Array(data), 4) : [];
      let lengthBars = notes.reduce((max, note) => Math.max(max, note.step + (note.durationSteps ?? 1)), 0) / 16;
      if (!midi) {
        const ctx = new OfflineAudioContext(1, 1, 44100);
        lengthBars = (await ctx.decodeAudioData(data)).duration / 2;
        if (!await saveAudioBlob(id, file)) throw Error("Storage unavailable");
      }
      if (!lengthBars) throw Error("Empty file");
      const project: SavedProject = {
        id: crypto.randomUUID(), name, bpm: 120, musicalKey: "C Minor", genre: "", timeSig: "4 / 4",
        updatedAt: new Date().toLocaleString(), revisions: [],
        tracks: [{
          id: crypto.randomUUID(), name, kind: midi ? "synth" : "audio", volume: 1, pan: 0, solo: false,
          color: "#1FD8EE", muted: false, fx: { ...DEFAULT_FX }, fxChain: [], instrumentPatchId: "piano",
          midiNotes: notes, linearMidi: midi, clips: [{ id, name, startBar: 0, lengthBars }],
        }],
      };
      saveProjectToStore(project);
      router.push("/studio?project=" + project.id);
    } catch {
      if (!midi) await deleteAudioBlob(id);
      flashToast("Could not import the selected audio or MIDI file.");
    }
  };

  const handleOpenProjectFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";
    try {
      const imported = await importProjectFile(file);
      try {
        saveProjectToStore(imported);
      } catch (error) {
        await cleanupImportedAudio(imported);
        throw error;
      }
      router.push(`/studio?project=${encodeURIComponent(imported.id)}`);
    } catch {
      flashToast("Could not read that project file.");
    }
  };

  return (
    <div className="song-library flex h-dvh flex-col overflow-hidden bg-[var(--wl-bg)] text-[var(--wl-text)] select-none" data-theme={prefs.theme}>
      <style>{`
        .song-library[data-theme="ocean"] {
          --wl-bg: #04112e;
          --wl-border: #3563b8;
          --wl-bar: #051641;
          --wl-panel: #062066;
          --wl-surface: #020b20;
          --wl-panel-alt: #1a3f8c;
          --wl-accent-strong: #0a7098;
          --wl-accent: #2c9ac2;
          --wl-accent-ink: white;
        }
        .song-library button { cursor: pointer; }
        .song-library .song-bar {
          background: linear-gradient(var(--wl-panel),var(--wl-bar));
          border-color: var(--wl-border);
        }
        .song-library .song-button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          background: linear-gradient(var(--wl-panel-alt),var(--wl-panel));
          border: 1px solid var(--wl-border);
          clip-path: polygon(4px 0,calc(100% - 4px) 0,100% 4px,100% calc(100% - 4px),calc(100% - 4px) 100%,4px 100%,0 calc(100% - 4px),0 4px);
          font-weight: 500;
        }
        .song-library[data-theme="ocean"] .song-button { background: linear-gradient(#1a3f8c,#0b2257); }
        .song-library .song-button[aria-pressed="true"], .song-library .song-button.primary {
          color: var(--wl-accent-ink);
          border-color: color-mix(in srgb,var(--wl-accent),white 45%);
          background: linear-gradient(var(--wl-accent),var(--wl-accent-strong));
        }
        .song-library .song-button:is(:hover,:focus-visible) {
          filter: brightness(1.25);
          border-color: var(--wl-text);
        }
        .song-library .song-button:active { filter: brightness(.85); }
        .song-library .song-footer {
          padding-bottom: env(safe-area-inset-bottom);
          background: linear-gradient(var(--wl-bar),var(--wl-panel));
          border-color: var(--wl-border);
        }
        .song-library .song-footer a:hover, .song-library .song-footer button:hover { filter: brightness(1.25); }
      `}</style>
      {prefs.scanlines && prefs.theme !== "ocean" && (
        <div className="witane-scanlines pointer-events-none fixed inset-0 z-[120] opacity-50" />
      )}

      <input
        ref={fileInputRef}
        type="file"
        accept=".json,.yartlab.json"
        className="hidden"
        onChange={handleOpenProjectFile}
      />

      <header className="song-bar flex h-[52px] shrink-0 items-center gap-[10px] border-b px-[10px]">
        <Link href="/studio" aria-label={DAW_NAME + " Studio"} className="flex h-11 w-[62px] justify-center">
          <img src={DAW_LOGO} alt={DAW_NAME} className="h-full object-contain" />
        </Link>
        <h1 className="text-[20px] font-semibold">Your songs</h1>
        <button type="button" aria-label="Settings" className="song-button ml-auto h-[34px] w-9"
          onClick={() => setSettingsOpen(v => !v)}>
          <Settings size={18} />
        </button>
      </header>

      <section className="min-h-0 flex-1 overflow-y-auto px-3">
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-2 py-2 text-[14px]">
          <input
            type="search"
            aria-label="Search songs"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search songs"
            className="mr-1 h-[38px] w-full border border-[var(--wl-border)] bg-[var(--wl-surface)] px-[7px] text-[13px] placeholder:text-[var(--wl-text-dim)] outline-none focus:border-[var(--wl-accent)] sm:w-[42%]"
          />
          {(["newest", "name", "longest"] as const).map(mode => (
            <button key={mode} type="button" className="song-button h-[34px] flex-1 px-1 capitalize sm:flex-none sm:px-[11px]"
              aria-pressed={sortMode === mode}
              onClick={() => setSortMode(mode)}>
              {mode}
            </button>
          ))}
          <button type="button" className="song-button h-[34px] flex-1 px-1 sm:flex-none sm:px-[11px]"
            aria-pressed={activeTab === "deleted"} onClick={() => setActiveTab(tab => tab === "deleted" ? "all" : "deleted")}>
            Deleted
          </button>
        </div>

        {filteredSongs.length === 0 ? (
          <div className="flex flex-col items-center pt-4 text-center">
            <img src={DAW_LOGO} alt={DAW_NAME} className="h-[130px] w-[172px] object-contain" />
            <h2 className="mt-[18px] text-[20px] leading-6 font-semibold">
              {searchQuery.trim() ? "No matching songs" : activeTab === "deleted" ? "Nothing deleted" : "Your songs will live here"}
            </h2>
            <p className="mt-0.5 text-[14px] leading-5 text-[var(--wl-text-muted)]">
              {searchQuery.trim() ? "Try a different title or key" : activeTab === "deleted"
                ? "Deleted songs appear here so you can restore them."
                : "Start one, or bring in the ones you have"}
            </p>
            {activeTab === "all" && (
              <div className="mt-5 mb-4 grid w-full max-w-[412px] grid-cols-2 gap-3 text-[13px]">
                <button type="button" className="song-button primary h-11" onClick={() => setNewProjectModalOpen(true)}>
                  New project
                </button>
                <Link href="/studio?bandlab=1" className="song-button h-11">Import from BandLab</Link>
              </div>
            )}
          </div>
        ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 py-3">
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
                          src={DAW_LOGO}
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
                            <button type="button" className="wl-bevel px-2 py-1 text-xs" onClick={() => {
                              void exportProjectFile(proj).catch(() => flashToast("Could not export project audio."));
                            }}>Export JSON</button>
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

      <footer className="song-footer flex shrink-0 justify-center border-t">
        <div className="grid h-[51px] w-full max-w-[315px] grid-cols-3 place-items-center text-[12px] text-[var(--wl-text-muted)]">
          <Link href="/studio?bandlab=1" className="flex h-full w-full flex-col items-center justify-center gap-0.5">
            <CloudUpload size={19} strokeWidth={2.5} className="text-[var(--wl-text)]" />
            Import
          </Link>
          <button type="button" aria-label="New project" onClick={() => setNewProjectModalOpen(true)}
            className="flex size-12 items-center justify-center rounded-full border-2 border-white/50 bg-[#109cc6] text-white">
            <Plus size={22} strokeWidth={4} />
          </button>
          <button type="button" className="flex h-full w-full flex-col items-center justify-center gap-0.5"
            onClick={() => fileInputRef.current?.click()}>
            <FolderOpen size={19} strokeWidth={2.5} className="text-[var(--wl-text)]" />
            Open file
          </button>
        </div>
      </footer>

      <input ref={mediaInput} className="hidden" type="file" accept="audio/*,.mid,.midi" onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void startFromMedia(file);
      }} />
      {newProjectModalOpen && (
        <dialog ref={element => { if (element && !element.open) element.showModal(); }}
          aria-label="New project" onClose={() => setNewProjectModalOpen(false)}
          onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
          className="m-auto w-[min(602px,96vw)] max-h-[96dvh] rounded-xl border border-[var(--wl-border)] bg-[var(--wl-bar)] text-[var(--wl-text)] backdrop:bg-black/60">
          <div className="px-2 pb-3 pt-1.5">
            <div className="mx-auto h-1 w-9 bg-[var(--wl-text-dim)]" />
            <div className="flex h-[41px] items-center justify-between pl-2.5">
              <h2 className="text-[17px] font-semibold">New project</h2>
              <button type="button" aria-label="Close" className="p-2" onClick={() => setNewProjectModalOpen(false)}>
                <X size={24} strokeWidth={4} />
              </button>
            </div>
            <div className="space-y-1.5">
              {[
                { label: "Voice", sub: "Record, tune and add effects", icon: Mic, color: "#10cbe0", onClick: () => handleStartNew("voice") },
                { label: "Instrument", sub: "Keys, 808s, synths", icon: Piano, color: "#ffc740", onClick: () => handleStartNew("instrument") },
                { label: "Drum machine", sub: "Build a beat with eight drum lanes", icon: Disc3, color: "#ff7957", onClick: () => handleStartNew("drums") },
                { label: "Sampler", sub: "Your own sounds on 16 pads", icon: Grid2x2, color: "#5b9dff", onClick: () => handleStartNew("sampler") },
                { label: "Audio or MIDI", sub: "Start from files you have", icon: FileAudio, color: "#c08cff", picker: "media" },
                { label: "Import from BandLab", sub: "Every track of a song, as sound", icon: CloudUpload, color: "#20cee9", onClick: () => router.push("/studio?bandlab=1") },
                { label: "Open a file", sub: "A project from your device", icon: FolderOpen, color: "#20cee9", picker: "project" },
              ].map(card => (
                <button key={card.label} type="button" className="flex h-[52px] w-full items-center gap-3.5 rounded px-2 text-left hover:bg-[var(--wl-accent)]/20 focus-visible:bg-[var(--wl-accent)]/20"
                  onClick={() => { setNewProjectModalOpen(false);
                    if (card.picker === "media") mediaInput.current?.click();
                    else if (card.picker === "project") fileInputRef.current?.click();
                    else card.onClick?.(); }}>
                  <span className="song-button size-10 shrink-0 text-black" style={{background: "linear-gradient(" + card.color + ",color-mix(in srgb," + card.color + ",black 32%))", borderColor: card.color}}>
                    <card.icon size={19} strokeWidth={2.25} />
                  </span>
                  <span>
                    <span className="block text-[16px] leading-5 font-medium">{card.label}</span>
                    <span className="block text-[13px] leading-[18px] text-[var(--wl-text-muted)]">{card.sub}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </dialog>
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
      />

      {toast && (
        <div className="fixed bottom-5 right-5 z-[160] rounded-lg border border-[var(--wl-accent)] bg-[var(--wl-panel)] px-4 py-2 text-xs font-semibold text-[var(--wl-text)] shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}

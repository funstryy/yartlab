/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  Play,
  Square,
  Globe,
  Lock,
  Share2,
  Download,
  Sliders,
  MoreHorizontal,
  Sparkles,
  Disc3,
  Film,
  Link2,
  Users,
  History,
  MessageCircle,
  FileText,
  Send,
  Check,
  RotateCcw,
  Trash2,
  ArrowLeft,
  UserPlus,
} from "lucide-react";
import {
  deleteProjectFromCloud,
  deleteProjectFromStore,
  fetchCloudProjectById,
  loadSavedProjects,
  saveProjectToStore,
  syncProjectToCloud,
  type ProjectRevision,
  type SavedProject,
} from "@/lib/projects-store";
import { useAuth } from "@/components/yart/auth-provider";
import { InviteCollaboratorsModal } from "@/components/yart/invite-collaborators-modal";
import {
  fetchAllCloudComments,
  formatRelativeTime,
  loadLocalComments,
  mergeCommentsMap,
  postCloudComment,
  subscribeToSocialComments,
  type SocialComment,
} from "@/lib/social-store";

const COVERS = [
  "/assets/yart-pack-drums.jpg",
  "/assets/yart-pack-vinyl.jpg",
  "/assets/yart-hero-artist.jpg",
  "/assets/yart-movement-banner.jpg",
];

function deterministicWaveBars(seedText: string, count = 88): number[] {
  let h = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    h ^= seedText.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < count; i++) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    const raw = (Math.abs(h) % 1000) / 1000;
    // Give a realistic song-energy contour (intro -> chorus -> verse -> chorus -> outro)
    const pos = i / count;
    const env =
      pos < 0.1
        ? 0.35 + pos * 4
        : pos > 0.88
          ? 0.3 + (1 - pos) * 4.5
          : 0.55 + 0.35 * Math.sin(pos * Math.PI * 3);
    bars.push(Math.max(0.12, Math.min(1, raw * 0.65 + env * 0.45)));
  }
  return bars;
}

function estimateDurationLabel(project: SavedProject): string {
  const maxBar = Math.max(
    8,
    ...project.tracks.flatMap((t) => t.clips.map((c) => c.startBar + c.lengthBars)),
  );
  const secs = Math.max(16, Math.round((maxBar * 4 * 60) / Math.max(60, project.bpm || 120)));
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export default function ProjectOverviewPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();

  const rawId = decodeURIComponent(params?.id ?? "");
  const [project, setProject] = useState<SavedProject | null>(null);
  const [loading, setLoading] = useState(true);
  const [isPublic, setIsPublic] = useState(false);
  const [activeTab, setActiveTab] = useState<"comments" | "lyrics" | "revisions">("revisions");
  const [lyricsText, setLyricsText] = useState("");
  const [commentInput, setCommentInput] = useState("");
  const [commentsByTrack, setCommentsByTrack] = useState<Record<string, SocialComment[]>>({});
  const [inviteOpen, setInviteOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [playProgress, setPlayProgress] = useState(0);

  const flashToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  };

  useEffect(() => {
    if (!rawId) return;
    let active = true;
    const localList = loadSavedProjects();
    const foundLocal = localList.find((p) => p.id === rawId);

    void Promise.resolve().then(() => {
      if (!active) return;
      if (foundLocal) {
        setProject(foundLocal);
        setLoading(false);
      }
      try {
        const savedNotes = window.localStorage.getItem(`yartlab_lyrics_${rawId}`);
        if (savedNotes) setLyricsText(savedNotes);
        const savedPub = window.localStorage.getItem(`yartlab_public_${rawId}`);
        if (savedPub === "1") setIsPublic(true);
      } catch {
        // ignore
      }
      setCommentsByTrack(loadLocalComments());
    });

    void fetchCloudProjectById(rawId).then((cloud) => {
      if (!active) return;
      if (cloud) {
        setProject(cloud);
        saveProjectToStore(cloud);
      }
      setLoading(false);
    });

    void fetchAllCloudComments().then((merged) => {
      if (active) setCommentsByTrack(merged);
    });

    const unsub = subscribeToSocialComments((incoming) => {
      setCommentsByTrack((prev) => mergeCommentsMap(prev, [incoming]));
    });

    return () => {
      active = false;
      unsub();
    };
  }, [rawId, user?.id]);

  const coverIdx = useMemo(() => {
    let sum = 0;
    for (let i = 0; i < rawId.length; i++) sum += rawId.charCodeAt(i);
    return sum % COVERS.length;
  }, [rawId]);

  const waveBars = useMemo(
    () => deterministicWaveBars(`${project?.id ?? rawId}-${project?.name ?? ""}`, 92),
    [project?.id, project?.name, rawId],
  );

  const scheduledClips = useMemo(() => {
    const tracks = project?.tracks ?? [];
    const anySolo = tracks.some((t) => t.solo);
    const secPerBar = (60 / Math.max(40, project?.bpm || 120)) * 4;
    const items: Array<{
      url: string;
      startSec: number;
      durationSec: number;
      offsetSec: number;
      volume: number;
    }> = [];
    for (const t of tracks) {
      const audible = anySolo ? t.solo : !t.muted;
      if (!audible) continue;
      const trackUrl = t.audioDataUrl || t.audioUrl;
      if (t.clips.length > 0) {
        for (const c of t.clips) {
          const url = c.audioUrl || trackUrl;
          if (!url) continue;
          const gainMult = c.gainDb ? Math.pow(10, c.gainDb / 20) : 1;
          items.push({
            url,
            startSec: Math.max(0, c.startBar * secPerBar),
            durationSec: Math.max(0.1, c.lengthBars * secPerBar),
            offsetSec: Math.max(0, c.sampleOffsetSec ?? 0),
            volume: Math.max(0, Math.min(1.5, (t.volume ?? 0.85) * gainMult)),
          });
        }
      } else if (trackUrl) {
        items.push({
          url: trackUrl,
          startSec: 0,
          durationSec: 120,
          offsetSec: 0,
          volume: t.volume ?? 0.85,
        });
      }
    }
    return items;
  }, [project?.tracks, project?.bpm]);

  const audioCtxRef = React.useRef<AudioContext | null>(null);
  const activeNodesRef = React.useRef<AudioBufferSourceNode[]>([]);
  const playStartAtRef = React.useRef<number>(0);
  const totalDurationRef = React.useRef<number>(1);
  const [realPlaying, setRealPlaying] = useState(false);

  const stopRealAudio = () => {
    for (const n of activeNodesRef.current) {
      try {
        n.stop();
        n.disconnect();
      } catch {
        // ignore
      }
    }
    activeNodesRef.current = [];
    setRealPlaying(false);
  };

  useEffect(() => {
    return () => {
      for (const n of activeNodesRef.current) {
        try {
          n.stop();
        } catch {
          // ignore
        }
      }
      activeNodesRef.current = [];
    };
  }, []);

  const isThisPlaying = realPlaying;

  useEffect(() => {
    if (!isThisPlaying) return;
    const timer = window.setInterval(() => {
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      const elapsed = Math.max(0, ctx.currentTime - playStartAtRef.current);
      const total = Math.max(0.5, totalDurationRef.current);
      setPlayProgress(Math.min(1, elapsed / total));
      if (elapsed >= total) stopRealAudio();
    }, 120);
    return () => window.clearInterval(timer);
  }, [isThisPlaying]);

  if (loading && !project) {
    return (
      <div className="min-h-[calc(100vh-60px)] bg-[#08080a] text-white flex items-center justify-center">
        <div className="text-sm text-white/50">Loading project…</div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-[calc(100vh-60px)] bg-[#08080a] text-white flex flex-col items-center justify-center gap-4 px-4">
        <h1 className="text-xl font-bold">Project not found</h1>
        <p className="text-sm text-white/55">This project may have been deleted or isn&apos;t synced yet.</p>
        <Link
          href="/library"
          className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-black hover:bg-white/90"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Library
        </Link>
      </div>
    );
  }

  const durationLabel = estimateDurationLabel(project);
  const projectCommentKey = `proj-${project.id}`;
  const projectComments = commentsByTrack[projectCommentKey] ?? [];
  const revisions: ProjectRevision[] =
    project.revisions && project.revisions.length > 0
      ? project.revisions
      : [
          {
            id: `rev-init-${project.id}`,
            version: 1,
            note: "Initial project save",
            author: user ? `@${user.handle}` : "@you",
            createdAt: project.updatedAt || "Just now",
            bpm: project.bpm,
            musicalKey: project.musicalKey,
            tracks: project.tracks,
          },
        ];

  const handleTogglePlay = async () => {
    if (realPlaying) {
      stopRealAudio();
      return;
    }
    if (scheduledClips.length === 0) {
      flashToast("No recorded or imported audio on this project yet — open in Studio to play/record.");
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = audioCtxRef.current ?? new AudioCtx();
      audioCtxRef.current = ctx;
      if (ctx.state === "suspended") await ctx.resume();

      flashToast("Loading project stems…");
      const uniqueUrls = Array.from(new Set(scheduledClips.map((c) => c.url)));
      const decodedMap = new Map<string, AudioBuffer>();
      await Promise.all(
        uniqueUrls.map(async (u) => {
          try {
            const res = await fetch(u);
            if (!res.ok) return;
            const buf = await ctx.decodeAudioData(await res.arrayBuffer());
            decodedMap.set(u, buf);
          } catch {
            // ignore undecodable clip
          }
        }),
      );

      if (decodedMap.size === 0) {
        flashToast("Could not decode audio stems — open in Studio to inspect tracks.");
        return;
      }

      const startAt = ctx.currentTime + 0.05;
      playStartAtRef.current = startAt;
      let maxEnd = 1;
      const nodes: AudioBufferSourceNode[] = [];

      for (const item of scheduledClips) {
        const buf = decodedMap.get(item.url);
        if (!buf) continue;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        const gain = ctx.createGain();
        gain.gain.value = item.volume;
        src.connect(gain);
        gain.connect(ctx.destination);
        const playDur = Math.min(item.durationSec, Math.max(0.05, buf.duration - item.offsetSec));
        src.start(startAt + item.startSec, item.offsetSec, playDur);
        nodes.push(src);
        maxEnd = Math.max(maxEnd, item.startSec + playDur);
      }

      activeNodesRef.current = nodes;
      totalDurationRef.current = maxEnd;
      setPlayProgress(0);
      setRealPlaying(true);
    } catch {
      flashToast("Could not start audio playback — open in Studio to play.");
    }
  };

  const handleTogglePublish = () => {
    const next = !isPublic;
    setIsPublic(next);
    try {
      window.localStorage.setItem(`yartlab_public_${project.id}`, next ? "1" : "0");
    } catch {
      // ignore
    }
    void syncProjectToCloud(project);
    flashToast(next ? "Project is now Public — anyone can comment" : "Project set to Private");
  };

  const handleCopyShareLink = async () => {
    const url = `${window.location.origin}/projects/${encodeURIComponent(project.id)}`;
    try {
      await navigator.clipboard.writeText(url);
      flashToast("Copied project link to clipboard");
    } catch {
      flashToast(`Share URL: ${url}`);
    }
  };

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(project, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${project.name.replace(/[^a-z0-9_-]+/gi, "_") || "yartlab-project"}.yartlab.json`;
    a.click();
    URL.revokeObjectURL(url);
    flashToast("Downloaded project bundle (.yartlab.json)");
  };

  const handleSaveLyrics = (value: string) => {
    setLyricsText(value);
    try {
      window.localStorage.setItem(`yartlab_lyrics_${project.id}`, value);
    } catch {
      // ignore
    }
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      flashToast("Please log in to post a comment.");
      return;
    }
    const text = commentInput.trim();
    if (!text) return;
    const author = `@${user.handle}`;
    setCommentInput("");
    const res = await postCloudComment(projectCommentKey, author, text);
    setCommentsByTrack((prev) => mergeCommentsMap(prev, [res.comment]));
    if (!res.syncedOnline && res.error) {
      flashToast(res.error);
    }
  };

  const handleRestoreRevision = (rev: ProjectRevision) => {
    const nextVer = (revisions[0]?.version ?? 1) + 1;
    const restoredRev: ProjectRevision = {
      id: `rev-v${nextVer}-${revisions.length + 1}`,
      version: nextVer,
      note: `Restored from v${rev.version} ("${rev.note}")`,
      author: user ? `@${user.handle}` : "@you",
      createdAt: "Just now",
      bpm: rev.bpm,
      musicalKey: rev.musicalKey,
      tracks: rev.tracks,
    };
    const updated: SavedProject = {
      ...project,
      bpm: rev.bpm,
      musicalKey: rev.musicalKey,
      tracks: rev.tracks,
      updatedAt: "Just now",
      revisions: [restoredRev, ...revisions],
    };
    setProject(updated);
    saveProjectToStore(updated);
    void syncProjectToCloud(updated);
    flashToast(`Restored revision v${rev.version} as v${nextVer}`);
  };

  const handleDeleteProject = () => {
    deleteProjectFromStore(project.id);
    void deleteProjectFromCloud(project.id);
    router.push("/library");
  };

  const ownerLabel = user ? user.handle : project.collaborators[0]?.handle.replace("@", "") ?? "creator";
  const othersCount = Math.max(0, project.collaborators.length - 1);

  return (
    <div className="min-h-[calc(100vh-60px)] bg-[#08080a] text-white pb-24">
      <div className="mx-auto max-w-[1120px] px-4 sm:px-6 pt-5">
        {/* Back breadcrumb */}
        <div className="mb-4 flex items-center justify-between">
          <Link
            href="/library"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-white/55 hover:text-white transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Library
          </Link>
          {toast && (
            <div className="inline-flex items-center gap-1.5 rounded-full border border-purple-500/40 bg-purple-950/60 px-3 py-1 text-xs text-purple-200">
              <Check className="h-3 w-3 text-emerald-400" />
              {toast}
            </div>
          )}
        </div>

        {/* BANDLAB-STYLE PROJECT HERO CARD (YartLab Purple-Black Ombre) */}
        <section className="relative rounded-2xl border border-[#2d1e4f] bg-gradient-to-br from-[#2b1548] via-[#170e28] to-[#0c0a14] p-5 sm:p-6 shadow-2xl">
          <div className="flex flex-col sm:flex-row gap-5">
            {/* Cover Art + Centered Play Button */}
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={isThisPlaying ? "Stop preview" : "Play preview"}
              className="group relative h-36 w-36 sm:h-40 sm:w-40 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-black shadow-xl cursor-pointer"
            >
              <img
                src={COVERS[coverIdx]}
                alt={project.name}
                className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
              />
              <div className="absolute inset-0 bg-black/25 group-hover:bg-black/40 transition flex items-center justify-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-black shadow-lg group-hover:scale-105 transition">
                  {isThisPlaying ? (
                    <Square className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-5 w-5 fill-current ml-0.5" />
                  )}
                </span>
              </div>
            </button>

            {/* Title, Meta, Waveform Scrubber */}
            <div className="flex-1 min-w-0 flex flex-col justify-between">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h1 className="truncate text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
                      {project.name}
                    </h1>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        isPublic
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                          : "bg-white/10 text-white/80 border border-white/15"
                      }`}
                    >
                      {isPublic ? <Globe className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
                      {isPublic ? "Public" : "Private"}
                    </span>
                  </div>
                  <p className="mt-1 text-xs sm:text-sm text-white/75">
                    <span className="font-semibold text-white">{ownerLabel}</span>
                    {othersCount > 0 ? ` & ${othersCount} other${othersCount === 1 ? "" : "s"}` : ""}
                    <span className="mx-1.5 text-white/40">·</span>
                    <span>{project.updatedAt}</span>
                    <span className="mx-1.5 text-white/40">·</span>
                    <span>{project.bpm} BPM</span>
                    <span className="mx-1.5 text-white/40">·</span>
                    <span>{project.musicalKey}</span>
                  </p>
                  <div className="mt-1 text-xs font-mono text-white/55">{durationLabel}</div>
                </div>

                <span className="shrink-0 rounded-full border border-white/15 bg-black/35 px-3 py-1 text-[11px] font-medium text-white/85">
                  {project.genre || "Other"}
                </span>
              </div>

              {/* Interactive Waveform Bars */}
              <div
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                  setPlayProgress(pct);
                  if (!isThisPlaying) handleTogglePlay();
                }}
                title="Click waveform to scrub & play"
                className="mt-4 flex h-16 w-full items-end gap-[2px] cursor-pointer select-none"
              >
                {waveBars.map((amp, i) => {
                  const played = i / waveBars.length <= playProgress;
                  return (
                    <span
                      key={i}
                      style={{ height: `${Math.round(amp * 100)}%` }}
                      className={`flex-1 rounded-t-xs transition-colors ${
                        played ? "bg-[#c084fc]" : "bg-white/25 hover:bg-white/45"
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Action Row (matches BandLab: Publish, Share privately, Download ... Studio, ...) */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTogglePublish}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-bold text-black hover:bg-white/90 transition cursor-pointer"
              >
                <Globe className="h-3.5 w-3.5" />
                {isPublic ? "Unpublish" : "Publish"}
              </button>
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-black/35 px-4 text-xs font-semibold text-white hover:bg-white/10 transition cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                Share privately
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-black/35 px-4 text-xs font-semibold text-white hover:bg-white/10 transition cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </button>
            </div>

            <div className="relative flex items-center gap-2">
              <Link
                href={`/studio?project=${encodeURIComponent(project.id)}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-full border border-purple-400/40 bg-[#2a1752] px-4 text-xs font-bold text-white hover:bg-[#7c3aed] transition"
              >
                <Sliders className="h-3.5 w-3.5" />
                Studio
              </Link>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-label="More project options"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-black/35 text-white/80 hover:bg-white/10 cursor-pointer"
              >
                <MoreHorizontal className="h-4 w-4" />
              </button>
              {menuOpen && (
                <div className="absolute right-0 top-11 z-30 w-44 rounded-xl border border-white/15 bg-[#14141b] p-1.5 shadow-2xl">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setInviteOpen(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-white hover:bg-white/10 cursor-pointer"
                  >
                    <UserPlus className="h-3.5 w-3.5 text-[#c084fc]" /> Invite Collaborators
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      handleDeleteProject();
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete Project
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* TWO-COLUMN LOWER SECTION */}
        <div className="mt-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-5 items-start">
          {/* LEFT PANEL: REVISION HISTORY / COMMENTS / LYRICS & NOTES */}
          <section className="rounded-2xl border border-white/10 bg-[#111116] p-5">
            <div className="flex items-center gap-6 border-b border-white/10 pb-3">
              <button
                type="button"
                onClick={() => setActiveTab("revisions")}
                className={`relative inline-flex items-center gap-1.5 pb-1 text-sm font-semibold transition cursor-pointer ${
                  activeTab === "revisions" ? "text-white" : "text-white/50 hover:text-white/80"
                }`}
              >
                <History className="h-4 w-4 text-[#c084fc]" />
                Revision History
                <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white/80">
                  {revisions.length}
                </span>
                {activeTab === "revisions" && (
                  <span className="absolute -bottom-[13px] left-0 right-0 h-0.5 bg-white rounded-full" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("comments")}
                className={`relative inline-flex items-center gap-1.5 pb-1 text-sm font-semibold transition cursor-pointer ${
                  activeTab === "comments" ? "text-white" : "text-white/50 hover:text-white/80"
                }`}
              >
                <MessageCircle className="h-4 w-4" />
                Comments
                {projectComments.length > 0 && (
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-white/80">
                    {projectComments.length}
                  </span>
                )}
                {activeTab === "comments" && (
                  <span className="absolute -bottom-[13px] left-0 right-0 h-0.5 bg-white rounded-full" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("lyrics")}
                className={`relative inline-flex items-center gap-1.5 pb-1 text-sm font-semibold transition cursor-pointer ${
                  activeTab === "lyrics" ? "text-white" : "text-white/50 hover:text-white/80"
                }`}
              >
                <FileText className="h-4 w-4" />
                Lyrics/Notes
                {activeTab === "lyrics" && (
                  <span className="absolute -bottom-[13px] left-0 right-0 h-0.5 bg-white rounded-full" />
                )}
              </button>
            </div>

            {/* REVISION HISTORY TAB */}
            {activeTab === "revisions" && (
              <div className="mt-4 space-y-3">
                {revisions.map((rev, idx) => (
                  <div
                    key={rev.id}
                    className={`rounded-xl border p-4 transition ${
                      idx === 0
                        ? "border-purple-500/40 bg-gradient-to-r from-[#1d1136] to-[#13111c]"
                        : "border-white/10 bg-[#17171f] hover:border-white/20"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-[#7c3aed]/25 border border-[#a855f7]/40 px-2.5 py-0.5 text-[11px] font-bold text-[#e9d5ff]">
                            v{rev.version}
                          </span>
                          {idx === 0 && (
                            <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                              Latest
                            </span>
                          )}
                          <span className="text-xs font-semibold text-white">{rev.author}</span>
                          <span className="text-xs text-white/45">· {rev.createdAt}</span>
                        </div>
                        <p className="mt-1.5 text-sm text-white/90">{rev.note || "Saved revision"}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-3 text-[11px] text-white/50">
                          <span>{rev.bpm} BPM</span>
                          <span>{rev.musicalKey}</span>
                          <span>{rev.tracks?.length ?? 0} tracks</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Link
                          href={`/studio?project=${encodeURIComponent(project.id)}`}
                          className="inline-flex h-8 items-center gap-1 rounded-full bg-white/10 px-3 text-xs font-semibold text-white hover:bg-[#7c3aed] transition"
                        >
                          <Sliders className="h-3 w-3" /> Open
                        </Link>
                        {idx > 0 && (
                          <button
                            type="button"
                            onClick={() => handleRestoreRevision(rev)}
                            className="inline-flex h-8 items-center gap-1 rounded-full border border-white/15 px-3 text-xs font-semibold text-white/85 hover:border-[#a855f7] hover:text-white transition cursor-pointer"
                          >
                            <RotateCcw className="h-3 w-3" /> Restore
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* COMMENTS TAB */}
            {activeTab === "comments" && (
              <div className="mt-4">
                {!isPublic ? (
                  <button
                    type="button"
                    onClick={handleTogglePublish}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#1a1a22] py-3.5 text-xs font-medium text-white/65 hover:border-purple-500/40 hover:text-white transition cursor-pointer"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    Make your track public to get feedback
                  </button>
                ) : (
                  <div className="space-y-4">
                    <form onSubmit={handlePostComment} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={commentInput}
                        onChange={(e) => setCommentInput(e.target.value)}
                        placeholder="Leave feedback on this project..."
                        className="h-10 flex-1 rounded-full border border-white/15 bg-[#181822] px-4 text-xs text-white placeholder:text-white/40 focus:border-[#a855f7] focus:outline-none"
                      />
                      <button
                        type="submit"
                        aria-label="Post comment"
                        className="flex h-10 w-10 items-center justify-center rounded-full bg-[#7c3aed] text-white hover:bg-[#6d28d9] cursor-pointer"
                      >
                        <Send className="h-4 w-4" />
                      </button>
                    </form>

                    {projectComments.length === 0 ? (
                      <p className="py-6 text-center text-xs text-white/45">
                        No comments yet. Share your link to start getting feedback!
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {projectComments.map((cm) => (
                          <div key={cm.id} className="flex items-start gap-2.5 text-xs">
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#241645] text-[11px] font-bold text-[#d8b4fe] uppercase">
                              {cm.author.replace("@", "").slice(0, 1)}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-white">{cm.author}</span>
                                <span className="text-[10px] text-white/40">
                                  {formatRelativeTime(cm.createdAt)}
                                </span>
                              </div>
                              <p className="mt-0.5 text-white/80">{cm.text}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* LYRICS / NOTES TAB */}
            {activeTab === "lyrics" && (
              <div className="mt-4">
                <textarea
                  value={lyricsText}
                  onChange={(e) => handleSaveLyrics(e.target.value)}
                  rows={8}
                  placeholder="Write lyrics, chord progressions, or mix notes for collaborators…"
                  className="w-full rounded-xl border border-white/10 bg-[#17171f] p-3.5 text-sm text-white placeholder:text-white/35 focus:border-[#a855f7] focus:outline-none"
                />
                <p className="mt-1.5 text-[11px] text-white/40">Auto-saved locally for this project.</p>
              </div>
            )}
          </section>

          {/* RIGHT SIDEBAR: GET HEARD + WHAT'S NEXT + COLLABORATORS */}
          <aside className="space-y-4">
            {/* Free YartLab Mastering / Reach Card */}
            <div className="rounded-2xl border border-white/10 bg-gradient-to-br from-[#1b122e] to-[#111116] p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-white">Get your track heard</h2>
                  <p className="mt-1 text-xs text-white/60 leading-relaxed">
                    Master your mixdown or release straight to streaming — 100% free on YartLab.
                  </p>
                </div>
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#7c3aed] to-[#a855f7] text-white shadow-lg">
                  <Sparkles className="h-4 w-4" />
                </span>
              </div>
              <Link
                href="/mastering"
                className="mt-3.5 inline-flex h-8 items-center justify-center rounded-full bg-white px-4 text-xs font-bold text-black hover:bg-white/90 transition"
              >
                Open Mastering
              </Link>
            </div>

            {/* What's Next? 4-icon grid (matches BandLab screenshot) */}
            <div className="rounded-2xl border border-white/10 bg-[#111116] p-4">
              <h2 className="text-sm font-bold text-white">What&apos;s Next?</h2>
              <div className="mt-3.5 grid grid-cols-4 gap-2 text-center">
                <Link href="/mastering" className="group flex flex-col items-center gap-1.5">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#1c1c24] border border-white/10 text-white/85 group-hover:bg-[#7c3aed] group-hover:text-white transition">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <span className="text-[11px] leading-tight text-white/70 group-hover:text-white">
                    Master track
                  </span>
                </Link>

                <Link href="/distribution" className="group flex flex-col items-center gap-1.5">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#1c1c24] border border-white/10 text-white/85 group-hover:bg-[#7c3aed] group-hover:text-white transition">
                    <Disc3 className="h-4 w-4" />
                  </span>
                  <span className="text-[11px] leading-tight text-white/70 group-hover:text-white">
                    Release track
                  </span>
                </Link>

                <Link href="/feed" className="group flex flex-col items-center gap-1.5">
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#1c1c24] border border-white/10 text-white/85 group-hover:bg-[#7c3aed] group-hover:text-white transition">
                    <Film className="h-4 w-4" />
                  </span>
                  <span className="text-[11px] leading-tight text-white/70 group-hover:text-white">
                    Music video
                  </span>
                </Link>

                <button
                  type="button"
                  onClick={handleCopyShareLink}
                  className="group flex flex-col items-center gap-1.5 cursor-pointer"
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#1c1c24] border border-white/10 text-white/85 group-hover:bg-[#7c3aed] group-hover:text-white transition">
                    <Link2 className="h-4 w-4" />
                  </span>
                  <span className="text-[11px] leading-tight text-white/70 group-hover:text-white">
                    Song link
                  </span>
                </button>
              </div>
            </div>

            {/* Collaborators Card (matches BandLab screenshot) */}
            <div className="rounded-2xl border border-white/10 bg-[#111116] p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-bold text-white">Collaborators</h2>
                  <span className="rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-semibold text-white/75">
                    {project.collaborators.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setInviteOpen(true)}
                  className="text-xs font-semibold text-white/65 hover:text-[#c084fc] transition cursor-pointer"
                >
                  Manage
                </button>
              </div>

              <div className="mt-3.5 flex flex-wrap items-center gap-2.5">
                {project.collaborators.map((c) => (
                  <div
                    key={c.id}
                    title={`${c.name} (${c.handle}) · ${c.role}`}
                    className="flex items-center gap-2 rounded-full border border-white/10 bg-[#181822] pr-3 pl-1 py-1"
                  >
                    <span
                      className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white"
                      style={{ backgroundColor: c.color }}
                    >
                      {c.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="text-xs font-medium text-white/85">{c.handle}</span>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setInviteOpen(true)}
                  className="inline-flex h-9 items-center gap-1 rounded-full border border-dashed border-white/20 px-3 text-xs font-medium text-white/65 hover:border-[#a855f7] hover:text-white transition cursor-pointer"
                >
                  <Users className="h-3.5 w-3.5" /> Invite
                </button>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <InviteCollaboratorsModal
        projectId={project.id}
        projectName={project.name}
        collabCode={project.collabCode}
        bpm={project.bpm}
        musicalKey={project.musicalKey}
        tracks={project.tracks}
        open={inviteOpen}
        onClose={() => setInviteOpen(false)}
        onCloudProjectLinked={(cloudId, cloudCode) => {
          const updated: SavedProject = {
            ...project,
            id: cloudId,
            collabCode: cloudCode,
          };
          setProject(updated);
          saveProjectToStore(updated);
        }}
      />
    </div>
  );
}

/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  AlertCircle,
  LogOut,
  Sliders,
  FolderOpen,
  Pencil,
  Music2,
  Play,
  Square,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/components/yart/auth-provider";
import { loadSavedProjects, type SavedProject } from "@/lib/projects-store";
import { usePlayer } from "@/components/yart/global-player";

export default function ProfilePage() {
  const router = useRouter();
  const { user, loading, authMode, updateProfile, signOut } = useAuth();
  const { currentTrack, isPlaying, toggleTrack } = usePlayer();
  const [displayName, setDisplayName] = useState("");
  const [handle, setHandle] = useState("");
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [projects, setProjects] = useState<SavedProject[]>([]);
  const [tab, setTab] = useState<"posts" | "music" | "projects">("posts");

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
    if (user) {
      const raf = window.requestAnimationFrame(() => {
        setDisplayName(user.displayName);
        setHandle(user.handle);
        setProjects(loadSavedProjects());
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [user, loading, router]);

  if (loading || !user) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-black text-sm text-white/50">
        Loading profile…
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    setSaving(true);
    const res = await updateProfile({ displayName, handle });
    setSaving(false);
    if (!res.ok) {
      setError(res.error ?? "Failed to update profile.");
    } else {
      setSavedMsg(res.message ?? "Profile updated.");
      setEditing(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-60px)] bg-black text-white pb-24">
      {/* BANDLAB COVER BANNER (s16.png) */}
      <div className="mx-auto max-w-[1180px] px-4 sm:px-6">
        <div className="relative h-44 sm:h-52 w-full rounded-b-2xl bg-gradient-to-r from-[#2c0f5e] via-[#17092e] to-[#0b0614] border-x border-b border-white/10 overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(168,85,247,0.35),transparent_55%)]" />
        </div>

        {/* 3-COLUMN BANDLAB PROFILE LAYOUT (s16.png) */}
        <div className="mt-4 grid grid-cols-1 lg:grid-cols-[260px_1fr_260px] gap-6 items-start">
          {/* LEFT COLUMN: AVATAR, STATS, BIO */}
          <aside className="space-y-4">
            <div className="rounded-2xl border border-white/10 bg-[#111116] p-5 text-center">
              <div className="relative mx-auto -mt-14 h-24 w-24 rounded-full border-4 border-black overflow-hidden bg-[#7c3aed] flex items-center justify-center text-3xl font-bold uppercase shadow-xl">
                {user.avatarUrl ? (
                  <img src={user.avatarUrl} alt={user.displayName} className="h-full w-full object-cover" />
                ) : (
                  user.displayName.slice(0, 1)
                )}
                <span className="absolute bottom-1 right-1 h-3.5 w-3.5 rounded-full bg-emerald-400 border-2 border-black" />
              </div>

              <h1 className="mt-3 text-lg font-bold text-white">{user.displayName}</h1>
              <div className="text-xs text-white/50">@{user.handle}</div>
              <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#c084fc]">
                <Sliders className="h-3 w-3" /> In the Studio
              </div>

              <div className="mt-4 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditing((v) => !v)}
                  className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full bg-white text-xs font-semibold text-black hover:bg-white/90 cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" /> {editing ? "Close" : "Edit Profile"}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await signOut();
                    router.push("/");
                  }}
                  title="Sign out"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#191922] text-white/75 hover:text-rose-400 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-5 grid grid-cols-3 border-t border-white/10 pt-4 text-center">
                <div>
                  <div className="text-sm font-bold text-white">{projects.length}</div>
                  <div className="text-[10px] text-white/50">Projects</div>
                </div>
                <div>
                  <div className="text-sm font-bold text-white">0</div>
                  <div className="text-[10px] text-white/50">Followers</div>
                </div>
                <div>
                  <div className="text-sm font-bold text-white">0</div>
                  <div className="text-[10px] text-white/50">Plays</div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#111116] p-4 space-y-3 text-xs">
              <div>
                <div className="font-semibold text-white">Account</div>
                <div className="mt-1 text-white/55 truncate">{user.email}</div>
                <div className="mt-1 text-[11px] text-[#a855f7]">
                  {user.provider === "google" ? "Google Account" : authMode === "supabase" ? "Supabase Email" : "Local Preview"}
                </div>
              </div>
            </div>
          </aside>

          {/* CENTER COLUMN: TABS, EDIT FORM, HIGHLIGHTS & PROJECTS */}
          <section className="space-y-4">
            {editing && (
              <form
                onSubmit={handleSave}
                className="rounded-2xl border border-[#322059] bg-[#140d24] p-5 space-y-4"
              >
                <div className="text-sm font-bold text-white">Edit Profile</div>
                {error && (
                  <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{error}</span>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="prof-name" className="block text-[11px] font-semibold text-white/60 mb-1">
                      Display Name
                    </label>
                    <input
                      id="prof-name"
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full h-9 rounded-lg border border-white/15 bg-black/50 px-3 text-xs text-white focus:border-[#a855f7] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="prof-handle" className="block text-[11px] font-semibold text-white/60 mb-1">
                      Username
                    </label>
                    <input
                      id="prof-handle"
                      type="text"
                      value={handle}
                      onChange={(e) => setHandle(e.target.value.replace(/^@+/, ""))}
                      className="w-full h-9 rounded-lg border border-white/15 bg-black/50 px-3 text-xs text-white focus:border-[#a855f7] focus:outline-none"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] px-5 py-2 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
                >
                  {saving ? "Saving..." : "Save Changes"}
                </button>
              </form>
            )}

            {savedMsg && (
              <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-950/40 px-3.5 py-2.5 text-xs text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{savedMsg}</span>
              </div>
            )}

            {/* Tabs */}
            <div className="flex items-center gap-6 border-b border-white/10 px-1">
              {(
                [
                  { id: "posts", label: "Posts" },
                  { id: "music", label: "Music" },
                  { id: "projects", label: "Projects" },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`pb-3 text-xs font-semibold border-b-2 transition cursor-pointer ${
                    tab === t.id ? "border-white text-white" : "border-transparent text-white/50 hover:text-white"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Artist Highlights / Saved Projects */}
            <div className="rounded-2xl border border-white/10 bg-[#111116] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-white">Artist Highlights</h2>
                <Link href="/library" className="text-xs font-medium text-[#a855f7] hover:underline">
                  Manage in Library
                </Link>
              </div>
              {projects.length === 0 ? (
                <div className="py-8 text-center text-xs text-white/50">
                  No projects saved yet. Open Studio to start your first track!
                </div>
              ) : (
                <div className="divide-y divide-white/10">
                  {projects.slice(0, 5).map((p, i) => {
                    const playing = currentTrack?.id === p.id && isPlaying;
                    return (
                      <div key={p.id} className="flex items-center justify-between gap-3 py-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <button
                            type="button"
                            onClick={() =>
                              toggleTrack({
                                id: p.id,
                                title: p.name,
                                artist: user.displayName,
                                bpm: p.bpm,
                                seed: i + 1,
                              })
                            }
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#231442] text-white hover:bg-[#7c3aed] cursor-pointer"
                          >
                            {playing ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-3.5 w-3.5 fill-current ml-0.5" />}
                          </button>
                          <div className="min-w-0">
                            <div className="truncate text-xs font-semibold text-white">{p.name}</div>
                            <div className="truncate text-[11px] text-white/50">
                              @{user.handle} · {p.bpm} BPM · {p.musicalKey}
                            </div>
                          </div>
                        </div>
                        <Link
                          href={`/studio?project=${encodeURIComponent(p.id)}`}
                          className="rounded-full border border-white/15 px-3 py-1 text-[11px] font-semibold text-white hover:border-[#a855f7]"
                        >
                          Studio
                        </Link>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* RIGHT COLUMN: QUICK ACTIONS */}
          <aside className="space-y-3">
            <div className="rounded-2xl border border-white/10 bg-[#111116] p-4 space-y-2.5">
              <div className="text-xs font-bold text-white">Quick Actions</div>
              <Link
                href="/studio"
                className="flex items-center gap-2.5 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#a855f7] px-3.5 py-2.5 text-xs font-semibold text-white hover:brightness-110"
              >
                <Sliders className="h-4 w-4" /> New Project in Studio
              </Link>
              <Link
                href="/library"
                className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#181820] px-3.5 py-2.5 text-xs font-semibold text-white hover:border-[#a855f7]"
              >
                <FolderOpen className="h-4 w-4 text-[#a855f7]" /> Open Library
              </Link>
              <Link
                href="/plugins"
                className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#181820] px-3.5 py-2.5 text-xs font-semibold text-white hover:border-[#a855f7]"
              >
                <Sparkles className="h-4 w-4 text-[#a855f7]" /> Transfer BandLab Presets
              </Link>
              <Link
                href="/"
                className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#181820] px-3.5 py-2.5 text-xs font-semibold text-white hover:border-[#a855f7]"
              >
                <Music2 className="h-4 w-4 text-[#a855f7]" /> Discover Feed
              </Link>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}

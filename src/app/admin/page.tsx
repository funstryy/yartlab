/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Shield,
  Users,
  MessageSquare,
  Film,
  FileMusic,
  Megaphone,
  Trash2,
  Send,
  RefreshCw,
  Crown,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { useAuth } from "@/components/yart/auth-provider";
import { isAdminHandle, isAdminUser } from "@/lib/admin";
import { getSupabaseClient } from "@/lib/supabase";
import {
  deleteCloudComment,
  deleteCloudPost,
  fetchAllCloudComments,
  fetchCloudPosts,
  formatRelativeTime,
  sendAdminAnnouncement,
  type CloudFeedPost,
  type PublicProfile,
  type SocialComment,
} from "@/lib/social-store";

interface CloudProjectRow {
  id: string;
  name: string;
  collab_code: string;
  bpm: number;
  musical_key: string;
  updated_at: string;
}

export default function AdminDashboardPage() {
  const { user, loading } = useAuth();
  const isAdmin = isAdminUser(user);

  const [tab, setTab] = useState<"users" | "comments" | "posts" | "projects" | "broadcast">("users");
  const [profiles, setProfiles] = useState<Array<PublicProfile & { created_at?: string }>>([]);
  const [comments, setComments] = useState<SocialComment[]>([]);
  const [posts, setPosts] = useState<CloudFeedPost[]>([]);
  const [projects, setProjects] = useState<CloudProjectRow[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const flash = (kind: "ok" | "err", text: string) => {
    setToast({ kind, text });
    setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 3200);
  };

  const loadAllData = async () => {
    setRefreshing(true);
    try {
      const supabase = getSupabaseClient();
      if (supabase) {
        const [{ data: profRows }, { data: projRows }] = await Promise.all([
          supabase
            .from("profiles")
            .select("id, handle, display_name, avatar_url, created_at")
            .order("created_at", { ascending: false })
            .limit(200),
          supabase
            .from("projects")
            .select("id, name, collab_code, bpm, musical_key, updated_at")
            .not("collab_code", "like", "SOCIAL-%")
            .not("collab_code", "like", "FRIEND-%")
            .not("collab_code", "like", "POST-%")
            .order("updated_at", { ascending: false })
            .limit(100),
        ]);
        if (Array.isArray(profRows)) {
          setProfiles(profRows as Array<PublicProfile & { created_at?: string }>);
        }
        if (Array.isArray(projRows)) {
          setProjects(projRows as CloudProjectRow[]);
        }
      }

      const [commentsMap, cloudPosts] = await Promise.all([
        fetchAllCloudComments(),
        fetchCloudPosts(),
      ]);
      const flatComments = Object.values(commentsMap)
        .flat()
        .sort((a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0));
      setComments(flatComments);
      setPosts(cloudPosts);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    if (!isAdmin) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) void loadAllData();
    });
    return () => {
      active = false;
    };
  }, [isAdmin]);

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-60px)] bg-[#08080a] text-white flex items-center justify-center text-sm text-white/50">
        Checking admin permissions…
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-[calc(100vh-60px)] bg-[#08080a] text-white flex flex-col items-center justify-center gap-4 px-4 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-500/15 border border-rose-500/35 text-rose-400">
          <Shield className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-bold">Admin Access Required</h1>
        <p className="text-sm text-white/55 max-w-sm">
          This control panel is restricted to YartLab administrators (@yartlover &amp; @alex).
        </p>
        <Link
          href="/"
          className="rounded-full bg-white px-5 py-2 text-xs font-semibold text-black hover:bg-white/90"
        >
          Back to Home
        </Link>
      </div>
    );
  }

  const handleBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!announcement.trim() || profiles.length === 0) return;
    setSendingBroadcast(true);
    const res = await sendAdminAnnouncement(
      announcement,
      profiles.map((p) => p.id),
      user?.handle ?? "admin",
    );
    setSendingBroadcast(false);
    if (res.error) {
      flash("err", res.error);
    } else {
      setAnnouncement("");
      flash("ok", `Sent announcement to ${res.sent} user${res.sent === 1 ? "" : "s"}!`);
    }
  };

  return (
    <div className="min-h-[calc(100vh-60px)] bg-[#08080a] text-white pb-24">
      <div className="mx-auto max-w-[1180px] px-4 sm:px-6 pt-6 space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-amber-500/30 bg-gradient-to-r from-[#23123f] via-[#150c26] to-[#111116] p-5">
          <div className="flex items-center gap-3.5">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300">
              <Crown className="h-5 w-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-extrabold tracking-tight text-white">YartLab Admin Panel</h1>
                <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  Full Admin
                </span>
              </div>
              <p className="text-xs text-white/60 mt-0.5">
                Signed in as <span className="text-white font-semibold">@{user?.handle}</span> · Manage users, comments, posts, projects &amp; announcements.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void loadAllData()}
            disabled={refreshing}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-4 text-xs font-semibold text-white hover:bg-white/10 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh Live Data
          </button>
        </div>

        {toast && (
          <div
            className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs ${
              toast.kind === "ok"
                ? "border-emerald-500/40 bg-emerald-950/40 text-emerald-200"
                : "border-rose-500/40 bg-rose-950/40 text-rose-200"
            }`}
          >
            {toast.kind === "ok" ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <AlertCircle className="h-4 w-4 shrink-0" />}
            <span>{toast.text}</span>
          </div>
        )}

        {/* Stats Row */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: "Total Users", value: profiles.length, icon: Users },
            { label: "Online Comments", value: comments.length, icon: MessageSquare },
            { label: "Feed Posts", value: posts.length, icon: Film },
            { label: "Cloud Projects", value: projects.length, icon: FileMusic },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <div key={stat.label} className="rounded-2xl border border-white/10 bg-[#111116] p-4">
                <div className="flex items-center justify-between text-xs text-white/50">
                  <span>{stat.label}</span>
                  <Icon className="h-4 w-4 text-[#c084fc]" />
                </div>
                <div className="mt-2 text-2xl font-extrabold text-white">{stat.value}</div>
              </div>
            );
          })}
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
          {(
            [
              { id: "users", label: `Users (${profiles.length})`, icon: Users },
              { id: "comments", label: `Comments (${comments.length})`, icon: MessageSquare },
              { id: "posts", label: `Feed Posts (${posts.length})`, icon: Film },
              { id: "projects", label: `Projects (${projects.length})`, icon: FileMusic },
              { id: "broadcast", label: "Global Announcement", icon: Megaphone },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  tab === t.id
                    ? "bg-white text-black"
                    : "bg-[#15151d] text-white/70 hover:text-white border border-white/10"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* USERS TAB */}
        {tab === "users" && (
          <div className="rounded-2xl border border-white/10 bg-[#111116] divide-y divide-white/10">
            {profiles.map((p) => {
              const adminBadge = isAdminHandle(p.handle);
              return (
                <div key={p.id} className="flex items-center justify-between gap-3 p-3.5">
                  <div className="flex items-center gap-3 min-w-0">
                    {p.avatar_url ? (
                      <img src={p.avatar_url} alt={p.display_name} className="h-9 w-9 rounded-full object-cover shrink-0" />
                    ) : (
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#241645] text-xs font-bold text-[#d8b4fe] uppercase">
                        {p.display_name.slice(0, 1)}
                      </span>
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-semibold text-white">{p.display_name}</span>
                        {adminBadge && (
                          <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-2 py-0.5 text-[9px] font-bold uppercase text-amber-300">
                            Admin
                          </span>
                        )}
                      </div>
                      <div className="truncate text-xs text-white/50">
                        @{p.handle}
                        {p.created_at ? ` · Joined ${new Date(p.created_at).toLocaleDateString()}` : ""}
                      </div>
                    </div>
                  </div>
                  <Link
                    href={`/u/${encodeURIComponent(p.handle)}`}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-white/15 px-3 text-xs font-medium text-white/80 hover:border-[#a855f7] hover:text-white shrink-0"
                  >
                    Profile <ExternalLink className="h-3 w-3" />
                  </Link>
                </div>
              );
            })}
          </div>
        )}

        {/* COMMENTS TAB */}
        {tab === "comments" && (
          <div className="rounded-2xl border border-white/10 bg-[#111116] divide-y divide-white/10">
            {comments.length === 0 ? (
              <div className="p-8 text-center text-xs text-white/45">No online comments yet.</div>
            ) : (
              comments.map((cm) => (
                <div key={cm.id} className="flex items-center justify-between gap-3 p-3.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-semibold text-white">{cm.author}</span>
                      <span className="text-white/40">on {cm.trackId}</span>
                      <span className="text-white/40">· {formatRelativeTime(cm.createdAt)}</span>
                    </div>
                    <p className="mt-1 text-sm text-white/85">{cm.text}</p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteCloudComment(cm.id, cm.trackId);
                      setComments((prev) => prev.filter((c) => c.id !== cm.id));
                      flash("ok", "Deleted comment.");
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/10 px-3 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* POSTS TAB */}
        {tab === "posts" && (
          <div className="rounded-2xl border border-white/10 bg-[#111116] divide-y divide-white/10">
            {posts.length === 0 ? (
              <div className="p-8 text-center text-xs text-white/45">No user-uploaded Feed posts yet.</div>
            ) : (
              posts.map((post) => (
                <div key={post.id} className="flex items-center justify-between gap-3 p-3.5">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{post.songTitle}</div>
                    <div className="text-xs text-white/50 truncate">
                      @{post.authorHandle} · {post.caption || `${post.songBpm} BPM`} · {formatRelativeTime(post.createdAt)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      await deleteCloudPost(post.id);
                      setPosts((prev) => prev.filter((p) => p.id !== post.id));
                      flash("ok", `Deleted post "${post.songTitle}".`);
                    }}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/10 px-3 text-xs font-semibold text-rose-300 hover:bg-rose-500/20 cursor-pointer shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {/* PROJECTS TAB */}
        {tab === "projects" && (
          <div className="rounded-2xl border border-white/10 bg-[#111116] divide-y divide-white/10">
            {projects.length === 0 ? (
              <div className="p-8 text-center text-xs text-white/45">No cloud projects synced yet.</div>
            ) : (
              projects.map((proj) => (
                <div key={proj.id} className="flex items-center justify-between gap-3 p-3.5">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{proj.name}</div>
                    <div className="text-xs text-white/50">
                      {proj.bpm} BPM · {proj.musical_key} · {proj.collab_code}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={`/projects/${encodeURIComponent(proj.id)}`}
                      className="rounded-full border border-white/15 px-3 py-1 text-xs font-medium text-white/80 hover:text-white"
                    >
                      Overview
                    </Link>
                    <Link
                      href={`/studio?project=${encodeURIComponent(proj.id)}`}
                      className="rounded-full bg-[#7c3aed] px-3 py-1 text-xs font-semibold text-white hover:bg-[#6d28d9]"
                    >
                      Studio
                    </Link>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* GLOBAL ANNOUNCEMENT TAB */}
        {tab === "broadcast" && (
          <form onSubmit={handleBroadcast} className="rounded-2xl border border-white/10 bg-[#111116] p-5 space-y-4">
            <div>
              <h2 className="text-sm font-bold text-white">Send Global Announcement</h2>
              <p className="text-xs text-white/55 mt-0.5">
                Delivers an instant notification to all {profiles.length} YartLab users in their Notifications bell.
              </p>
            </div>
            <textarea
              value={announcement}
              onChange={(e) => setAnnouncement(e.target.value)}
              rows={3}
              required
              placeholder="e.g. New AutoPitch v2 and BandLab Auto-Importer are now live on YartLab!"
              className="w-full rounded-xl border border-white/15 bg-[#181822] p-3 text-sm text-white placeholder:text-white/35 focus:border-[#a855f7] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sendingBroadcast || !announcement.trim()}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] px-5 text-xs font-bold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              {sendingBroadcast ? "Sending…" : `Broadcast to ${profiles.length} Users`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

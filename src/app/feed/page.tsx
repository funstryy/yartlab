/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Play,
  Square,
  Heart,
  MessageCircle,
  GitFork,
  UserPlus,
  Check,
  Send,
  Sliders,
  Sparkles,
  Image as ImageIcon,
  Music,
} from "lucide-react";
import { BASE_EXPLORE_TRACKS } from "@/lib/catalog-data";
import { BUILTIN_FX_PRESETS } from "@/lib/plugins-and-presets";
import { WaveformCanvas, computeGroovePeaks } from "@/components/yart/real-waveform";
import { usePlayer } from "@/components/yart/global-player";
import { useAuth } from "@/components/yart/auth-provider";

type FeedTab = "following" | "trending" | "forkable";

interface FeedPost {
  id: string;
  authorName: string;
  authorHandle: string;
  avatar: string;
  time: string;
  caption: string;
  trackTitle: string;
  genre: string;
  bpm: number;
  seed: number;
  cover: string;
  likes: number;
  plays: number;
  forkable: boolean;
  comments: Array<{ id: string; author: string; text: string; time: string }>;
}

const INITIAL_POSTS: FeedPost[] = BASE_EXPLORE_TRACKS.map((t, i) => ({
  id: `post-${t.id}`,
  authorName: t.artist,
  authorHandle: t.handle,
  avatar: t.cover,
  time: i === 0 ? "2h ago" : i === 1 ? "6h ago" : `${i + 1}d ago`,
  caption:
    i === 0
      ? "Late night bounce straight out of YartLab Studio — open for verses, fork it if you want the stems."
      : i === 1
        ? "Dialed in a fresh vocal chain with AutoPitch + Studio Reverb. Drop feedback below."
        : `New ${t.genre} sketch at ${t.bpm} BPM. Built 100% in browser.`,
  trackTitle: t.title,
  genre: t.genre,
  bpm: t.bpm,
  seed: t.seed,
  cover: t.cover,
  likes: t.likes,
  plays: t.plays,
  forkable: i % 2 === 0,
  comments:
    i === 0
      ? [{ id: "fc-1", author: "@koraanalog", text: "That pocket is crazy clean", time: "1h ago" }]
      : [],
}));

const SUGGESTED_CREATORS = [
  { name: "Mila Vance", handle: "milavance", followers: "4.2K Followers", cover: "/images/pack-vinyl.jpg" },
  { name: "Kora Analog", handle: "koraanalog", followers: "2.8K Followers", cover: "/images/pack-prism.jpg" },
  { name: "Nox Collective", handle: "noxcollective", followers: "9.1K Followers", cover: "/images/pack-drums.jpg" },
  { name: "Sora Lind", handle: "soralind", followers: "1.6K Followers", cover: "/images/pack-amber.jpg" },
];

export default function FeedPage() {
  const { currentTrack, isPlaying, toggleTrack } = usePlayer();
  const { user } = useAuth();
  const [tab, setTab] = useState<FeedTab>("following");
  const [posts, setPosts] = useState<FeedPost[]>(INITIAL_POSTS);
  const [composerText, setComposerText] = useState("");
  const [composerTrackTitle, setComposerTrackTitle] = useState("");
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [followed, setFollowed] = useState<Record<string, boolean>>({});
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const visiblePosts = useMemo(() => {
    if (tab === "forkable") return posts.filter((p) => p.forkable);
    if (tab === "trending") return [...posts].sort((a, b) => b.likes - a.likes);
    return posts;
  }, [posts, tab]);

  const handlePublishPost = (e: React.FormEvent) => {
    e.preventDefault();
    const caption = composerText.trim();
    if (!caption) return;
    const newPost: FeedPost = {
      id: `post-user-${posts.length + 1}`,
      authorName: user?.displayName ?? "You",
      authorHandle: user?.handle ?? "yart_creator",
      avatar: user?.avatarUrl ?? "/images/pack-vinyl.jpg",
      time: "Just now",
      caption,
      trackTitle: composerTrackTitle.trim() || "Untitled Studio Bounce",
      genre: "Hip-Hop",
      bpm: 120,
      seed: posts.length + 7,
      cover: "/images/pack-vinyl.jpg",
      likes: 1,
      plays: 1,
      forkable: true,
      comments: [],
    };
    setPosts((prev) => [newPost, ...prev]);
    setComposerText("");
    setComposerTrackTitle("");
  };

  const handleAddReply = (postId: string, e: React.FormEvent) => {
    e.preventDefault();
    const text = (replyDrafts[postId] ?? "").trim();
    if (!text) return;
    const author = user ? `@${user.handle}` : "@guest";
    setPosts((prev) =>
      prev.map((p) =>
        p.id === postId
          ? { ...p, comments: [...p.comments, { id: `c-${p.comments.length + 1}`, author, text, time: "Just now" }] }
          : p,
      ),
    );
    setReplyDrafts((prev) => ({ ...prev, [postId]: "" }));
  };

  return (
    <div className="min-h-[calc(100vh-60px)] bg-black text-white pb-24">
      {/* BANDLAB FEED SUB-TABS */}
      <div className="border-b border-white/10">
        <div className="mx-auto max-w-[1120px] px-4 sm:px-6 flex items-center gap-6">
          {(
            [
              { id: "following", label: "Following" },
              { id: "trending", label: "Trending" },
              { id: "forkable", label: "Forkable" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`py-3.5 text-sm font-semibold border-b-2 transition cursor-pointer ${
                tab === t.id ? "border-white text-white" : "border-transparent text-white/50 hover:text-white"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* 2-COLUMN BANDLAB SOCIAL TIMELINE FEED */}
      <div className="mx-auto max-w-[1120px] px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6 items-start">
        {/* MAIN FEED STREAM */}
        <div className="space-y-4">
          {/* "What's new?" Composer Card (BandLab s16.png) */}
          <form
            onSubmit={handlePublishPost}
            className="rounded-2xl border border-white/10 bg-[#121218] p-4 space-y-3"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#7c3aed] text-xs font-bold uppercase text-white">
                {(user?.displayName ?? "Y").slice(0, 1)}
              </div>
              <div className="flex-1 space-y-2">
                <textarea
                  rows={2}
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  placeholder="What's new? Share a track, collab callout, or mix update..."
                  className="w-full resize-none rounded-xl bg-[#1a1a22] border border-white/10 px-3.5 py-2.5 text-xs text-white placeholder:text-white/40 focus:border-[#a855f7] focus:outline-none"
                />
                <input
                  type="text"
                  value={composerTrackTitle}
                  onChange={(e) => setComposerTrackTitle(e.target.value)}
                  placeholder="Optional: attach track title"
                  className="w-full h-8 rounded-lg bg-[#16161e] border border-white/10 px-3 text-[11px] text-white placeholder:text-white/35 focus:border-[#a855f7] focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1 border-t border-white/10">
              <div className="flex items-center gap-3 text-xs text-white/50">
                <Link href="/studio" className="inline-flex items-center gap-1.5 hover:text-[#c084fc]">
                  <Music className="h-3.5 w-3.5" /> Record in Studio
                </Link>
                <span className="inline-flex items-center gap-1.5">
                  <ImageIcon className="h-3.5 w-3.5" /> Cover Auto-Set
                </span>
              </div>
              <button
                type="submit"
                disabled={!composerText.trim()}
                className="rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] px-5 py-1.5 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-40 cursor-pointer"
              >
                Post
              </button>
            </div>
          </form>

          {/* Waveform Post Cards */}
          {visiblePosts.map((post) => {
            const playing = currentTrack?.id === post.id && isPlaying;
            const liked = Boolean(likedIds[post.id]);
            const isFollowing = Boolean(followed[post.authorHandle]);
            const commentsOpen = Boolean(openComments[post.id]);
            const peaks = computeGroovePeaks(post.seed, 2, 140, false);

            return (
              <article
                key={post.id}
                className="rounded-2xl border border-white/10 bg-[#121218] p-4 space-y-3"
              >
                {/* Author Header */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={post.avatar}
                      alt={post.authorName}
                      className="h-10 w-10 rounded-full object-cover shrink-0 border border-white/10"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-sm font-bold text-white">{post.authorName}</span>
                        <span className="text-xs text-white/45">@{post.authorHandle}</span>
                      </div>
                      <div className="text-[11px] text-white/45">{post.time}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setFollowed((prev) => ({ ...prev, [post.authorHandle]: !prev[post.authorHandle] }))
                    }
                    className={`rounded-full px-3.5 py-1 text-xs font-semibold transition cursor-pointer ${
                      isFollowing
                        ? "border border-white/15 text-white/80"
                        : "bg-[#22222c] text-white hover:bg-[#323242]"
                    }`}
                  >
                    {isFollowing ? "Following" : "Follow"}
                  </button>
                </div>

                {/* Caption */}
                <p className="text-xs leading-relaxed text-white/85">{post.caption}</p>

                {/* Embedded BandLab Dark Waveform Card (s16.png) */}
                <div className="rounded-xl border border-white/10 bg-[#0b0b10] p-3 flex items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() =>
                      toggleTrack({
                        id: post.id,
                        title: post.trackTitle,
                        artist: post.authorName,
                        bpm: post.bpm,
                        seed: post.seed,
                        cover: post.cover,
                        genre: post.genre,
                      })
                    }
                    className="relative h-16 w-16 shrink-0 rounded-xl overflow-hidden border border-white/10 cursor-pointer group"
                    aria-label={playing ? `Pause ${post.trackTitle}` : `Play ${post.trackTitle}`}
                  >
                    <img src={post.cover} alt={post.trackTitle} className="h-full w-full object-cover" />
                    <span className="absolute inset-0 bg-black/45 flex items-center justify-center text-white group-hover:bg-black/30 transition">
                      {playing ? (
                        <Square className="h-5 w-5 fill-current" />
                      ) : (
                        <Play className="h-5 w-5 fill-current ml-0.5" />
                      )}
                    </span>
                  </button>

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-xs font-bold text-white truncate">{post.trackTitle}</span>
                        <span className="ml-2 text-[11px] text-white/45">
                          {post.genre} · {post.bpm} BPM
                        </span>
                      </div>
                      <span className="text-[11px] text-white/45 shrink-0">▶ {post.plays}</span>
                    </div>
                    <WaveformCanvas peaks={peaks} color={playing ? "#a855f7" : "#525263"} height={32} />
                  </div>
                </div>

                {/* Action Bar */}
                <div className="flex items-center justify-between pt-1">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => setLikedIds((prev) => ({ ...prev, [post.id]: !prev[post.id] }))}
                      className={`inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer ${
                        liked ? "text-[#a855f7]" : "text-white/60 hover:text-white"
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${liked ? "fill-current" : ""}`} />
                      {post.likes + (liked ? 1 : 0)}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setOpenComments((prev) => ({ ...prev, [post.id]: !prev[post.id] }))
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-white/60 hover:text-white cursor-pointer"
                    >
                      <MessageCircle className="h-4 w-4" />
                      {post.comments.length}
                    </button>
                  </div>

                  <Link
                    href={`/studio?fork=${encodeURIComponent(post.trackTitle)}&bpm=${post.bpm}`}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#241645] px-3.5 py-1 text-xs font-semibold text-white hover:bg-[#7c3aed] transition"
                  >
                    <GitFork className="h-3.5 w-3.5" /> Fork
                  </Link>
                </div>

                {/* Inline Comments */}
                {commentsOpen && (
                  <div className="border-t border-white/10 pt-3 space-y-2.5">
                    {post.comments.map((cm) => (
                      <div key={cm.id} className="text-xs flex items-baseline justify-between gap-2">
                        <div>
                          <span className="font-semibold text-white mr-1.5">{cm.author}</span>
                          <span className="text-white/80">{cm.text}</span>
                        </div>
                        <span className="text-[10px] text-white/40 shrink-0">{cm.time}</span>
                      </div>
                    ))}
                    <form onSubmit={(e) => handleAddReply(post.id, e)} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={replyDrafts[post.id] ?? ""}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                        }
                        placeholder="Write a comment..."
                        className="h-8 flex-1 rounded-full bg-[#1a1a22] border border-white/10 px-3 text-xs text-white placeholder:text-white/40 focus:border-[#a855f7] focus:outline-none"
                      />
                      <button
                        type="submit"
                        aria-label="Send comment"
                        className="flex h-8 w-8 items-center justify-center rounded-full bg-[#7c3aed] text-white hover:bg-[#6d28d9] cursor-pointer"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
        </div>

        {/* RIGHT SIDEBAR: PEOPLE TO FOLLOW + PRESETS (BandLab s16.png) */}
        <aside className="space-y-4">
          <div className="rounded-2xl border border-white/10 bg-[#121218] p-4 space-y-3">
            <div className="text-sm font-bold text-white">People to Follow</div>
            <div className="space-y-3">
              {SUGGESTED_CREATORS.map((c) => {
                const isFol = Boolean(followed[c.handle]);
                return (
                  <div key={c.handle} className="flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img src={c.cover} alt={c.name} className="h-9 w-9 rounded-full object-cover shrink-0" />
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-white">{c.name}</div>
                        <div className="truncate text-[10px] text-white/45">{c.followers}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFollowed((prev) => ({ ...prev, [c.handle]: !prev[c.handle] }))}
                      aria-label={isFol ? `Unfollow ${c.name}` : `Follow ${c.name}`}
                      className={`flex h-8 w-8 items-center justify-center rounded-full transition cursor-pointer ${
                        isFol ? "bg-[#7c3aed] text-white" : "bg-white text-black hover:bg-white/90"
                      }`}
                    >
                      {isFol ? <Check className="h-4 w-4" /> : <UserPlus className="h-4 w-4" />}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#121218] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-[#a855f7]" /> Trending Presets
              </span>
              <Link href="/plugins" className="text-[11px] text-[#a855f7] hover:underline">
                See all
              </Link>
            </div>
            <div className="space-y-2">
              {BUILTIN_FX_PRESETS.slice(0, 4).map((p) => (
                <Link
                  key={p.id}
                  href={`/studio?preset=${encodeURIComponent(p.id)}`}
                  className="flex items-center justify-between rounded-xl border border-white/10 bg-[#181822] px-3 py-2 hover:border-[#a855f7] transition"
                >
                  <div className="min-w-0 pr-2">
                    <div className="truncate text-xs font-semibold text-white">{p.name}</div>
                    <div className="text-[10px] text-white/45">
                      {p.category} · {p.modules.length} effects
                    </div>
                  </div>
                  <Sliders className="h-3.5 w-3.5 text-[#a855f7] shrink-0" />
                </Link>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

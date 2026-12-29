"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Play,
  Square,
  Heart,
  Repeat2,
  MessageSquare,
  GitFork,
  Flame,
  BadgeCheck,
  Send,
  Sliders,
  Disc3,
  AudioWaveform,
  Scissors,
  Users,
  FolderOpen,
  Cpu,
  Home,
  UserPlus,
  Check,
  Sparkles,
  Share2,
} from "lucide-react";
import { generateExploreTracks, type ExploreTrack } from "@/lib/catalog-data";
import { BUILTIN_FX_PRESETS } from "@/lib/plugins-and-presets";
import { WaveformCanvas, computeGroovePeaks } from "@/components/yart/real-waveform";
import { useAuth } from "@/components/yart/auth-provider";
import { usePlayer } from "@/components/yart/global-player";

interface FeedPost extends ExploreTrack {
  caption: string;
  postedAgo: string;
  hashtags: string[];
  pinnedComments: Array<{ user: string; pct: number; text: string }>;
  isFollowing?: boolean;
}

const SUGGESTED_CREATORS = [
  { name: "Mila Vance", handle: "@milavance", role: "Hip-Hop Producer", followers: "18.4k", color: "#3b5bff" },
  { name: "Kora Analog", handle: "@koraanalog", role: "Lo-Fi & Keys", followers: "12.1k", color: "#10b981" },
  { name: "Nox Collective", handle: "@noxcollective", role: "House / Club", followers: "24.8k", color: "#a855f7" },
  { name: "Sora Lind", handle: "@soralind", role: "Vocalist & Mix", followers: "9.7k", color: "#f59e0b" },
];

const TRENDING_TAGS = ["#openverse", "#yartstudio", "#forkthis", "#autopitch", "#808club", "#lofitape", "#freepresets"];

function FeedWaveform({
  seed,
  isPlaying,
  pinnedComments,
}: {
  seed: number;
  isPlaying: boolean;
  pinnedComments: Array<{ user: string; pct: number; text: string }>;
}) {
  const peaks = useMemo(() => computeGroovePeaks(seed, 2, 220, true, 1.05), [seed]);
  return (
    <div className="relative rounded-xl bg-[#f4f6f8] px-3 py-2 border border-[#e8ecf0]">
      <WaveformCanvas peaks={peaks} color={isPlaying ? "#3b5bff" : "#7e8899"} height={48} />
      {pinnedComments.map((c, idx) => (
        <div
          key={idx}
          style={{ left: `${c.pct}%` }}
          title={`${c.user}: ${c.text}`}
          className="absolute bottom-1.5 -translate-x-1/2 h-4 w-4 rounded-full bg-[#3b5bff] text-[9px] font-bold text-white flex items-center justify-center ring-2 ring-white shadow-sm"
        >
          {c.user.replace("@", "").slice(0, 1).toUpperCase()}
        </div>
      ))}
    </div>
  );
}

export default function ForYouFeedPage() {
  const { user } = useAuth();
  const { currentTrack, isPlaying, toggleTrack } = usePlayer();
  const [feedTab, setFeedTab] = useState<"for-you" | "following" | "trending" | "forkable">("for-you");
  const [followedHandles, setFollowedHandles] = useState<Record<string, boolean>>({
    "@milavance": true,
    "@koraanalog": true,
  });
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [repostedIds, setRepostedIds] = useState<Record<string, boolean>>({});
  const [commentsByPost, setCommentsByPost] = useState<Record<string, Array<{ author: string; text: string }>>>({
    "trk-1": [
      { author: "@koraanalog", text: "That 808 pocket is crazy clean — forking to lay keys on bar 5!" },
    ],
  });
  const [openCommentId, setOpenCommentId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState("");
  const [composerText, setComposerText] = useState("");
  const [composerTitle, setComposerTitle] = useState("");
  const [composerGenre, setComposerGenre] = useState("Hip-Hop");
  const [customPosts, setCustomPosts] = useState<FeedPost[]>([]);
  const postCounterRef = useRef(1);

  const initialPosts: FeedPost[] = useMemo(() => {
    const captions = [
      "Open verse challenge! Fork this beat in Studio and drop your 16 — mixed with Rage Vocal Chain.",
      "Late night Rhodes + dusty vinyl break made 100% free in YartStudio. Stems unlocked for forks.",
      "Just bounced a new 126 BPM club roller with YS 1176 + Space Maker. Who wants to collab?",
      "Transferred my favorite vocal preset straight into YartStudio and laid this hook in 5 mins.",
    ];
    return generateExploreTracks(12).map((t, i) => ({
      ...t,
      caption: captions[i % captions.length],
      postedAgo: i === 0 ? "14m ago" : i === 1 ? "48m ago" : `${i + 1}h ago`,
      hashtags: [`#${t.genre.toLowerCase().replace(/[^a-z0-9]/g, "")}`, "#forkthis", "#yartstudio"],
      pinnedComments: [
        { user: "@soralind", pct: 24 + (i % 3) * 12, text: "Fire drop right here!" },
        { user: "@milavance", pct: 68, text: "Clean mix!" },
      ],
    }));
  }, []);

  const allPosts = useMemo(() => [...customPosts, ...initialPosts], [customPosts, initialPosts]);

  const visiblePosts = useMemo(() => {
    if (feedTab === "following") {
      return allPosts.filter((p) => followedHandles[p.handle] || p.handle === `@${user?.handle ?? "yart_creator"}`);
    }
    if (feedTab === "trending") {
      return [...allPosts].sort((a, b) => b.plays - a.plays);
    }
    if (feedTab === "forkable") {
      return [...allPosts].sort((a, b) => b.forks - a.forks);
    }
    return allPosts;
  }, [allPosts, feedTab, followedHandles, user]);

  const handlePublishPost = (e: React.FormEvent) => {
    e.preventDefault();
    const caption = composerText.trim();
    const title = composerTitle.trim() || "Untitled Studio Bounce";
    if (!caption && !composerTitle.trim()) return;
    postCounterRef.current += 1;
    const newPost: FeedPost = {
      id: `user-post-${postCounterRef.current}`,
      title,
      artist: user?.displayName ?? "Yart Creator",
      handle: `@${user?.handle ?? "yart_creator"}`,
      genre: composerGenre,
      bpm: 120,
      key: "C min",
      likes: 1,
      plays: 1,
      reposts: 0,
      comments: 0,
      forks: 0,
      duration: "2:14",
      cover: "/images/pack-prism.jpg",
      seed: 20 + postCounterRef.current,
      verified: true,
      caption: caption || "Fresh bounce straight out of YartStudio — fork it in Studio!",
      postedAgo: "Just now",
      hashtags: [`#${composerGenre.toLowerCase().replace(/[^a-z0-9]/g, "")}`, "#yartstudio", "#openverse"],
      pinnedComments: [],
    };
    setCustomPosts((prev) => [newPost, ...prev]);
    setComposerText("");
    setComposerTitle("");
  };

  const handleAddComment = (postId: string) => {
    const text = commentDraft.trim();
    if (!text) return;
    setCommentsByPost((prev) => ({
      ...prev,
      [postId]: [...(prev[postId] ?? []), { author: `@${user?.handle ?? "yart_creator"}`, text }],
    }));
    setCommentDraft("");
  };

  return (
    <div className="bg-[#f4f6f8] min-h-screen text-[#222529] pb-24">
      <div className="mx-auto max-w-[1360px] px-4 py-6 sm:px-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* LEFT BANDLAB SIDEBAR RAIL */}
        <aside className="hidden lg:block lg:col-span-3">
          <div className="sticky top-[84px] space-y-4">
            {/* Profile Summary Card */}
            <div className="rounded-2xl border border-[#e2e7ec] bg-white p-4 space-y-3">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#3b5bff] text-sm font-bold text-white uppercase">
                  {(user?.displayName ?? "Y").slice(0, 1)}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold text-[#222529]">
                    {user?.displayName ?? "Yart Creator"}
                  </div>
                  <div className="truncate text-xs text-[#5d646e]">@{user?.handle ?? "yart_creator"}</div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 border-t border-[#eef1f5] pt-3 text-center">
                <div>
                  <div className="text-xs font-bold text-[#222529]">2</div>
                  <div className="text-[10px] text-[#5d646e]">Projects</div>
                </div>
                <div>
                  <div className="text-xs font-bold text-[#222529]">{Object.values(followedHandles).filter(Boolean).length}</div>
                  <div className="text-[10px] text-[#5d646e]">Following</div>
                </div>
                <div>
                  <div className="text-xs font-bold text-[#3b5bff]">Free</div>
                  <div className="text-[10px] text-[#5d646e]">All Tools</div>
                </div>
              </div>
            </div>

            {/* BandLab Navigation Menu */}
            <div className="rounded-2xl border border-[#e2e7ec] bg-white p-2.5 space-y-0.5">
              {[
                { href: "/feed", label: "For You Feed", icon: Home, active: true },
                { href: "/library", label: "My Library", icon: FolderOpen },
                { href: "/projects", label: "Projects", icon: Sliders },
                { href: "/collab", label: "Bands & Collabs", icon: Users },
                { href: "/plugins", label: "Plugins, VSTs & Presets", icon: Cpu },
                { href: "/sounds", label: "Free Sounds", icon: Disc3 },
                { href: "/splitter", label: "Stem Splitter", icon: Scissors },
                { href: "/mastering", label: "Mastering", icon: AudioWaveform },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.label}
                    href={item.href}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                      item.active
                        ? "bg-[#222529] text-white"
                        : "text-[#5d646e] hover:bg-[#f0f3f5] hover:text-[#222529]"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </div>

            {/* BandLab Preset Transfer Callout */}
            <div className="rounded-2xl bg-[#11131a] p-4 text-white space-y-2.5">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8fa3ff]">
                <Sparkles className="h-3.5 w-3.5" /> Coming from BandLab?
              </div>
              <p className="text-xs text-white/75 leading-relaxed">
                Transfer your BandLab FX presets in 1 click or upload custom VST3 / AU / FXP / JS plugins for free.
              </p>
              <Link
                href="/plugins"
                className="w-full inline-flex h-8 items-center justify-center rounded-full bg-[#3b5bff] text-xs font-semibold text-white hover:bg-[#2947e6]"
              >
                Transfer Presets / VSTs
              </Link>
            </div>
          </div>
        </aside>

        {/* CENTER BANDLAB "FOR YOU" STREAM */}
        <section className="lg:col-span-6 space-y-4">
          {/* Feed Tabs */}
          <div className="rounded-2xl border border-[#e2e7ec] bg-white p-2 flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                ["for-you", "For You"],
                ["following", "Following"],
                ["trending", "Trending"],
                ["forkable", "Forkable Beats"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFeedTab(id)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  feedTab === id ? "bg-[#222529] text-white" : "text-[#5d646e] hover:bg-[#f0f3f5] hover:text-[#222529]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Share a Track / Post Composer (BandLab style) */}
          <form onSubmit={handlePublishPost} className="rounded-2xl border border-[#e2e7ec] bg-white p-4 space-y-3">
            <div className="flex items-center gap-2.5">
              <input
                type="text"
                value={composerTitle}
                onChange={(e) => setComposerTitle(e.target.value)}
                placeholder="Track title (e.g. Late Night Plugg Beat)"
                className="flex-1 rounded-xl border border-[#e2e7ec] bg-[#f8f9fb] px-3 py-2 text-xs text-[#222529] focus:border-[#3b5bff] focus:bg-white focus:outline-none"
              />
              <select
                value={composerGenre}
                onChange={(e) => setComposerGenre(e.target.value)}
                className="rounded-xl border border-[#e2e7ec] bg-[#f8f9fb] px-3 py-2 text-xs font-medium text-[#222529]"
              >
                {["Hip-Hop", "Trap", "Lo-Fi", "House", "Pop", "R&B", "Drill"].map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
            <textarea
              rows={2}
              value={composerText}
              onChange={(e) => setComposerText(e.target.value)}
              placeholder="Share a bounce, invite vocalists to fork your track, or drop a preset chain..."
              className="w-full resize-none rounded-xl border border-[#e2e7ec] bg-[#f8f9fb] px-3 py-2 text-xs text-[#222529] focus:border-[#3b5bff] focus:bg-white focus:outline-none"
            />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Link
                  href="/studio"
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#f0f3f5] px-3 py-1.5 text-[11px] font-semibold text-[#222529] hover:bg-[#e4e9ee]"
                >
                  <Sliders className="h-3.5 w-3.5 text-[#3b5bff]" /> Record in Studio
                </Link>
              </div>
              <button
                type="submit"
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[#3b5bff] px-4 text-xs font-semibold text-white hover:bg-[#2947e6] cursor-pointer"
              >
                Post to Feed
              </button>
            </div>
          </form>

          {/* Feed Post Cards */}
          {visiblePosts.map((post) => {
            const playingThis = currentTrack?.id === post.id && isPlaying;
            const liked = Boolean(likedIds[post.id]);
            const reposted = Boolean(repostedIds[post.id]);
            const isFollowed = Boolean(followedHandles[post.handle]);
            const comments = commentsByPost[post.id] ?? [];

            return (
              <article key={post.id} className="rounded-2xl border border-[#e2e7ec] bg-white p-5 space-y-3.5">
                {/* Creator Header */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#222529] text-xs font-bold text-white uppercase">
                      {post.artist.slice(0, 1)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <span className="truncate text-xs font-semibold text-[#222529]">{post.artist}</span>
                        {post.verified && <BadgeCheck className="h-3.5 w-3.5 text-[#3b5bff] shrink-0" />}
                        <span className="text-[11px] text-[#8d96a5] truncate">{post.handle}</span>
                      </div>
                      <div className="text-[11px] text-[#7c8594]">
                        {post.postedAgo} · {post.genre} · {post.bpm} BPM
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setFollowedHandles((p) => ({ ...p, [post.handle]: !p[post.handle] }))}
                    className={`inline-flex h-7 items-center gap-1 rounded-full px-3 text-[11px] font-semibold cursor-pointer ${
                      isFollowed
                        ? "bg-[#f0f3f5] text-[#222529]"
                        : "bg-[#3b5bff]/10 text-[#3b5bff] hover:bg-[#3b5bff] hover:text-white"
                    }`}
                  >
                    {isFollowed ? <Check className="h-3 w-3" /> : <UserPlus className="h-3 w-3" />}
                    {isFollowed ? "Following" : "Follow"}
                  </button>
                </div>

                {/* Post Caption + Tags */}
                <p className="text-sm text-[#222529] leading-relaxed">
                  {post.caption}{" "}
                  <span className="text-[#3b5bff] font-medium">{post.hashtags.join(" ")}</span>
                </p>

                {/* Embedded Track Card */}
                <div className="rounded-xl border border-[#e5e9ee] bg-[#fafbfc] p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <img src={post.cover} alt={post.title} className="h-12 w-12 rounded-lg object-cover shrink-0" />
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-semibold text-[#222529]">{post.title}</h3>
                        <div className="text-xs text-[#5d646e]">
                          {post.artist} · Key {post.key} · {post.duration}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        toggleTrack({
                          id: post.id,
                          title: post.title,
                          artist: post.artist,
                          handle: post.handle,
                          bpm: post.bpm,
                          seed: post.seed,
                          cover: post.cover,
                          genre: post.genre,
                        })
                      }
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full cursor-pointer transition ${
                        playingThis ? "bg-[#3b5bff] text-white" : "bg-[#222529] text-white hover:bg-[#3b5bff]"
                      }`}
                      aria-label={playingThis ? `Pause ${post.title}` : `Play ${post.title}`}
                    >
                      {playingThis ? <Square className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
                    </button>
                  </div>

                  <FeedWaveform seed={post.seed} isPlaying={playingThis} pinnedComments={post.pinnedComments} />
                </div>

                {/* BandLab Engagement Row */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#5d646e]">
                  <div className="flex items-center gap-4">
                    <button
                      type="button"
                      onClick={() => setLikedIds((p) => ({ ...p, [post.id]: !p[post.id] }))}
                      className={`inline-flex items-center gap-1.5 cursor-pointer ${
                        liked ? "text-red-500 font-semibold" : "hover:text-[#222529]"
                      }`}
                    >
                      <Heart className={`h-4 w-4 ${liked ? "fill-current" : ""}`} />
                      {post.likes + (liked ? 1 : 0)}
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenCommentId((cur) => (cur === post.id ? null : post.id))}
                      className="inline-flex items-center gap-1.5 hover:text-[#222529] cursor-pointer"
                    >
                      <MessageSquare className="h-4 w-4" />
                      {post.comments + comments.length}
                    </button>
                    <button
                      type="button"
                      onClick={() => setRepostedIds((p) => ({ ...p, [post.id]: !p[post.id] }))}
                      className={`inline-flex items-center gap-1.5 cursor-pointer ${
                        reposted ? "text-emerald-600 font-semibold" : "hover:text-[#222529]"
                      }`}
                    >
                      <Repeat2 className="h-4 w-4" />
                      {post.reposts + (reposted ? 1 : 0)}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (typeof window !== "undefined" && navigator.clipboard?.writeText) {
                          void navigator.clipboard.writeText(`${window.location.origin}/studio?fork=${encodeURIComponent(post.title)}`);
                        }
                      }}
                      className="inline-flex items-center gap-1 hover:text-[#222529] cursor-pointer"
                      title="Copy track link"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <Link
                    href={`/studio?fork=${encodeURIComponent(post.title)}&bpm=${post.bpm}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#d5dce3] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#222529] hover:border-[#3b5bff] hover:text-[#3b5bff]"
                  >
                    <GitFork className="h-3.5 w-3.5" />
                    Fork ({post.forks})
                  </Link>
                </div>

                {openCommentId === post.id && (
                  <div className="border-t border-[#eef1f5] pt-3 space-y-2">
                    {comments.map((c, idx) => (
                      <div key={idx} className="rounded-xl bg-[#f4f6f8] px-3 py-2 text-xs">
                        <span className="font-semibold text-[#222529]">{c.author}:</span> {c.text}
                      </div>
                    ))}
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={commentDraft}
                        onChange={(e) => setCommentDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddComment(post.id);
                          }
                        }}
                        placeholder="Add a comment..."
                        className="flex-1 rounded-full border border-[#d5dce3] px-3.5 py-1.5 text-xs focus:border-[#3b5bff] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddComment(post.id)}
                        className="rounded-full bg-[#222529] p-2 text-white hover:bg-[#3b5bff] cursor-pointer"
                        aria-label="Send comment"
                      >
                        <Send className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </section>

        {/* RIGHT BANDLAB DISCOVERY SIDEBAR */}
        <aside className="lg:col-span-3 space-y-4">
          <div className="sticky top-[84px] space-y-4">
            {/* Suggested Creators */}
            <div className="rounded-2xl border border-[#e2e7ec] bg-white p-4 space-y-3">
              <div className="text-xs font-semibold text-[#222529]">Creators to Follow</div>
              <div className="space-y-2.5">
                {SUGGESTED_CREATORS.map((c) => {
                  const following = Boolean(followedHandles[c.handle]);
                  return (
                    <div key={c.handle} className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          style={{ backgroundColor: c.color }}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white"
                        >
                          {c.name.slice(0, 1)}
                        </span>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-[#222529]">{c.name}</div>
                          <div className="truncate text-[10px] text-[#5d646e]">
                            {c.role} · {c.followers}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setFollowedHandles((p) => ({ ...p, [c.handle]: !p[c.handle] }))}
                        className={`rounded-full px-2.5 py-1 text-[10px] font-semibold cursor-pointer ${
                          following ? "bg-[#f0f3f5] text-[#222529]" : "bg-[#222529] text-white hover:bg-[#3b5bff]"
                        }`}
                      >
                        {following ? "Following" : "Follow"}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Trending FX Presets (1-click Try in Studio) */}
            <div className="rounded-2xl border border-[#e2e7ec] bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-semibold text-[#222529] flex items-center gap-1.5">
                  <Flame className="h-3.5 w-3.5 text-[#3b5bff]" /> Popular FX Presets
                </div>
                <Link href="/plugins" className="text-[11px] font-semibold text-[#3b5bff] hover:underline">
                  All
                </Link>
              </div>
              <div className="space-y-2">
                {BUILTIN_FX_PRESETS.slice(0, 4).map((preset) => (
                  <Link
                    key={preset.id}
                    href={`/studio?preset=${encodeURIComponent(preset.id)}`}
                    className="block rounded-xl border border-[#eef1f5] bg-[#f8f9fb] p-2.5 hover:border-[#3b5bff] transition"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#222529]">{preset.name}</span>
                      <span className="text-[10px] font-semibold text-[#3b5bff]">Try →</span>
                    </div>
                    <div className="text-[10px] text-[#5d646e] mt-0.5">
                      {preset.category} · {preset.modules.length} pedals
                    </div>
                  </Link>
                ))}
              </div>
            </div>

            {/* Trending Tags */}
            <div className="rounded-2xl border border-[#e2e7ec] bg-white p-4 space-y-2.5">
              <div className="text-xs font-semibold text-[#222529]">Trending Tags</div>
              <div className="flex flex-wrap gap-1.5">
                {TRENDING_TAGS.map((tag) => (
                  <Link
                    key={tag}
                    href="/explore"
                    className="rounded-full bg-[#f0f3f5] px-3 py-1 text-[11px] font-medium text-[#222529] hover:bg-[#3b5bff] hover:text-white transition"
                  >
                    {tag}
                  </Link>
                ))}
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

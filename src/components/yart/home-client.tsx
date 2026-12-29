/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Flame,
  Headphones,
  Radio,
  Zap,
  Guitar,
  Disc3,
  Heart,
  MessageCircle,
  GitFork,
  ChevronUp,
  ChevronDown,
  Play,
  Square,
  PenSquare,
  Send,
  Sliders,
  Trash2,
} from "lucide-react";
import { BASE_EXPLORE_TRACKS } from "@/lib/catalog-data";
import { usePlayer } from "@/components/yart/global-player";
import { useAuth } from "@/components/yart/auth-provider";
import { isAdminHandle, isAdminUser } from "@/lib/admin";
import {
  deleteCloudComment,
  fetchAllCloudComments,
  formatRelativeTime,
  loadLocalComments,
  loadLocalLikes,
  mergeCommentsMap,
  postCloudComment,
  saveLocalLikes,
  subscribeToSocialComments,
  type SocialComment,
} from "@/lib/social-store";

const GENRE_FILTERS = [
  { id: "Hot Now", label: "Hot Now", icon: Flame },
  { id: "Hip-Hop", label: "Hip Hop", icon: Headphones },
  { id: "Electronic", label: "Dance & EDM", icon: Radio },
  { id: "Trap", label: "Trap & Rap", icon: Zap },
  { id: "Rock", label: "Rock", icon: Guitar },
  { id: "Lo-Fi", label: "Lo-Fi", icon: Disc3 },
];

interface FeedComment {
  id: string;
  author: string;
  text: string;
  time: string;
}

const DEFAULT_SEED_COMMENTS: FeedComment[] = [
  { id: "c1", author: "@koraanalog", text: "808s sit super clean in the mix", time: "2h ago" },
  { id: "c2", author: "@milavance", text: "Let me hop on this beat", time: "1d ago" },
];

const CARD_GRADIENTS = [
  "from-[#3a1659] via-[#1c102e] to-[#0d0a14]",
  "from-[#1b294d] via-[#111629] to-[#0b0d14]",
  "from-[#3b1526] via-[#1e0f18] to-[#0d0a10]",
  "from-[#14383a] via-[#0e1f22] to-[#0a0f12]",
];

export function HomeClient() {
  const { currentTrack, isPlaying, toggleTrack } = usePlayer();
  const { user } = useAuth();
  const [activeGenre, setActiveGenre] = useState("Hot Now");
  const [activeIndex, setActiveIndex] = useState(0);
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [followedArtists, setFollowedArtists] = useState<Record<string, boolean>>({});
  const [commentInput, setCommentInput] = useState("");
  const [commentNotice, setCommentNotice] = useState<string | null>(null);
  const [commentsByTrack, setCommentsByTrack] = useState<Record<string, SocialComment[]>>({});

  useEffect(() => {
    let active = true;
    const refreshCloud = () => {
      void fetchAllCloudComments().then((merged) => {
        if (active) setCommentsByTrack(merged);
      });
    };
    void Promise.resolve().then(() => {
      if (!active) return;
      setLikedIds(loadLocalLikes());
      setCommentsByTrack(loadLocalComments());
    });
    refreshCloud();
    const unsub = subscribeToSocialComments((incoming) => {
      setCommentsByTrack((prev) => mergeCommentsMap(prev, [incoming]));
    });
    window.addEventListener("focus", refreshCloud);
    const poll = window.setInterval(refreshCloud, 15000);
    return () => {
      active = false;
      unsub();
      window.removeEventListener("focus", refreshCloud);
      window.clearInterval(poll);
    };
  }, [user?.id]);

  const filteredTracks = useMemo(() => {
    if (activeGenre === "Hot Now") return BASE_EXPLORE_TRACKS;
    const matched = BASE_EXPLORE_TRACKS.filter((t) =>
      t.genre.toLowerCase().includes(activeGenre.toLowerCase().split(" ")[0]),
    );
    return matched.length > 0 ? matched : BASE_EXPLORE_TRACKS;
  }, [activeGenre]);

  const safeIndex = activeIndex % filteredTracks.length;
  const track = filteredTracks[safeIndex] ?? BASE_EXPLORE_TRACKS[0];
  const isTrackPlaying = currentTrack?.id === track.id && isPlaying;
  const isLiked = Boolean(likedIds[track.id]);
  const isFollowed = Boolean(followedArtists[track.artist]);

  const liveComments: FeedComment[] = (commentsByTrack[track.id] ?? []).map((c) => ({
    id: c.id,
    author: c.author,
    text: c.text,
    time: formatRelativeTime(c.createdAt),
  }));
  const trackComments: FeedComment[] = [...liveComments, ...DEFAULT_SEED_COMMENTS];

  const handleToggleLike = (trackId: string) => {
    setLikedIds((prev) => {
      const next = { ...prev, [trackId]: !prev[trackId] };
      saveLocalLikes(next);
      return next;
    });
  };

  const handlePrev = () => {
    setActiveIndex((i) => (i - 1 + filteredTracks.length) % filteredTracks.length);
  };

  const handleNext = () => {
    setActiveIndex((i) => (i + 1) % filteredTracks.length);
  };

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setCommentNotice("Please log in to post a comment.");
      return;
    }
    const text = commentInput.trim();
    if (!text) return;
    const author = `@${user.handle}`;
    setCommentInput("");
    setCommentNotice(null);
    const res = await postCloudComment(track.id, author, text);
    setCommentsByTrack((prev) => mergeCommentsMap(prev, [res.comment]));
    if (!res.syncedOnline && res.error) {
      setCommentNotice(res.error);
    }
  };

  const gradient = CARD_GRADIENTS[safeIndex % CARD_GRADIENTS.length];

  return (
    <div className="min-h-[calc(100vh-60px)] bg-black text-white pb-24">
      <div className="mx-auto max-w-[1320px] px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-[220px_minmax(0,460px)_minmax(0,380px)] justify-center gap-6 items-start">
        {/* LEFT SIDEBAR: GENRES + NEW POST (BANDLAB s15.png) */}
        <aside className="space-y-1.5">
          {GENRE_FILTERS.map((g) => {
            const Icon = g.icon;
            const active = activeGenre === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() => {
                  setActiveGenre(g.id);
                  setActiveIndex(0);
                }}
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition cursor-pointer ${
                  active ? "bg-[#1a1a22] text-white" : "text-white/65 hover:bg-white/5 hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {g.label}
              </button>
            );
          })}

          <div className="pt-4 space-y-3">
            <Link
              href="/studio"
              className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-white text-sm font-semibold text-black hover:bg-white/90 transition"
            >
              <PenSquare className="h-4 w-4" />
              New Post
            </Link>

            <Link
              href="/studio"
              className="block rounded-2xl border border-purple-500/30 bg-gradient-to-br from-[#231042] to-[#0e081a] p-4 hover:border-[#a855f7] transition"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-white">
                <Sliders className="h-4 w-4 text-[#a855f7]" />
                YartLab Studio
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-white/60">
                Record vocals, load FX presets, AutoPitch, and collaborate live for free.
              </p>
            </Link>
          </div>
        </aside>

        {/* CENTER: BANDLAB VERTICAL DISCOVER PLAYER CARD + RAIL */}
        <div className="flex items-center justify-center gap-3">
          <div
            className={`relative w-full max-w-[380px] h-[560px] rounded-2xl bg-gradient-to-b ${gradient} border border-white/10 flex flex-col justify-between p-5 overflow-hidden shadow-2xl`}
          >
            {/* Top genre pill */}
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-black/40 px-3 py-1 text-[11px] font-medium text-white/80 backdrop-blur-sm">
                {track.genre} · {track.bpm} BPM
              </span>
              <span className="text-[11px] text-white/50">
                {safeIndex + 1} / {filteredTracks.length}
              </span>
            </div>

            {/* Center Cover Art + Play Overlay */}
            <div className="flex flex-col items-center justify-center my-auto">
              <button
                type="button"
                onClick={() =>
                  toggleTrack({
                    id: track.id,
                    title: track.title,
                    artist: track.artist,
                    bpm: track.bpm,
                    seed: track.seed,
                    cover: track.cover,
                    genre: track.genre,
                  })
                }
                className="group relative h-52 w-52 rounded-2xl overflow-hidden shadow-2xl border border-white/15 cursor-pointer"
                aria-label={isTrackPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
              >
                <img
                  src={track.cover}
                  alt={track.title}
                  className="h-full w-full object-cover group-hover:scale-105 transition duration-300"
                />
                <div className="absolute inset-0 bg-black/35 flex items-center justify-center group-hover:bg-black/20 transition">
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/95 text-black shadow-xl">
                    {isTrackPlaying ? (
                      <Square className="h-5 w-5 fill-current" />
                    ) : (
                      <Play className="h-6 w-6 fill-current ml-0.5" />
                    )}
                  </span>
                </div>
              </button>
            </div>

            {/* Bottom Track Meta Pill */}
            <div className="rounded-xl bg-black/50 backdrop-blur-md border border-white/10 p-3 flex items-center gap-3">
              <img src={track.cover} alt="" className="h-10 w-10 rounded-lg object-cover shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-bold text-white">{track.title}</div>
                <div className="truncate text-xs text-white/60">
                  {track.artist} · {track.genre}
                </div>
              </div>
              <Link
                href={`/studio?fork=${encodeURIComponent(track.title)}&bpm=${track.bpm}`}
                className="rounded-full bg-[#7c3aed] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#6d28d9] shrink-0"
              >
                Fork
              </Link>
            </div>
          </div>

          {/* RIGHT ACTION RAIL (Prev, Next, Like, Comment, Fork) */}
          <div className="flex flex-col items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous track"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#181820] border border-white/10 text-white/80 hover:bg-[#252530] hover:text-white cursor-pointer"
            >
              <ChevronUp className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              aria-label="Next track"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#181820] border border-white/10 text-white/80 hover:bg-[#252530] hover:text-white cursor-pointer"
            >
              <ChevronDown className="h-5 w-5" />
            </button>

            <div className="h-2" />

            <button
              type="button"
              onClick={() => handleToggleLike(track.id)}
              className="flex flex-col items-center gap-1 cursor-pointer group"
            >
              <span
                className={`flex h-11 w-11 items-center justify-center rounded-full border transition ${
                  isLiked
                    ? "bg-[#7c3aed] border-[#a855f7] text-white"
                    : "bg-[#181820] border-white/10 text-white/80 group-hover:bg-[#252530]"
                }`}
              >
                <Heart className={`h-5 w-5 ${isLiked ? "fill-current" : ""}`} />
              </span>
              <span className="text-[11px] font-medium text-white/70">
                {track.likes + (isLiked ? 1 : 0)}
              </span>
            </button>

            <div className="flex flex-col items-center gap-1">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#181820] border border-white/10 text-white/80">
                <MessageCircle className="h-5 w-5" />
              </span>
              <span className="text-[11px] font-medium text-white/70">{trackComments.length}</span>
            </div>

            <Link
              href={`/studio?fork=${encodeURIComponent(track.title)}&bpm=${track.bpm}`}
              title="Fork in Studio"
              className="flex flex-col items-center gap-1 group"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#181820] border border-white/10 text-white/80 group-hover:bg-[#7c3aed] group-hover:text-white transition">
                <GitFork className="h-5 w-5" />
              </span>
              <span className="text-[11px] font-medium text-white/70">Fork</span>
            </Link>
          </div>
        </div>

        {/* RIGHT COLUMN: ARTIST + COMMENTS PANEL (BANDLAB s15.png) */}
        <section className="rounded-2xl border border-white/10 bg-[#121218] flex flex-col h-[560px] overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 p-4">
            <div className="flex items-center gap-3 min-w-0">
              <img src={track.cover} alt={track.artist} className="h-10 w-10 rounded-full object-cover shrink-0" />
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-white">{track.artist}</div>
                <div className="truncate text-xs text-white/50">@{track.handle}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setFollowedArtists((prev) => ({ ...prev, [track.artist]: !prev[track.artist] }))}
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                isFollowed
                  ? "border border-white/20 bg-transparent text-white"
                  : "bg-[#24242f] text-white hover:bg-[#323242]"
              }`}
            >
              {isFollowed ? "Following" : "Follow"}
            </button>
          </div>

          <div className="border-b border-white/10 px-4 py-3 text-xs text-white/80 space-y-1.5">
            <p className="font-medium text-white">{track.title}</p>
            <p className="text-white/55">
              #{track.genre.toLowerCase().replace(/[^a-z0-9]/g, "")} #yartlab #{track.bpm}bpm #fyp
            </p>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {trackComments.map((cm) => {
              const cmIsAdmin = isAdminHandle(cm.author);
              const canDelete = isAdminUser(user) && cm.id !== "c1" && cm.id !== "c2";
              return (
                <div key={cm.id} className="flex items-start gap-2.5 text-xs group">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#241645] text-[11px] font-bold text-[#d8b4fe] uppercase">
                    {cm.author.replace("@", "").slice(0, 1)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                        {cm.author}
                        {cmIsAdmin && (
                          <span className="rounded bg-amber-500/20 border border-amber-400/40 px-1.5 py-0.2 text-[9px] font-bold uppercase text-amber-300">
                            ADMIN
                          </span>
                        )}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] text-white/40">{cm.time}</span>
                        {canDelete && (
                          <button
                            type="button"
                            title="Admin: delete comment"
                            onClick={async () => {
                              await deleteCloudComment(cm.id, track.id);
                              setCommentsByTrack((prev) => ({
                                ...prev,
                                [track.id]: (prev[track.id] ?? []).filter((c) => c.id !== cm.id),
                              }));
                            }}
                            className="text-rose-400/70 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        )}
                      </div>
                    </div>
                    <p className="mt-0.5 text-white/80">{cm.text}</p>
                  </div>
                </div>
              );
            })}
          </div>

          {commentNotice && (
            <div className="border-t border-amber-500/30 bg-amber-950/40 px-3 py-1.5 text-[11px] text-amber-200">
              {commentNotice}
            </div>
          )}

          <form onSubmit={handlePostComment} className="border-t border-white/10 p-3 flex items-center gap-2">
            <input
              type="text"
              value={commentInput}
              onChange={(e) => setCommentInput(e.target.value)}
              placeholder="Leave a comment..."
              className="h-9 flex-1 rounded-full bg-[#1a1a22] border border-white/10 px-3.5 text-xs text-white placeholder:text-white/40 focus:border-[#a855f7] focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Post comment"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#7c3aed] text-white hover:bg-[#6d28d9] cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}

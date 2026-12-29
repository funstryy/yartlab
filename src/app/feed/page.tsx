/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  Play,
  Square,
  Heart,
  MessageCircle,
  GitFork,
  ChevronUp,
  ChevronDown,
  Send,
  Video,
  Music,
  Film,
  Plus,
  Check,
  Trash2,
} from "lucide-react";
import dynamic from "next/dynamic";
import { BASE_EXPLORE_TRACKS } from "@/lib/catalog-data";
import { usePlayer } from "@/components/yart/global-player";
import { useAuth } from "@/components/yart/auth-provider";
import { isAdminHandle, isAdminUser } from "@/lib/admin";
import {
  VIDEO_FILTERS,
  type EditedMusicVideo,
} from "@/components/yart/music-video-editor";
import {
  deleteCloudComment,
  fetchAllCloudComments,
  fetchCloudPosts,
  formatRelativeTime,
  loadLocalComments,
  loadLocalLikes,
  loadLocalPosts,
  mergeCommentsMap,
  postCloudComment,
  publishCloudPost,
  saveLocalLikes,
  subscribeToSocialComments,
  subscribeToSocialPosts,
  type CloudFeedPost,
  type SocialComment,
} from "@/lib/social-store";

const MusicVideoEditor = dynamic(
  () => import("@/components/yart/music-video-editor").then((m) => m.MusicVideoEditor),
  { ssr: false },
);

type FeedMode = "foryou" | "following" | "videos";

interface VideoFeedItem {
  id: string;
  trackId: string;
  authorName: string;
  authorHandle: string;
  avatar: string;
  time: string;
  caption: string;
  songTitle: string;
  songBpm: number;
  songSeed: number;
  cover: string;
  videoUrl?: string;
  audioUrl?: string;
  trimStartSec: number;
  trimEndSec: number;
  filterId: string;
  playbackRate: number;
  overlayText: string;
  overlayStyle: "bold" | "neon" | "minimal" | "vhs";
  overlayPosition: "top" | "center" | "bottom";
  beatPulse: boolean;
  likes: number;
  comments: Array<{ id: string; author: string; text: string; time: string }>;
}

const INITIAL_FEED: VideoFeedItem[] = BASE_EXPLORE_TRACKS.map((t, i) => ({
  id: `vid-${t.id}`,
  trackId: t.id,
  authorName: t.artist,
  authorHandle: t.handle,
  avatar: t.cover,
  time: i === 0 ? "1h ago" : `${i + 1}d ago`,
  caption:
    i === 0
      ? `Shot a quick visual for "${t.title}" in YartLab Video Editor #yartlab #musicvideo #fyp`
      : `New ${t.genre} visual · ${t.bpm} BPM #yartlab #${t.genre.toLowerCase().replace(/[^a-z0-9]/g, "")}`,
  songTitle: t.title,
  songBpm: t.bpm,
  songSeed: t.seed,
  cover: t.cover,
  trimStartSec: 0,
  trimEndSec: 15,
  filterId: i % 2 === 0 ? "purple-haze" : "neon",
  playbackRate: 1,
  overlayText: i === 0 ? t.title : "",
  overlayStyle: i === 0 ? "neon" : "bold",
  overlayPosition: "center",
  beatPulse: true,
  likes: t.likes,
  comments: [
    { id: "vc-1", author: "@koraanalog", text: "Visuals go crazy with this beat", time: "25m ago" },
    { id: "vc-2", author: "@milavance", text: "Need the vocal preset on this one", time: "2h ago" },
  ],
}));

function cloudPostToFeedItem(p: CloudFeedPost): VideoFeedItem {
  return {
    id: p.id,
    trackId: p.trackId || p.id,
    authorName: p.authorName,
    authorHandle: p.authorHandle,
    avatar: p.avatar,
    time: formatRelativeTime(p.createdAt),
    caption: p.caption,
    songTitle: p.songTitle,
    songBpm: p.songBpm,
    songSeed: p.songSeed,
    cover: p.cover,
    videoUrl: p.videoUrl,
    audioUrl: p.audioUrl,
    trimStartSec: p.trimStartSec,
    trimEndSec: p.trimEndSec,
    filterId: p.filterId,
    playbackRate: p.playbackRate,
    overlayText: p.overlayText,
    overlayStyle: p.overlayStyle,
    overlayPosition: p.overlayPosition,
    beatPulse: p.beatPulse,
    likes: p.likes,
    comments: [],
  };
}

function mergeFeedItems(cloudPosts: CloudFeedPost[], prev: VideoFeedItem[]): VideoFeedItem[] {
  const byId = new Map<string, VideoFeedItem>();
  for (const cp of cloudPosts) {
    byId.set(cp.id, cloudPostToFeedItem(cp));
  }
  for (const item of prev) {
    if (!byId.has(item.id)) byId.set(item.id, item);
  }
  return Array.from(byId.values());
}

export default function FeedPage() {
  const { currentTrack, isPlaying, toggleTrack } = usePlayer();
  const { user } = useAuth();
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  const [mode, setMode] = useState<FeedMode>("foryou");
  const [items, setItems] = useState<VideoFeedItem[]>(INITIAL_FEED);
  const [activeIndex, setActiveIndex] = useState(0);
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [followed, setFollowed] = useState<Record<string, boolean>>({});
  const [commentInput, setCommentInput] = useState("");
  const [commentNotice, setCommentNotice] = useState<string | null>(null);
  const [commentsByTrack, setCommentsByTrack] = useState<Record<string, SocialComment[]>>({});
  const [editorOpen, setEditorOpen] = useState(false);
  const [editorInitialSong, setEditorInitialSong] = useState<
    { title: string; bpm: number; seed: number; cover: string } | undefined
  >(undefined);

  useEffect(() => {
    let active = true;
    const refreshCloud = () => {
      void fetchAllCloudComments().then((merged) => {
        if (active) setCommentsByTrack(merged);
      });
      void fetchCloudPosts().then((cloudPosts) => {
        if (active && cloudPosts.length > 0) {
          setItems((prev) => mergeFeedItems(cloudPosts, prev));
        }
      });
    };
    void Promise.resolve().then(() => {
      if (!active) return;
      setLikedIds(loadLocalLikes());
      setCommentsByTrack(loadLocalComments());
      const localPosts = loadLocalPosts();
      if (localPosts.length > 0) {
        setItems((prev) => mergeFeedItems(localPosts, prev));
      }
    });
    refreshCloud();
    const unsubComments = subscribeToSocialComments((incoming) => {
      setCommentsByTrack((prev) => mergeCommentsMap(prev, [incoming]));
    });
    const unsubPosts = subscribeToSocialPosts((incomingPost) => {
      setItems((prev) => mergeFeedItems([incomingPost], prev));
    });
    window.addEventListener("focus", refreshCloud);
    const poll = window.setInterval(refreshCloud, 15000);
    return () => {
      active = false;
      unsubComments();
      unsubPosts();
      window.removeEventListener("focus", refreshCloud);
      window.clearInterval(poll);
    };
  }, [user?.id]);

  const visibleItems = useMemo(() => {
    if (mode === "videos") {
      const uploaded = items.filter((it) => Boolean(it.videoUrl));
      return uploaded.length > 0 ? uploaded : items;
    }
    if (mode === "following") {
      const f = items.filter((it) => followed[it.authorHandle]);
      return f.length > 0 ? f : items;
    }
    return items;
  }, [items, mode, followed]);

  const safeIdx = activeIndex % visibleItems.length;
  const current = visibleItems[safeIdx] ?? items[0];
  const activeFilter = VIDEO_FILTERS.find((f) => f.id === current.filterId) ?? VIDEO_FILTERS[0];
  const isAudioPlaying = currentTrack?.id === current.id && isPlaying;
  const isLiked = Boolean(likedIds[current.trackId]);
  const isFollowing = Boolean(followed[current.authorHandle]);

  const liveComments = (commentsByTrack[current.trackId] ?? []).map((c) => ({
    id: c.id,
    author: c.author,
    text: c.text,
    time: formatRelativeTime(c.createdAt),
  }));
  const currentComments = [...liveComments, ...current.comments];

  const handleTogglePlay = () => {
    toggleTrack({
      id: current.id,
      title: current.songTitle,
      artist: current.authorName,
      bpm: current.songBpm,
      seed: current.songSeed,
      cover: current.cover,
    });
    const v = videoElRef.current;
    if (v) {
      if (v.paused) {
        v.playbackRate = current.playbackRate;
        void v.play();
      } else {
        v.pause();
      }
    }
  };

  const handlePublishVideo = async (edited: EditedMusicVideo) => {
    const createdAt = new Date().toISOString();
    const cloudPost: CloudFeedPost = {
      id: edited.id,
      trackId: edited.id,
      authorId: user?.id,
      authorName: user?.displayName ?? "Creator",
      authorHandle: user?.handle ?? "yart_creator",
      avatar: user?.avatarUrl ?? edited.cover,
      createdAt,
      caption: edited.caption,
      songTitle: edited.songTitle,
      songBpm: edited.songBpm,
      songSeed: edited.songSeed,
      cover: edited.cover,
      videoUrl: edited.videoUrl,
      audioUrl: edited.audioUrl,
      trimStartSec: edited.trimStartSec,
      trimEndSec: edited.trimEndSec,
      filterId: edited.filterId,
      playbackRate: edited.playbackRate,
      overlayText: edited.overlayText,
      overlayStyle: edited.overlayStyle,
      overlayPosition: edited.overlayPosition,
      beatPulse: edited.beatPulse,
      likes: 1,
    };
    const newItem = cloudPostToFeedItem(cloudPost);
    setItems((prev) => [newItem, ...prev.filter((it) => it.id !== newItem.id)]);
    setMode("foryou");
    setActiveIndex(0);
    const res = await publishCloudPost(cloudPost);
    if (!res.syncedOnline && res.error) {
      setCommentNotice(`Post saved locally, cloud sync error: ${res.error}`);
    }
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
    const res = await postCloudComment(current.trackId, author, text);
    setCommentsByTrack((prev) => mergeCommentsMap(prev, [res.comment]));
    if (!res.syncedOnline && res.error) {
      setCommentNotice(res.error);
    }
  };

  const overlayPosClass =
    current.overlayPosition === "top"
      ? "top-12"
      : current.overlayPosition === "bottom"
        ? "bottom-28"
        : "top-1/2 -translate-y-1/2";

  const overlayTextClass =
    current.overlayStyle === "neon"
      ? "text-2xl font-extrabold text-[#e9d5ff] drop-shadow-[0_0_16px_rgba(168,85,247,0.95)] tracking-wide uppercase"
      : current.overlayStyle === "vhs"
        ? "font-mono text-sm font-bold text-amber-200 bg-black/60 px-3 py-1 tracking-widest uppercase"
        : current.overlayStyle === "minimal"
          ? "text-xs font-semibold text-white bg-black/55 backdrop-blur-md px-3 py-1 rounded-full border border-white/15"
          : "text-2xl font-black text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)] tracking-tight";

  return (
    <div className="min-h-[calc(100vh-60px)] bg-black text-white pb-24">
      {/* TOP BAR: TIKTOK FEED TABS + CREATE MUSIC VIDEO BUTTON */}
      <div className="border-b border-white/10">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            {(
              [
                { id: "foryou", label: "For You" },
                { id: "following", label: "Following" },
                { id: "videos", label: "Music Videos" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setMode(t.id);
                  setActiveIndex(0);
                }}
                className={`py-3.5 text-sm font-semibold border-b-2 transition cursor-pointer ${
                  mode === t.id ? "border-white text-white" : "border-transparent text-white/50 hover:text-white"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              setEditorInitialSong(undefined);
              setEditorOpen(true);
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] px-4 text-xs font-semibold text-white hover:brightness-110 shadow-[0_0_16px_rgba(168,85,247,0.35)] cursor-pointer"
          >
            <Video className="h-3.5 w-3.5" />
            Create Music Video
          </button>
        </div>
      </div>

      {/* MAIN TIKTOK VERTICAL STAGE + ACTION RAIL + COMMENTS */}
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 py-6 grid grid-cols-1 lg:grid-cols-[1fr_360px] justify-center gap-8 items-start">
        {/* CENTER: 9:16 VERTICAL VIDEO PLAYER + RIGHT ACTION RAIL */}
        <div className="flex items-center justify-center gap-4">
          <div className="relative w-full max-w-[370px] h-[630px] rounded-2xl overflow-hidden border border-white/15 bg-[#0b0714] shadow-2xl select-none">
            {current.videoUrl ? (
              <video
                key={current.id}
                ref={videoElRef}
                src={current.videoUrl}
                playsInline
                loop
                autoPlay
                muted={!isAudioPlaying}
                onTimeUpdate={(e) => {
                  if (current.trimEndSec > current.trimStartSec && e.currentTarget.currentTime >= current.trimEndSec) {
                    e.currentTarget.currentTime = current.trimStartSec;
                  }
                }}
                style={{ filter: activeFilter.cssFilter }}
                onClick={handleTogglePlay}
                className="h-full w-full object-cover cursor-pointer"
              />
            ) : (
              <div
                onClick={handleTogglePlay}
                style={{ filter: activeFilter.cssFilter }}
                className="h-full w-full flex flex-col items-center justify-center p-6 bg-gradient-to-b from-[#33135c] via-[#150b29] to-black cursor-pointer"
              >
                <div className="relative">
                  <img
                    src={current.cover}
                    alt={current.songTitle}
                    className={`h-56 w-56 rounded-2xl object-cover shadow-2xl border border-white/20 transition-transform duration-300 ${
                      isAudioPlaying && current.beatPulse ? "scale-105" : ""
                    }`}
                  />
                  <span className="absolute inset-0 flex items-center justify-center">
                    <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white/95 text-black shadow-xl">
                      {isAudioPlaying ? (
                        <Square className="h-5 w-5 fill-current" />
                      ) : (
                        <Play className="h-6 w-6 fill-current ml-0.5" />
                      )}
                    </span>
                  </span>
                </div>
              </div>
            )}

            {activeFilter.overlayClass && (
              <div className={`pointer-events-none absolute inset-0 ${activeFilter.overlayClass}`} />
            )}

            {/* Top Counter Badge */}
            <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-center justify-between text-[11px]">
              <span className="rounded-full bg-black/50 backdrop-blur-sm px-2.5 py-1 text-white/85 font-medium">
                {current.videoUrl ? "Music Video" : "Audio Visual"} · {activeFilter.label}
              </span>
              <span className="rounded-full bg-black/50 backdrop-blur-sm px-2.5 py-1 text-white/65 font-mono">
                {safeIdx + 1} / {visibleItems.length}
              </span>
            </div>

            {/* Overlay Text / Lyrics */}
            {current.overlayText && (
              <div className={`pointer-events-none absolute inset-x-5 text-center ${overlayPosClass}`}>
                <span className={overlayTextClass}>{current.overlayText}</span>
              </div>
            )}

            {/* Bottom-Left TikTok Creator + Caption + Song Ticker */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent p-4 pt-12 space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-white">@{current.authorHandle}</span>
                <span className="text-[11px] text-white/55">· {current.time}</span>
              </div>
              <p className="text-xs text-white/90 line-clamp-2">{current.caption}</p>
              <div className="inline-flex items-center gap-2 rounded-full bg-white/10 backdrop-blur-md px-3 py-1 text-[11px] font-semibold text-white">
                <Music className="h-3.5 w-3.5 text-[#c084fc] animate-spin" style={{ animationDuration: "5s" }} />
                <span className="truncate max-w-[230px]">
                  {current.songTitle} · {current.songBpm} BPM
                </span>
              </div>
            </div>
          </div>

          {/* RIGHT TIKTOK ACTION RAIL */}
          <div className="flex flex-col items-center gap-3.5 shrink-0">
            <button
              type="button"
              onClick={() => setActiveIndex((i) => (i - 1 + visibleItems.length) % visibleItems.length)}
              aria-label="Previous video"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#181822] border border-white/10 text-white/80 hover:bg-[#262635] hover:text-white cursor-pointer"
            >
              <ChevronUp className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setActiveIndex((i) => (i + 1) % visibleItems.length)}
              aria-label="Next video"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-[#181822] border border-white/10 text-white/80 hover:bg-[#262635] hover:text-white cursor-pointer"
            >
              <ChevronDown className="h-5 w-5" />
            </button>

            {/* Creator Avatar + Follow */}
            <button
              type="button"
              onClick={() =>
                setFollowed((prev) => ({ ...prev, [current.authorHandle]: !prev[current.authorHandle] }))
              }
              className="relative cursor-pointer my-1"
              title={isFollowing ? "Following" : `Follow @${current.authorHandle}`}
            >
              <img
                src={current.avatar}
                alt={current.authorName}
                className="h-11 w-11 rounded-full object-cover border-2 border-white"
              />
              <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 flex h-5 w-5 items-center justify-center rounded-full bg-[#a855f7] text-white">
                {isFollowing ? <Check className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
              </span>
            </button>

            {/* Like */}
            <button
              type="button"
              onClick={() =>
                setLikedIds((prev) => {
                  const next = { ...prev, [current.trackId]: !prev[current.trackId] };
                  saveLocalLikes(next);
                  return next;
                })
              }
              className="flex flex-col items-center gap-1 cursor-pointer group"
            >
              <span
                className={`flex h-11 w-11 items-center justify-center rounded-full border transition ${
                  isLiked
                    ? "bg-[#7c3aed] border-[#a855f7] text-white"
                    : "bg-[#181822] border-white/10 text-white/85 group-hover:bg-[#262635]"
                }`}
              >
                <Heart className={`h-5 w-5 ${isLiked ? "fill-current" : ""}`} />
              </span>
              <span className="text-[11px] font-medium text-white/75">
                {current.likes + (isLiked ? 1 : 0)}
              </span>
            </button>

            {/* Comments count */}
            <div className="flex flex-col items-center gap-1">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#181822] border border-white/10 text-white/85">
                <MessageCircle className="h-5 w-5" />
              </span>
              <span className="text-[11px] font-medium text-white/75">{currentComments.length}</span>
            </div>

            {/* Use Sound -> Open Music Video Editor */}
            <button
              type="button"
              onClick={() => {
                setEditorInitialSong({
                  title: current.songTitle,
                  bpm: current.songBpm,
                  seed: current.songSeed,
                  cover: current.cover,
                });
                setEditorOpen(true);
              }}
              title="Use this sound in Music Video Editor"
              className="flex flex-col items-center gap-1 cursor-pointer group"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#181822] border border-white/10 text-[#c084fc] group-hover:bg-[#7c3aed] group-hover:text-white transition">
                <Film className="h-5 w-5" />
              </span>
              <span className="text-[10px] font-medium text-white/75">Use Sound</span>
            </button>

            {/* Fork in Studio */}
            <Link
              href={`/studio?fork=${encodeURIComponent(current.songTitle)}&bpm=${current.songBpm}`}
              className="flex flex-col items-center gap-1 group"
              title="Fork song in YartLab Studio"
            >
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#181822] border border-white/10 text-white/85 group-hover:bg-[#7c3aed] group-hover:text-white transition">
                <GitFork className="h-5 w-5" />
              </span>
              <span className="text-[10px] font-medium text-white/75">Studio</span>
            </Link>
          </div>
        </div>

        {/* RIGHT PANEL: COMMENTS + CREATE VIDEO CTA */}
        <section className="rounded-2xl border border-white/10 bg-[#121218] flex flex-col h-[630px] overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-white/10 p-4">
            <div className="flex items-center gap-3 min-w-0">
              <img src={current.avatar} alt={current.authorName} className="h-10 w-10 rounded-full object-cover shrink-0" />
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-white">{current.authorName}</div>
                <div className="truncate text-xs text-white/50">@{current.authorHandle}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                setFollowed((prev) => ({ ...prev, [current.authorHandle]: !prev[current.authorHandle] }))
              }
              className={`rounded-full px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                isFollowing
                  ? "border border-white/20 text-white"
                  : "bg-[#7c3aed] text-white hover:bg-[#6d28d9]"
              }`}
            >
              {isFollowing ? "Following" : "Follow"}
            </button>
          </div>

          <div className="border-b border-white/10 px-4 py-3 text-xs text-white/85">
            {current.caption}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {currentComments.length === 0 ? (
              <div className="py-12 text-center text-xs text-white/45">
                No comments yet. Be the first to react!
              </div>
            ) : (
              currentComments.map((cm) => {
                const cmIsAdmin = isAdminHandle(cm.author);
                const canDelete = isAdminUser(user) && cm.id !== "vc-1" && cm.id !== "vc-2";
                return (
                  <div key={cm.id} className="flex items-start gap-2.5 text-xs">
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
                                await deleteCloudComment(cm.id, current.trackId);
                                setCommentsByTrack((prev) => ({
                                  ...prev,
                                  [current.trackId]: (prev[current.trackId] ?? []).filter((c) => c.id !== cm.id),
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
              })
            )}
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
              placeholder="Add comment..."
              className="h-9 flex-1 rounded-full bg-[#1a1a22] border border-white/10 px-3.5 text-xs text-white placeholder:text-white/40 focus:border-[#a855f7] focus:outline-none"
            />
            <button
              type="submit"
              aria-label="Send comment"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#7c3aed] text-white hover:bg-[#6d28d9] cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </section>
      </div>

      {/* IN-BROWSER MUSIC VIDEO EDITOR MODAL */}
      <MusicVideoEditor
        open={editorOpen}
        initialSong={editorInitialSong}
        onClose={() => setEditorOpen(false)}
        onPublish={handlePublishVideo}
      />
    </div>
  );
}

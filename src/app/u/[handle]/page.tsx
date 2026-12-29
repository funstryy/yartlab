/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  UserPlus,
  Check,
  Loader2,
  Play,
  Square,
  Sliders,
  ArrowLeft,
  Music2,
  Sparkles,
} from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";
import { useAuth } from "@/components/yart/auth-provider";
import { usePlayer } from "@/components/yart/global-player";
import {
  addCloudFriend,
  fetchCloudFriends,
  fetchCloudPosts,
  formatRelativeTime,
  loadLocalFriends,
  removeCloudFriend,
  type CloudFeedPost,
  type CloudFriendRecord,
  type PublicProfile,
} from "@/lib/social-store";

export default function PublicUserProfilePage() {
  const params = useParams<{ handle: string }>();
  const { user } = useAuth();
  const { currentTrack, isPlaying, toggleTrack } = usePlayer();

  const rawHandle = decodeURIComponent(params?.handle ?? "").replace(/^@/, "");
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [friendsMap, setFriendsMap] = useState<Record<string, CloudFriendRecord>>({});
  const [friendBusy, setFriendBusy] = useState(false);
  const [posts, setPosts] = useState<CloudFeedPost[]>([]);

  useEffect(() => {
    if (!rawHandle) return;
    let active = true;
    void Promise.resolve().then(() => {
      if (active) setFriendsMap(loadLocalFriends());
    });
    void fetchCloudFriends().then((map) => {
      if (active) setFriendsMap(map);
    });

    const loadProfile = async () => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        if (active) setLoading(false);
        return;
      }
      const { data } = await supabase
        .from("profiles")
        .select("id, handle, display_name, avatar_url")
        .ilike("handle", rawHandle)
        .maybeSingle();

      if (active) {
        setProfile((data as PublicProfile | null) ?? null);
        setLoading(false);
      }

      const allPosts = await fetchCloudPosts();
      if (active) {
        const lower = rawHandle.toLowerCase();
        setPosts(allPosts.filter((p) => p.authorHandle.replace(/^@/, "").toLowerCase() === lower));
      }
    };

    void loadProfile();
    return () => {
      active = false;
    };
  }, [rawHandle, user?.id]);

  if (loading) {
    return (
      <div className="min-h-[calc(100vh-60px)] bg-black text-white flex items-center justify-center text-sm text-white/50">
        Loading creator profile…
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-[calc(100vh-60px)] bg-black text-white flex flex-col items-center justify-center gap-4 px-4">
        <h1 className="text-xl font-bold">Creator &ldquo;@{rawHandle}&rdquo; not found</h1>
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2 text-xs font-semibold text-black hover:bg-white/90"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to Home
        </Link>
      </div>
    );
  }

  const isSelf = user?.id === profile.id;
  const isFriend = Boolean(friendsMap[profile.id]);

  const handleToggleFriend = async () => {
    setFriendBusy(true);
    try {
      if (isFriend) {
        await removeCloudFriend(profile.id);
        setFriendsMap((prev) => {
          const next = { ...prev };
          delete next[profile.id];
          return next;
        });
      } else {
        const res = await addCloudFriend(profile);
        if (res.ok) {
          setFriendsMap((prev) => ({
            ...prev,
            [profile.id]: {
              toUserId: profile.id,
              toHandle: profile.handle,
              toDisplayName: profile.display_name,
              createdAt: new Date().toISOString(),
            },
          }));
        }
      }
    } finally {
      setFriendBusy(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-60px)] bg-black text-white pb-24">
      <div className="mx-auto max-w-[1080px] px-4 sm:px-6">
        {/* BandLab-style Cover Banner */}
        <div className="relative h-44 sm:h-52 w-full rounded-b-2xl bg-gradient-to-r from-[#2c0f5e] via-[#17092e] to-[#0b0614] border-x border-b border-white/10 overflow-hidden">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(168,85,247,0.35),transparent_55%)]" />
        </div>

        <div className="mt-4 grid grid-cols-1 lg:grid-cols-[270px_1fr] gap-6 items-start">
          {/* Left Creator Card */}
          <aside className="rounded-2xl border border-white/10 bg-[#111116] p-5 text-center">
            <div className="relative mx-auto -mt-14 h-24 w-24 rounded-full border-4 border-black overflow-hidden bg-[#7c3aed] flex items-center justify-center text-3xl font-bold uppercase shadow-xl">
              {profile.avatar_url ? (
                <img src={profile.avatar_url} alt={profile.display_name} className="h-full w-full object-cover" />
              ) : (
                profile.display_name.slice(0, 1)
              )}
            </div>

            <h1 className="mt-3 text-lg font-bold text-white">{profile.display_name}</h1>
            <div className="text-xs text-white/50">@{profile.handle}</div>
            <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-[#c084fc]">
              <Sparkles className="h-3 w-3" /> YartLab Creator
            </div>

            <div className="mt-4">
              {isSelf ? (
                <Link
                  href="/profile"
                  className="inline-flex h-9 w-full items-center justify-center rounded-full bg-white text-xs font-semibold text-black hover:bg-white/90"
                >
                  Edit Your Profile
                </Link>
              ) : (
                <button
                  type="button"
                  disabled={friendBusy}
                  onClick={() => void handleToggleFriend()}
                  className={`inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                    isFriend
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-500/35"
                      : "bg-gradient-to-r from-[#7c3aed] to-[#a855f7] text-white hover:brightness-110"
                  }`}
                >
                  {friendBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : isFriend ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Friends
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-3.5 w-3.5" /> Add Friend
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="mt-5 grid grid-cols-2 border-t border-white/10 pt-4 text-center">
              <div>
                <div className="text-sm font-bold text-white">{posts.length}</div>
                <div className="text-[10px] text-white/50">Posts</div>
              </div>
              <div>
                <div className="text-sm font-bold text-white">{isFriend ? "Friend" : "Creator"}</div>
                <div className="text-[10px] text-white/50">Status</div>
              </div>
            </div>
          </aside>

          {/* Right: Creator's Online Posts */}
          <section className="rounded-2xl border border-white/10 bg-[#111116] p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-sm font-bold text-white">Posts &amp; Releases</h2>
              <span className="text-xs text-white/45">{posts.length} total</span>
            </div>

            {posts.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Music2 className="mx-auto h-8 w-8 text-white/25" />
                <p className="text-xs text-white/50">@{profile.handle} hasn&apos;t published any posts yet.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {posts.map((post) => {
                  const playing = currentTrack?.id === post.id && isPlaying;
                  return (
                    <div
                      key={post.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#16161d] p-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() =>
                            toggleTrack({
                              id: post.id,
                              title: post.songTitle,
                              artist: post.authorName,
                              bpm: post.songBpm,
                              seed: post.songSeed,
                              cover: post.cover,
                            })
                          }
                          className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-white/10 cursor-pointer"
                        >
                          <img src={post.cover} alt={post.songTitle} className="h-full w-full object-cover" />
                          <span className="absolute inset-0 bg-black/40 flex items-center justify-center text-white">
                            {playing ? <Square className="h-3.5 w-3.5 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
                          </span>
                        </button>
                        <div className="min-w-0">
                          <div className="truncate text-sm font-semibold text-white">{post.songTitle}</div>
                          <div className="truncate text-xs text-white/55">
                            {post.caption || `${post.songBpm} BPM`} · {formatRelativeTime(post.createdAt)}
                          </div>
                        </div>
                      </div>
                      <Link
                        href={`/studio?fork=${encodeURIComponent(post.songTitle)}&bpm=${post.songBpm}`}
                        className="inline-flex h-8 items-center gap-1 rounded-full bg-[#241645] px-3 text-xs font-semibold text-white hover:bg-[#7c3aed] shrink-0"
                      >
                        <Sliders className="h-3 w-3" /> Fork
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

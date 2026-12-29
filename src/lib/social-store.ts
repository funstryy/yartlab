import type { RealtimeChannel } from "@supabase/supabase-js";
import { getSupabaseClient } from "@/lib/supabase";

export interface SocialComment {
  id: string;
  trackId: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface PostCommentResult {
  comment: SocialComment;
  syncedOnline: boolean;
  error?: string;
}

export interface PublicProfile {
  id: string;
  handle: string;
  display_name: string;
  avatar_url: string | null;
}

export interface CloudFriendRecord {
  toUserId: string;
  toHandle: string;
  toDisplayName: string;
  createdAt: string;
}

export interface CloudFeedPost {
  id: string;
  trackId: string;
  authorId?: string;
  authorName: string;
  authorHandle: string;
  avatar: string;
  createdAt: string;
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
}

interface SocialRowPayload {
  kind?: "yart_social_v1" | "yart_comment_v2" | "yart_friend_v1" | "yart_post_v1";
  comment?: SocialComment;
  comments?: SocialComment[];
  friend?: CloudFriendRecord;
  post?: CloudFeedPost;
}

const LOCAL_COMMENTS_KEY = "yartlab_social_comments_v1";
const LOCAL_LIKES_KEY = "yartlab_social_likes_v1";
const LOCAL_FRIENDS_KEY = "yartlab_social_friends_v1";
const LOCAL_POSTS_KEY = "yartlab_social_posts_v1";

// Persistent singleton Realtime channel so posting NEVER destroys active listeners
let sharedChannel: RealtimeChannel | null = null;
let sharedChannelReady = false;
const commentListeners = new Set<(comment: SocialComment) => void>();
const postListeners = new Set<(post: CloudFeedPost) => void>();

function ensureSharedChannel(): RealtimeChannel | null {
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  if (sharedChannel) return sharedChannel;

  sharedChannel = supabase
    .channel("yartlab-social-live", {
      config: { broadcast: { self: false } },
    })
    .on("broadcast", { event: "new_comment" }, ({ payload }) => {
      const c = payload as SocialComment | undefined;
      if (c?.id && c?.trackId && c?.text) {
        const merged = mergeCommentsMap(loadLocalComments(), [c]);
        saveLocalComments(merged);
        commentListeners.forEach((fn) => fn(c));
      }
    })
    .on("broadcast", { event: "new_post" }, ({ payload }) => {
      const p = payload as CloudFeedPost | undefined;
      if (p?.id && p?.songTitle) {
        const merged = mergePostsList(loadLocalPosts(), [p]);
        saveLocalPosts(merged);
        postListeners.forEach((fn) => fn(p));
      }
    })
    .subscribe((status) => {
      sharedChannelReady = status === "SUBSCRIBED";
    });

  return sharedChannel;
}

export function formatRelativeTime(isoOrLabel: string): string {
  const ts = Date.parse(isoOrLabel);
  if (Number.isNaN(ts)) return isoOrLabel;
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 45) return "Just now";
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

// ============================================================
// COMMENTS
// ============================================================

export function loadLocalComments(): Record<string, SocialComment[]> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_COMMENTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SocialComment[]>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLocalComments(map: Record<string, SocialComment[]>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_COMMENTS_KEY, JSON.stringify(map));
  } catch {
    // ignore quota error
  }
}

export function loadLocalLikes(): Record<string, boolean> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_LIKES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, boolean>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveLocalLikes(map: Record<string, boolean>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_LIKES_KEY, JSON.stringify(map));
  } catch {
    // ignore quota error
  }
}

function mergeCommentList(existing: SocialComment[], incoming: SocialComment[]): SocialComment[] {
  const byId = new Map<string, SocialComment>();
  for (const c of [...incoming, ...existing]) {
    if (!c?.id || !c?.trackId || !c?.text) continue;
    if (!byId.has(c.id)) byId.set(c.id, c);
  }
  return Array.from(byId.values()).sort((a, b) => {
    const ta = Date.parse(a.createdAt) || 0;
    const tb = Date.parse(b.createdAt) || 0;
    return tb - ta;
  });
}

export function mergeCommentsMap(
  base: Record<string, SocialComment[]>,
  incoming: SocialComment[],
): Record<string, SocialComment[]> {
  const next: Record<string, SocialComment[]> = { ...base };
  const grouped: Record<string, SocialComment[]> = {};
  for (const c of incoming) {
    if (!c?.trackId) continue;
    (grouped[c.trackId] ??= []).push(c);
  }
  for (const [trackId, list] of Object.entries(grouped)) {
    next[trackId] = mergeCommentList(next[trackId] ?? [], list);
  }
  return next;
}

export async function fetchAllCloudComments(): Promise<Record<string, SocialComment[]>> {
  const local = loadLocalComments();
  const supabase = getSupabaseClient();
  if (!supabase) return local;

  const collected: SocialComment[] = [];

  try {
    const { data: rows, error } = await supabase
      .from("track_comments")
      .select("id, track_id, author_handle, body, created_at")
      .order("created_at", { ascending: false })
      .limit(300);
    if (!error && Array.isArray(rows)) {
      for (const r of rows) {
        collected.push({
          id: String(r.id),
          trackId: String(r.track_id),
          author: String(r.author_handle).startsWith("@")
            ? String(r.author_handle)
            : `@${String(r.author_handle)}`,
          text: String(r.body),
          createdAt: String(r.created_at),
        });
      }
    }
  } catch {
    // table may not exist yet
  }

  try {
    const { data: projRows, error: projErr } = await supabase
      .from("projects")
      .select("data")
      .like("collab_code", "SOCIAL-%")
      .order("updated_at", { ascending: false })
      .limit(300);
    if (!projErr && Array.isArray(projRows)) {
      for (const row of projRows) {
        const payload = row.data as SocialRowPayload | null;
        if (!payload) continue;
        if (payload.comment?.id && payload.comment?.trackId && payload.comment?.text) {
          collected.push(payload.comment);
        }
        if (Array.isArray(payload.comments)) {
          for (const c of payload.comments) {
            if (c?.id && c?.trackId && c?.text) collected.push(c);
          }
        }
      }
    }
  } catch {
    // ignore if unauthenticated
  }

  const merged = mergeCommentsMap(local, collected);
  saveLocalComments(merged);
  return merged;
}

export async function postCloudComment(
  trackId: string,
  authorHandle: string,
  text: string,
): Promise<PostCommentResult> {
  const cleanAuthor = authorHandle.startsWith("@") ? authorHandle : `@${authorHandle}`;
  const comment: SocialComment = {
    id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    trackId,
    author: cleanAuthor,
    text: text.trim(),
    createdAt: new Date().toISOString(),
  };

  const nextLocal = mergeCommentsMap(loadLocalComments(), [comment]);
  saveLocalComments(nextLocal);

  const supabase = getSupabaseClient();
  if (!supabase) {
    return { comment, syncedOnline: false, error: "Supabase not configured." };
  }

  try {
    const ch = ensureSharedChannel();
    if (ch) {
      if (!sharedChannelReady) await new Promise((r) => setTimeout(r, 250));
      await ch.send({ type: "broadcast", event: "new_comment", payload: comment });
    }
  } catch {
    // non-fatal
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { comment, syncedOnline: false, error: "Sign in to save comments online." };
  }

  const { error: tcErr } = await supabase.from("track_comments").insert({
    track_id: trackId,
    user_id: user.id,
    author_handle: cleanAuthor,
    body: comment.text,
  });
  if (!tcErr) {
    return { comment, syncedOnline: true };
  }

  const rowPayload: SocialRowPayload = {
    kind: "yart_comment_v2",
    comment,
  };
  const { error: projErr } = await supabase.from("projects").insert({
    owner_id: user.id,
    name: `__yart_comment__:${trackId}`,
    collab_code: `SOCIAL-${comment.id}`,
    bpm: 120,
    musical_key: "C min",
    data: rowPayload,
    updated_at: comment.createdAt,
  });

  if (!projErr) {
    return { comment, syncedOnline: true };
  }

  return {
    comment,
    syncedOnline: false,
    error: projErr.message || tcErr.message || "Could not sync comment to cloud.",
  };
}

export function subscribeToSocialComments(
  onComment: (comment: SocialComment) => void,
): () => void {
  commentListeners.add(onComment);
  ensureSharedChannel();

  const cleanups: Array<() => void> = [
    () => {
      commentListeners.delete(onComment);
    },
  ];

  if (typeof window !== "undefined") {
    const onStorage = (e: StorageEvent) => {
      if (e.key === LOCAL_COMMENTS_KEY && e.newValue) {
        try {
          const map = JSON.parse(e.newValue) as Record<string, SocialComment[]>;
          for (const list of Object.values(map)) {
            for (const c of list) onComment(c);
          }
        } catch {
          // ignore
        }
      }
    };
    window.addEventListener("storage", onStorage);
    cleanups.push(() => window.removeEventListener("storage", onStorage));
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}

// ============================================================
// REAL USER SEARCH & FRIENDS (ONLINE IN SUPABASE)
// ============================================================

export async function searchCloudProfiles(query: string): Promise<PublicProfile[]> {
  const q = query.trim().replace(/^@/, "").replace(/[%,()]/g, "").trim();
  if (!q) return [];
  const supabase = getSupabaseClient();
  if (!supabase) return [];

  const { data, error } = await supabase
    .from("profiles")
    .select("id, handle, display_name, avatar_url")
    .or(`handle.ilike.%${q}%,display_name.ilike.%${q}%`)
    .limit(10);

  if (error || !Array.isArray(data)) return [];
  return data as PublicProfile[];
}

export function loadLocalFriends(): Record<string, CloudFriendRecord> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LOCAL_FRIENDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, CloudFriendRecord>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveLocalFriends(map: Record<string, CloudFriendRecord>): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_FRIENDS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export async function fetchCloudFriends(): Promise<Record<string, CloudFriendRecord>> {
  const local = loadLocalFriends();
  const supabase = getSupabaseClient();
  if (!supabase) return local;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return local;

  const { data: rows, error } = await supabase
    .from("projects")
    .select("data")
    .eq("owner_id", user.id)
    .like("collab_code", `FRIEND-${user.id}-%`)
    .limit(200);

  if (error || !Array.isArray(rows)) return local;

  const merged: Record<string, CloudFriendRecord> = { ...local };
  for (const r of rows) {
    const payload = r.data as SocialRowPayload | null;
    if (payload?.friend?.toUserId) {
      merged[payload.friend.toUserId] = payload.friend;
    }
  }
  saveLocalFriends(merged);
  return merged;
}

export async function addCloudFriend(
  target: PublicProfile,
): Promise<{ ok: boolean; error?: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { ok: false, error: "Supabase not configured." };
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Log in first to add friends." };
  if (target.id === user.id) return { ok: false, error: "You can't add yourself." };

  const friendRec: CloudFriendRecord = {
    toUserId: target.id,
    toHandle: target.handle,
    toDisplayName: target.display_name,
    createdAt: new Date().toISOString(),
  };

  const nextLocal = { ...loadLocalFriends(), [target.id]: friendRec };
  saveLocalFriends(nextLocal);

  const code = `FRIEND-${user.id}-${target.id}`;
  const { error: insErr } = await supabase.from("projects").insert({
    owner_id: user.id,
    name: `__yart_friend__:${target.handle}`,
    collab_code: code,
    bpm: 120,
    musical_key: "C min",
    data: { kind: "yart_friend_v1", friend: friendRec } satisfies SocialRowPayload,
    updated_at: friendRec.createdAt,
  });

  // Ignore duplicate key (already friends)
  if (insErr && insErr.code !== "23505") {
    return { ok: false, error: insErr.message };
  }

  // Notify the friend in their Notifications bell!
  const { data: myProfile } = await supabase
    .from("profiles")
    .select("handle")
    .eq("id", user.id)
    .maybeSingle();

  const fromHandle =
    (myProfile as { handle?: string } | null)?.handle ??
    user.email?.split("@")[0] ??
    "creator";

  await supabase.from("notifications").insert({
    user_id: target.id,
    type: "friend_added",
    payload: {
      from_user: user.id,
      from_handle: fromHandle,
      project_name: "added you as a friend",
    },
  });

  return { ok: true };
}

export async function removeCloudFriend(targetUserId: string): Promise<void> {
  const local = loadLocalFriends();
  delete local[targetUserId];
  saveLocalFriends(local);

  const supabase = getSupabaseClient();
  if (!supabase) return;
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;

  await supabase
    .from("projects")
    .delete()
    .eq("owner_id", user.id)
    .eq("collab_code", `FRIEND-${user.id}-${targetUserId}`);
}

// ============================================================
// CLOUD FEED POSTS (SAVED ONLINE TO SUPABASE + REALTIME)
// ============================================================

export function loadLocalPosts(): CloudFeedPost[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_POSTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CloudFeedPost[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalPosts(list: CloudFeedPost[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_POSTS_KEY, JSON.stringify(list.slice(0, 60)));
  } catch {
    // ignore
  }
}

export function mergePostsList(existing: CloudFeedPost[], incoming: CloudFeedPost[]): CloudFeedPost[] {
  const byId = new Map<string, CloudFeedPost>();
  for (const p of [...incoming, ...existing]) {
    if (!p?.id || !p?.songTitle) continue;
    if (!byId.has(p.id)) byId.set(p.id, p);
  }
  return Array.from(byId.values()).sort((a, b) => {
    const ta = Date.parse(a.createdAt) || 0;
    const tb = Date.parse(b.createdAt) || 0;
    return tb - ta;
  });
}

export async function fetchCloudPosts(): Promise<CloudFeedPost[]> {
  const local = loadLocalPosts();
  const supabase = getSupabaseClient();
  if (!supabase) return local;

  const { data: rows, error } = await supabase
    .from("projects")
    .select("data")
    .like("collab_code", "POST-%")
    .order("updated_at", { ascending: false })
    .limit(60);

  if (error || !Array.isArray(rows)) return local;

  const cloud: CloudFeedPost[] = [];
  for (const r of rows) {
    const payload = r.data as SocialRowPayload | null;
    if (payload?.post?.id && payload?.post?.songTitle) {
      cloud.push(payload.post);
    }
  }
  const merged = mergePostsList(local, cloud);
  saveLocalPosts(merged);
  return merged;
}

export async function publishCloudPost(
  post: CloudFeedPost,
): Promise<{ ok: boolean; syncedOnline: boolean; error?: string }> {
  // Never persist ephemeral blob: URLs to other users' browsers — strip blob: for cloud payload
  const cloudSafePost: CloudFeedPost = {
    ...post,
    videoUrl: post.videoUrl?.startsWith("blob:") ? undefined : post.videoUrl,
    audioUrl: post.audioUrl?.startsWith("blob:") ? undefined : post.audioUrl,
  };

  saveLocalPosts(mergePostsList(loadLocalPosts(), [post]));

  const supabase = getSupabaseClient();
  if (!supabase) return { ok: true, syncedOnline: false, error: "Supabase not configured." };

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, syncedOnline: false, error: "Sign in to publish posts online." };

  const { error } = await supabase.from("projects").insert({
    owner_id: user.id,
    name: `__yart_post__:${post.songTitle}`,
    collab_code: `POST-${post.id}`,
    bpm: post.songBpm || 120,
    musical_key: "C min",
    data: { kind: "yart_post_v1", post: cloudSafePost } satisfies SocialRowPayload,
    updated_at: post.createdAt,
  });

  if (error) {
    return { ok: false, syncedOnline: false, error: error.message };
  }

  try {
    const ch = ensureSharedChannel();
    if (ch) {
      if (!sharedChannelReady) await new Promise((r) => setTimeout(r, 250));
      await ch.send({ type: "broadcast", event: "new_post", payload: cloudSafePost });
    }
  } catch {
    // non-fatal
  }

  return { ok: true, syncedOnline: true };
}

export function subscribeToSocialPosts(onPost: (post: CloudFeedPost) => void): () => void {
  postListeners.add(onPost);
  ensureSharedChannel();
  return () => {
    postListeners.delete(onPost);
  };
}

// ============================================================
// ADMIN MODERATION & ANNOUNCEMENTS
// ============================================================

export async function deleteCloudComment(commentId: string, trackId?: string): Promise<void> {
  // Remove locally immediately
  const local = loadLocalComments();
  let changed = false;
  for (const key of Object.keys(local)) {
    if (trackId && key !== trackId) continue;
    const filtered = local[key].filter((c) => c.id !== commentId);
    if (filtered.length !== local[key].length) {
      local[key] = filtered;
      changed = true;
    }
  }
  if (changed) saveLocalComments(local);

  const supabase = getSupabaseClient();
  if (!supabase) return;

  // Delete from dedicated track_comments table if present
  try {
    await supabase.from("track_comments").delete().eq("id", commentId);
  } catch {
    // ignore
  }
  // Delete from projects SOCIAL- fallback row
  try {
    await supabase.from("projects").delete().eq("collab_code", `SOCIAL-${commentId}`);
  } catch {
    // ignore
  }
}

export async function deleteCloudPost(postId: string): Promise<void> {
  const local = loadLocalPosts().filter((p) => p.id !== postId);
  saveLocalPosts(local);

  const supabase = getSupabaseClient();
  if (!supabase) return;
  try {
    await supabase.from("projects").delete().eq("collab_code", `POST-${postId}`);
  } catch {
    // ignore
  }
}

export async function sendAdminAnnouncement(
  message: string,
  targetUserIds: string[],
  fromHandle: string,
): Promise<{ sent: number; error?: string }> {
  const supabase = getSupabaseClient();
  if (!supabase) return { sent: 0, error: "Supabase not configured." };
  const cleanMsg = message.trim();
  if (!cleanMsg || targetUserIds.length === 0) return { sent: 0 };

  const rows = targetUserIds.map((uid) => ({
    user_id: uid,
    type: "system_announcement",
    payload: {
      from_handle: fromHandle.replace(/^@/, ""),
      message: cleanMsg,
    },
  }));

  const { error } = await supabase.from("notifications").insert(rows);
  if (error) return { sent: 0, error: error.message };
  return { sent: rows.length };
}


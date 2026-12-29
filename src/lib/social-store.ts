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

interface SocialRowPayload {
  kind?: "yart_social_v1" | "yart_comment_v2";
  comment?: SocialComment;
  comments?: SocialComment[];
}

const LOCAL_COMMENTS_KEY = "yartlab_social_comments_v1";
const LOCAL_LIKES_KEY = "yartlab_social_likes_v1";

// Persistent singleton Realtime channel so posting NEVER destroys active listeners
let sharedChannel: RealtimeChannel | null = null;
let sharedChannelReady = false;
const listeners = new Set<(comment: SocialComment) => void>();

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
        listeners.forEach((fn) => fn(c));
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

/**
 * Fetch all online comments across all users from Supabase.
 * Reads from `public.track_comments` (if present) AND `public.projects` rows
 * with `collab_code LIKE 'SOCIAL-%'` (INSERT-only fallback that works immediately
 * on the existing schema without hitting any UPDATE RLS recursion).
 */
export async function fetchAllCloudComments(): Promise<Record<string, SocialComment[]>> {
  const local = loadLocalComments();
  const supabase = getSupabaseClient();
  if (!supabase) return local;

  const collected: SocialComment[] = [];

  // 1) Read from dedicated public.track_comments table (if created)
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

  // 2) Read all SOCIAL-% rows from public.projects (works immediately for all authenticated users)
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

/**
 * Post a comment so it persists locally (shared between Home & Feed),
 * saves online to Supabase (using INSERT-only to avoid any UPDATE RLS issues),
 * and broadcasts live via the persistent Realtime channel.
 */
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

  // Update localStorage immediately so Home <-> Feed stay 100% in sync
  const nextLocal = mergeCommentsMap(loadLocalComments(), [comment]);
  saveLocalComments(nextLocal);

  const supabase = getSupabaseClient();
  if (!supabase) {
    return { comment, syncedOnline: false, error: "Supabase not configured." };
  }

  // Broadcast live on the persistent shared channel (never removeChannel!)
  try {
    const ch = ensureSharedChannel();
    if (ch) {
      if (!sharedChannelReady) {
        await new Promise((r) => setTimeout(r, 250));
      }
      await ch.send({
        type: "broadcast",
        event: "new_comment",
        payload: comment,
      });
    }
  } catch {
    // non-fatal
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return {
      comment,
      syncedOnline: false,
      error: "Sign in to save comments online for everyone.",
    };
  }

  // 1) Try inserting into dedicated public.track_comments table
  const { error: tcErr } = await supabase.from("track_comments").insert({
    track_id: trackId,
    user_id: user.id,
    author_handle: cleanAuthor,
    body: comment.text,
  });
  if (!tcErr) {
    return { comment, syncedOnline: true };
  }

  // 2) INSERT-only fallback into public.projects (unique collab_code per comment — NEVER triggers UPDATE RLS!)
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

/**
 * Subscribe to live comments from other users via persistent Supabase Realtime
 * broadcast + cross-tab localStorage sync + periodic cloud refresh.
 */
export function subscribeToSocialComments(
  onComment: (comment: SocialComment) => void,
): () => void {
  listeners.add(onComment);
  ensureSharedChannel();

  const cleanups: Array<() => void> = [
    () => {
      listeners.delete(onComment);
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

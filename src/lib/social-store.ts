import { getSupabaseClient } from "@/lib/supabase";

export interface SocialComment {
  id: string;
  trackId: string;
  author: string;
  text: string;
  createdAt: string;
}

interface SocialPayload {
  kind: "yart_social_v1";
  comments: SocialComment[];
  likes: string[];
}

const LOCAL_COMMENTS_KEY = "yartlab_social_comments_v1";
const LOCAL_LIKES_KEY = "yartlab_social_likes_v1";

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
 * Uses `public.track_comments` if present, and automatically falls back to
 * `public.projects` rows with `collab_code LIKE 'SOCIAL-%'` (which work
 * immediately on the existing schema with zero extra SQL).
 */
export async function fetchAllCloudComments(): Promise<Record<string, SocialComment[]>> {
  const local = loadLocalComments();
  const supabase = getSupabaseClient();
  if (!supabase) return local;

  const collected: SocialComment[] = [];

  // 1) Try dedicated public.track_comments table first
  try {
    const { data: rows, error } = await supabase
      .from("track_comments")
      .select("id, track_id, author_handle, body, created_at")
      .order("created_at", { ascending: false })
      .limit(200);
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
    // table may not exist yet — fall through to SOCIAL-% projects rows
  }

  // 2) Also read SOCIAL-% sync rows from public.projects (works immediately on existing DB!)
  try {
    const { data: projRows, error: projErr } = await supabase
      .from("projects")
      .select("data")
      .like("collab_code", "SOCIAL-%")
      .limit(200);
    if (!projErr && Array.isArray(projRows)) {
      for (const row of projRows) {
        const payload = row.data as Partial<SocialPayload> | null;
        if (payload && Array.isArray(payload.comments)) {
          for (const c of payload.comments) {
            if (c?.id && c?.trackId && c?.text) {
              collected.push(c);
            }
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
 * Post a comment to a track so it persists locally (shared between Home and Feed)
 * AND syncs online to Supabase + broadcasts live via Supabase Realtime to all online users.
 */
export async function postCloudComment(
  trackId: string,
  authorHandle: string,
  text: string,
): Promise<SocialComment> {
  const cleanAuthor = authorHandle.startsWith("@") ? authorHandle : `@${authorHandle}`;
  const comment: SocialComment = {
    id: `cm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    trackId,
    author: cleanAuthor,
    text: text.trim(),
    createdAt: new Date().toISOString(),
  };

  // Update localStorage immediately so Home <-> Feed stay 100% in sync
  const local = loadLocalComments();
  const nextLocal = mergeCommentsMap(local, [comment]);
  saveLocalComments(nextLocal);

  const supabase = getSupabaseClient();
  if (!supabase) return comment;

  // Broadcast live to any other open browsers/tabs immediately
  try {
    const channel = supabase.channel("yartlab-social-live");
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 400);
      channel.subscribe((status) => {
        if (status === "SUBSCRIBED") {
          clearTimeout(timer);
          resolve();
        }
      });
    });
    await channel.send({
      type: "broadcast",
      event: "new_comment",
      payload: comment,
    });
    void supabase.removeChannel(channel);
  } catch {
    // non-fatal
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return comment;

  // 1) Try inserting into dedicated public.track_comments table
  let savedToDedicated = false;
  try {
    const { error } = await supabase.from("track_comments").insert({
      track_id: trackId,
      user_id: user.id,
      author_handle: cleanAuthor,
      body: comment.text,
    });
    if (!error) savedToDedicated = true;
  } catch {
    // fall back below
  }

  // 2) Always mirror to user's own SOCIAL-<uid> row in public.projects if dedicated table isn't created yet
  if (!savedToDedicated) {
    try {
      const socialCode = `SOCIAL-${user.id}`;
      const { data: existing } = await supabase
        .from("projects")
        .select("id, data")
        .eq("collab_code", socialCode)
        .eq("owner_id", user.id)
        .maybeSingle();

      const prevPayload = (existing?.data ?? {}) as Partial<SocialPayload>;
      const prevComments = Array.isArray(prevPayload.comments) ? prevPayload.comments : [];
      const nextPayload: SocialPayload = {
        kind: "yart_social_v1",
        comments: [comment, ...prevComments].slice(0, 100),
        likes: Array.isArray(prevPayload.likes) ? prevPayload.likes : [],
      };

      if (existing?.id) {
        await supabase
          .from("projects")
          .update({ data: nextPayload, updated_at: new Date().toISOString() })
          .eq("id", existing.id);
      } else {
        await supabase.from("projects").insert({
          owner_id: user.id,
          name: "__yart_social__",
          collab_code: socialCode,
          bpm: 120,
          musical_key: "C min",
          data: nextPayload,
          updated_at: new Date().toISOString(),
        });
      }
    } catch {
      // non-fatal
    }
  }

  return comment;
}

/**
 * Subscribe to live comments from other users via Supabase Realtime broadcast
 * (works immediately on all accounts) + localStorage cross-tab sync.
 */
export function subscribeToSocialComments(
  onComment: (comment: SocialComment) => void,
): () => void {
  const cleanups: Array<() => void> = [];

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

  const supabase = getSupabaseClient();
  if (supabase) {
    const channel = supabase
      .channel("yartlab-social-live")
      .on("broadcast", { event: "new_comment" }, ({ payload }) => {
        const c = payload as SocialComment | undefined;
        if (c?.id && c?.trackId && c?.text) {
          const merged = mergeCommentsMap(loadLocalComments(), [c]);
          saveLocalComments(merged);
          onComment(c);
        }
      })
      .subscribe();
    cleanups.push(() => {
      void supabase.removeChannel(channel);
    });
  }

  return () => {
    for (const fn of cleanups) fn();
  };
}

"use client";

import React, { useEffect, useState } from "react";
import { X, Search, UserPlus, Check, Loader2 } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";
import type { DawTrack } from "@/lib/projects-store";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function randomCollabCode(): string {
  return `YART-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
}

function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (err && typeof err === "object") {
    const rec = err as { message?: string; details?: string; hint?: string };
    if (rec.message) return rec.details ? `${rec.message} (${rec.details})` : rec.message;
  }
  return fallback;
}

interface ProfileResult {
  id: string;
  handle: string;
  display_name: string;
  avatar_url: string | null;
}

interface InviteCollaboratorsModalProps {
  projectId: string;
  projectName: string;
  collabCode?: string;
  bpm?: number;
  musicalKey?: string;
  tracks?: DawTrack[];
  open: boolean;
  onClose: () => void;
  onCloudProjectLinked?: (cloudProjectId: string, cloudCollabCode: string) => void;
}

export function InviteCollaboratorsModal({
  projectId,
  projectName,
  collabCode,
  bpm = 120,
  musicalKey = "C min",
  tracks,
  open,
  onClose,
  onCloudProjectLinked,
}: InviteCollaboratorsModalProps) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<"editor" | "viewer">("editor");
  const [results, setResults] = useState<ProfileResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [invitingId, setInvitingId] = useState<string | null>(null);
  const [sentIds, setSentIds] = useState<Set<string>>(new Set());
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const supabase = getSupabaseClient();
    if (!supabase) return;
    supabase.auth.getUser().then(({ data }) => {
      setCurrentUserId(data.user?.id ?? null);
    });
  }, [open]);

  if (!open) return null;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = query.trim().replace(/^@/, "");
    const q = raw.replace(/[%,()]/g, "").trim();
    if (!q) return;
    setError(null);
    setStatusMessage(null);
    setSearching(true);
    try {
      const supabase = getSupabaseClient();
      if (!supabase) {
        setResults([]);
        setError("Supabase is not configured yet — connect your project to search live usernames.");
        return;
      }
      const { data, error: dbErr } = await supabase
        .from("profiles")
        .select("id, handle, display_name, avatar_url")
        .or(`handle.ilike.%${q}%,display_name.ilike.%${q}%`)
        .limit(12);
      if (dbErr) throw dbErr;
      const rows = (data as ProfileResult[]) ?? [];
      setResults(rows);
      if (rows.length === 0) {
        setError(`No creator found matching "${raw}". Make sure they signed up and confirmed their email.`);
      }
    } catch (err) {
      setError(extractErrorMessage(err, "Search failed."));
    } finally {
      setSearching(false);
    }
  };

  const ensureCloudProjectId = async (
    supabase: NonNullable<ReturnType<typeof getSupabaseClient>>,
    userId: string,
  ): Promise<{ id: string; code: string }> => {
    // 1) If projectId is already a UUID owned by this user, use it
    if (UUID_RE.test(projectId)) {
      const { data: existingById } = await supabase
        .from("projects")
        .select("id, collab_code, owner_id")
        .eq("id", projectId)
        .maybeSingle();
      if (existingById?.id) {
        if (existingById.owner_id !== userId) {
          throw new Error("Only the project owner can send collaborator invites.");
        }
        return { id: existingById.id as string, code: (existingById.collab_code as string) || collabCode || "YART-0000" };
      }
    }

    // 2) If this user already has a project row with this collabCode, reuse it
    if (collabCode) {
      const { data: existingByCode } = await supabase
        .from("projects")
        .select("id, collab_code")
        .eq("collab_code", collabCode)
        .eq("owner_id", userId)
        .maybeSingle();
      if (existingByCode?.id) {
        onCloudProjectLinked?.(existingByCode.id as string, existingByCode.collab_code as string);
        return { id: existingByCode.id as string, code: existingByCode.collab_code as string };
      }
    }

    // 3) Create the project row in Supabase so invites.project_id has a valid UUID + owner_id passes RLS
    const payloadData = tracks ? { tracks } : {};
    const tryInsert = async (code: string) =>
      supabase
        .from("projects")
        .insert({
          owner_id: userId,
          name: projectName || "Untitled Project",
          collab_code: code,
          bpm: bpm || 120,
          musical_key: musicalKey || "C min",
          data: payloadData,
          updated_at: new Date().toISOString(),
        })
        .select("id, collab_code")
        .single();

    const initialCode = collabCode || randomCollabCode();
    let { data: created, error: createErr } = await tryInsert(initialCode);
    if (createErr && (createErr.code === "23505" || /duplicate key/i.test(createErr.message))) {
      const freshCode = randomCollabCode();
      ({ data: created, error: createErr } = await tryInsert(freshCode));
    }
    if (createErr || !created?.id) {
      throw createErr ?? new Error("Could not sync project to cloud before inviting.");
    }
    onCloudProjectLinked?.(created.id as string, created.collab_code as string);
    return { id: created.id as string, code: created.collab_code as string };
  };

  const handleInvite = async (target: ProfileResult) => {
    setError(null);
    setStatusMessage(null);
    setInvitingId(target.id);
    try {
      const supabase = getSupabaseClient();
      if (!supabase) {
        setError("Supabase is not configured yet.");
        return;
      }
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        setError("Sign in first to send invites.");
        return;
      }
      if (target.id === user.id) {
        setError("You can't invite yourself to your own project.");
        return;
      }

      const { id: cloudProjectId } = await ensureCloudProjectId(supabase, user.id);

      const { data: profileRow } = await supabase
        .from("profiles")
        .select("handle")
        .eq("id", user.id)
        .maybeSingle();

      // Check if an invite already exists for (project_id, to_user) to avoid upsert UPDATE RLS error
      const { data: existingInv } = await supabase
        .from("invites")
        .select("id, status")
        .eq("project_id", cloudProjectId)
        .eq("to_user", target.id)
        .maybeSingle();

      let inviteId: string | undefined;
      if (existingInv?.id) {
        if (existingInv.status === "accepted") {
          setSentIds((prev) => new Set(prev).add(target.id));
          setStatusMessage(`@${target.handle} is already a collaborator on "${projectName}".`);
          return;
        }
        inviteId = existingInv.id as string;
      } else {
        const { data: invRow, error: invErr } = await supabase
          .from("invites")
          .insert({
            project_id: cloudProjectId,
            from_user: user.id,
            to_user: target.id,
            role,
            status: "pending",
          })
          .select("id")
          .single();
        if (invErr) throw invErr;
        inviteId = invRow?.id as string | undefined;
      }

      const fromHandle =
        (profileRow as { handle?: string } | null)?.handle ??
        user.email?.split("@")[0] ??
        "creator";

      const { error: notifErr } = await supabase.from("notifications").insert({
        user_id: target.id,
        type: "project_invite",
        payload: {
          invite_id: inviteId,
          project_id: cloudProjectId,
          project_name: projectName,
          from_user: user.id,
          from_handle: fromHandle,
          role,
        },
      });
      if (notifErr) throw notifErr;

      setSentIds((prev) => new Set(prev).add(target.id));
      setStatusMessage(`Invite sent to @${target.handle}! They'll see it in their Notifications bell.`);
    } catch (err) {
      setError(extractErrorMessage(err, "Could not send invite."));
    } finally {
      setInvitingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-[#322059] bg-gradient-to-b from-[#1a0d36] to-[#0b0616] p-5 text-white shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Invite Collaborators</h2>
            <p className="mt-0.5 text-xs text-[#b6a6d9]">
              Search by @handle or display name to invite someone to <span className="font-semibold text-white">{projectName}</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close invite dialog"
            className="rounded-lg p-1 text-[#9b89c4] hover:bg-[#241645] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSearch} className="mt-4 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#9b89c4]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="@handle or name"
              className="h-9 w-full rounded-lg border border-[#322059] bg-[#0e081c] pl-8 pr-3 text-xs text-white placeholder:text-[#7c6ba3] focus:border-[#a855f7] focus:outline-none"
            />
          </div>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as "editor" | "viewer")}
            aria-label="Collaborator role"
            className="h-9 rounded-lg border border-[#322059] bg-[#0e081c] px-2.5 text-xs font-medium text-white"
          >
            <option value="editor">Editor</option>
            <option value="viewer">Viewer</option>
          </select>
          <button
            type="submit"
            disabled={searching}
            className="inline-flex h-9 items-center gap-1 rounded-lg bg-gradient-to-r from-[#7c3aed] to-[#a855f7] px-3 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60 cursor-pointer"
          >
            {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Search"}
          </button>
        </form>

        {error && (
          <div className="mt-3 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
            {error}
          </div>
        )}

        {statusMessage && (
          <div className="mt-3 rounded-lg border border-emerald-500/40 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-200">
            {statusMessage}
          </div>
        )}

        <div className="mt-4 max-h-56 space-y-2 overflow-y-auto">
          {results.map((profile) => {
            const sent = sentIds.has(profile.id);
            const isSelf = currentUserId === profile.id;
            const busy = invitingId === profile.id;
            return (
              <div
                key={profile.id}
                className="flex items-center justify-between rounded-xl border border-[#2a1c47] bg-[#140b28] px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-white">{profile.display_name}</div>
                  <div className="truncate text-[11px] text-[#9b89c4]">@{profile.handle}</div>
                </div>
                {isSelf ? (
                  <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-white/60">
                    You
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={sent || busy}
                    onClick={() => handleInvite(profile)}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer disabled:opacity-70 ${
                      sent
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-gradient-to-r from-[#7c3aed] to-[#a855f7] text-white hover:opacity-90"
                    }`}
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-3 w-3 animate-spin" /> Sending
                      </>
                    ) : sent ? (
                      <>
                        <Check className="h-3 w-3" /> Invited
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-3 w-3" /> Invite
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

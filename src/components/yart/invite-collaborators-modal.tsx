"use client";

import React, { useState } from "react";
import { X, Search, UserPlus, Check, Loader2 } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";

interface ProfileResult {
  id: string;
  handle: string;
  display_name: string;
  avatar_url: string | null;
}

interface InviteCollaboratorsModalProps {
  projectId: string;
  projectName: string;
  open: boolean;
  onClose: () => void;
}

export function InviteCollaboratorsModal({
  projectId,
  projectName,
  open,
  onClose,
}: InviteCollaboratorsModalProps) {
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<"editor" | "viewer">("editor");
  const [results, setResults] = useState<ProfileResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [sentIds, setSentIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim().replace(/^@/, "");
    if (!q) return;
    setError(null);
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
        .ilike("handle", `%${q}%`)
        .limit(8);
      if (dbErr) throw dbErr;
      setResults((data as ProfileResult[]) ?? []);
      if (!data || data.length === 0) {
        setError(`No creator found matching "@${q}".`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Search failed.");
    } finally {
      setSearching(false);
    }
  };

  const handleInvite = async (target: ProfileResult) => {
    setError(null);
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
      const { data: profileRow } = await supabase
        .from("profiles")
        .select("handle")
        .eq("id", user.id)
        .maybeSingle();

      const { data: invRow, error: invErr } = await supabase
        .from("invites")
        .upsert(
          {
            project_id: projectId,
            from_user: user.id,
            to_user: target.id,
            role,
            status: "pending",
          },
          { onConflict: "project_id,to_user" },
        )
        .select("id")
        .maybeSingle();
      if (invErr) throw invErr;

      await supabase.from("notifications").insert({
        user_id: target.id,
        type: "project_invite",
        payload: {
          invite_id: invRow?.id,
          project_id: projectId,
          project_name: projectName,
          from_user: user.id,
          from_handle: (profileRow as { handle?: string } | null)?.handle ?? user.email?.split("@")[0] ?? "creator",
          role,
        },
      });

      setSentIds((prev) => new Set(prev).add(target.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send invite.");
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-[#322059] bg-gradient-to-b from-[#1a0d36] to-[#0b0616] p-5 text-white shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Invite Collaborators</h2>
            <p className="mt-0.5 text-xs text-[#b6a6d9]">
              Search by username to invite someone to <span className="font-semibold text-white">{projectName}</span>.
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
              placeholder="@username"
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
          <div className="mt-3 rounded-lg border border-purple-500/30 bg-purple-950/40 px-3 py-2 text-xs text-[#e9d5ff]">
            {error}
          </div>
        )}

        <div className="mt-4 max-h-56 space-y-2 overflow-y-auto">
          {results.map((profile) => {
            const sent = sentIds.has(profile.id);
            return (
              <div
                key={profile.id}
                className="flex items-center justify-between rounded-xl border border-[#2a1c47] bg-[#140b28] px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-white">{profile.display_name}</div>
                  <div className="truncate text-[11px] text-[#9b89c4]">@{profile.handle}</div>
                </div>
                <button
                  type="button"
                  disabled={sent}
                  onClick={() => handleInvite(profile)}
                  className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    sent
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-gradient-to-r from-[#7c3aed] to-[#a855f7] text-white hover:opacity-90"
                  }`}
                >
                  {sent ? (
                    <>
                      <Check className="h-3 w-3" /> Invited
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-3 w-3" /> Invite
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

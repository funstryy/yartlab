"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CheckCircle2, AlertCircle, LogOut, Sliders, FolderOpen, Users } from "lucide-react";
import { useAuth } from "@/components/yart/auth-provider";

export default function ProfilePage() {
  const router = useRouter();
  const { user, loading, authMode, updateProfile, signOut } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [handle, setHandle] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) {
      router.replace("/login");
    }
    if (user) {
      const raf = window.requestAnimationFrame(() => {
        setDisplayName(user.displayName);
        setHandle(user.handle);
      });
      return () => window.cancelAnimationFrame(raf);
    }
  }, [user, loading, router]);

  if (loading || !user) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center bg-white text-sm text-[#5d646e]">
        Loading profile…
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    setSaving(true);
    const res = await updateProfile({ displayName, handle });
    setSaving(false);
    if (!res.ok) {
      setError(res.error ?? "Failed to update profile.");
    } else {
      setSavedMsg(res.message ?? "Profile updated.");
    }
  };

  return (
    <div className="bg-[#f4f6f8] min-h-[calc(100vh-80px)] py-12 px-5 text-[#222529]">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-2xl border border-[#e2e7ec] bg-white p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {user.avatarUrl ? (
              <img src={user.avatarUrl} alt={user.displayName} className="h-14 w-14 rounded-full object-cover" />
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#3b5bff] text-xl font-semibold text-white uppercase">
                {user.displayName.slice(0, 1)}
              </div>
            )}
            <div>
              <h1 className="text-xl font-semibold text-[#222529]">{user.displayName}</h1>
              <div className="text-sm text-[#5d646e]">
                @{user.handle} · {user.email}
              </div>
              <div className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-[#f0f3f5] px-2.5 py-0.5 text-[11px] font-medium text-[#5d646e]">
                Signed in via {user.provider === "google" ? "Google" : authMode === "supabase" ? "Email" : "Local Preview"}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={async () => {
              await signOut();
              router.push("/");
            }}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-[#d5dce3] px-4 text-xs font-semibold text-[#222529] hover:bg-[#f0f3f5] cursor-pointer"
          >
            <LogOut className="h-3.5 w-3.5" /> Log out
          </button>
        </div>

        <form onSubmit={handleSave} className="rounded-2xl border border-[#e2e7ec] bg-white p-6 sm:p-8 space-y-5">
          <h2 className="text-base font-semibold">Creator Profile Settings</h2>

          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {savedMsg && (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{savedMsg}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-name" className="block text-xs font-semibold text-[#5d646e] mb-1.5">
                Artist / Display Name
              </label>
              <input
                id="prof-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border border-[#d5dce3] px-3.5 py-2.5 text-sm focus:border-[#3b5bff] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="prof-handle" className="block text-xs font-semibold text-[#5d646e] mb-1.5">
                Username
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-[#8d96a5]">
                  @
                </span>
                <input
                  id="prof-handle"
                  type="text"
                  value={handle}
                  onChange={(e) => setHandle(e.target.value.replace(/^@+/, ""))}
                  className="w-full rounded-xl border border-[#d5dce3] pl-7 pr-3 py-2.5 text-sm focus:border-[#3b5bff] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 items-center rounded-full bg-[#222529] px-6 text-sm font-medium text-white hover:bg-[#3a3f46] disabled:opacity-50 cursor-pointer"
          >
            {saving ? "Saving..." : "Save Profile"}
          </button>
        </form>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Link
            href="/studio"
            className="flex items-center justify-center gap-2 rounded-2xl border border-[#e2e7ec] bg-white p-4 text-sm font-semibold hover:border-[#3b5bff]"
          >
            <Sliders className="h-4 w-4 text-[#3b5bff]" /> Open Studio
          </Link>
          <Link
            href="/library"
            className="flex items-center justify-center gap-2 rounded-2xl border border-[#e2e7ec] bg-white p-4 text-sm font-semibold hover:border-[#3b5bff]"
          >
            <FolderOpen className="h-4 w-4 text-[#3b5bff]" /> My Library
          </Link>
          <Link
            href="/collab"
            className="flex items-center justify-center gap-2 rounded-2xl border border-[#e2e7ec] bg-white p-4 text-sm font-semibold hover:border-[#3b5bff]"
          >
            <Users className="h-4 w-4 text-[#3b5bff]" /> Collab Rooms
          </Link>
        </div>
      </div>
    </div>
  );
}

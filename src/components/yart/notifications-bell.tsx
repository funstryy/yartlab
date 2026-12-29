"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, Check, X, Users, UserPlus } from "lucide-react";
import { getSupabaseClient } from "@/lib/supabase";
import { nowMs } from "@/lib/collab-sync";
import { useAuth } from "@/components/yart/auth-provider";

export interface NotificationItem {
  id: string;
  type: string;
  payload: {
    invite_id?: string;
    project_id?: string;
    project_name?: string;
    from_user?: string;
    from_handle?: string;
    role?: string;
    message?: string;
  };
  read_at: string | null;
  created_at: string;
}

const LOCAL_NOTIFS_KEY = "yartlab_notifications_v1";

function loadLocalNotifications(): NotificationItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_NOTIFS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as NotificationItem[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function pushLocalNotification(item: NotificationItem): void {
  if (typeof window === "undefined") return;
  try {
    const current = loadLocalNotifications();
    window.localStorage.setItem(LOCAL_NOTIFS_KEY, JSON.stringify([item, ...current].slice(0, 30)));
    window.dispatchEvent(new CustomEvent("yartlab:notifications-updated"));
  } catch {
    // ignore storage errors
  }
}

interface NotificationsBellProps {
  variant?: "dark" | "light";
  onOpenInvite?: () => void;
}

export function NotificationsBell({ variant = "dark", onOpenInvite }: NotificationsBellProps) {
  const router = useRouter();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const fetchNotifications = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase || !user || user.provider === "local") {
      setItems(loadLocalNotifications());
      return;
    }
    const { data } = await supabase
      .from("notifications")
      .select("id, type, payload, read_at, created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(20);
    if (data) {
      setItems(data as NotificationItem[]);
    }
  }, [user]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      void fetchNotifications();
    });
    const onLocal = () => setItems(loadLocalNotifications());
    window.addEventListener("yartlab:notifications-updated", onLocal);

    const supabase = getSupabaseClient();
    if (!supabase || !user || user.provider === "local") {
      return () => {
        window.cancelAnimationFrame(raf);
        window.removeEventListener("yartlab:notifications-updated", onLocal);
      };
    }

    const channel = supabase
      .channel(`notifs-${user.id}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        (payload) => {
          const row = payload.new as NotificationItem;
          setItems((prev) => [row, ...prev.filter((n) => n.id !== row.id)].slice(0, 20));
        },
      )
      .subscribe();

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("yartlab:notifications-updated", onLocal);
      void supabase.removeChannel(channel);
    };
  }, [user, fetchNotifications]);

  const unreadCount = items.filter((n) => !n.read_at).length;

  const markRead = async (id: string) => {
    const nowIso = new Date().toISOString();
    setItems((prev) => prev.map((n) => (n.id === id ? { ...n, read_at: nowIso } : n)));
    const supabase = getSupabaseClient();
    if (!supabase || !user || user.provider === "local") {
      const next = loadLocalNotifications().map((n) => (n.id === id ? { ...n, read_at: nowIso } : n));
      window.localStorage.setItem(LOCAL_NOTIFS_KEY, JSON.stringify(next));
      return;
    }
    await supabase.from("notifications").update({ read_at: nowIso }).eq("id", id);
  };

  const handleRespondInvite = async (item: NotificationItem, action: "accept" | "decline") => {
    setBusyId(item.id);
    try {
      const supabase = getSupabaseClient();
      if (supabase && user && user.provider !== "local") {
        if (action === "accept") {
          if (item.payload.invite_id) {
            await supabase.rpc("accept_project_invite", { p_invite_id: item.payload.invite_id });
          } else if (item.payload.project_id) {
            const { data: inv } = await supabase
              .from("invites")
              .select("id")
              .eq("project_id", item.payload.project_id)
              .eq("to_user", user.id)
              .eq("status", "pending")
              .maybeSingle();
            if (inv?.id) {
              await supabase.rpc("accept_project_invite", { p_invite_id: inv.id });
            }
          }
        } else if (item.payload.project_id) {
          await supabase
            .from("invites")
            .update({ status: "declined", responded_at: new Date().toISOString() })
            .eq("project_id", item.payload.project_id)
            .eq("to_user", user.id);
        }
      }
      await markRead(item.id);
      if (action === "accept" && item.payload.project_id) {
        setOpen(false);
        router.push(`/studio?project=${encodeURIComponent(item.payload.project_id)}`);
      }
    } finally {
      setBusyId(null);
    }
  };

  const formatTime = (iso: string) => {
    const diffMs = nowMs() - new Date(iso).getTime();
    const mins = Math.max(1, Math.floor(diffMs / 60000));
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    return `${Math.floor(hrs / 24)}d ago`;
  };

  const isDark = variant === "dark";

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label="Notifications"
        className={`relative flex h-8 w-8 items-center justify-center rounded-full transition cursor-pointer ${
          isDark
            ? "bg-[#1a132b] text-[#d6c9f7] hover:bg-[#271b42] hover:text-white"
            : "bg-[#f0f3f5] text-[#5d646e] hover:text-[#222529]"
        }`}
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#a855f7] px-1 text-[10px] font-bold text-white">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-80 rounded-2xl border border-[#322059] bg-[#100a1f] text-white shadow-2xl z-[90] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[#251842] px-4 py-3">
            <span className="text-sm font-bold text-white">Activities</span>
            <div className="flex items-center gap-1">
              {onOpenInvite && (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenInvite();
                  }}
                  title="Invite collaborators"
                  className="rounded-lg p-1.5 text-[#b6a6d9] hover:bg-[#1e1338] hover:text-white cursor-pointer"
                >
                  <UserPlus className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close notifications"
                className="rounded-lg p-1.5 text-[#b6a6d9] hover:bg-[#1e1338] hover:text-white cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[#1f1438]">
            {items.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <Users className="mx-auto h-6 w-6 text-[#6f5e99]" />
                <p className="mt-2 text-xs font-medium text-[#c9bce8]">No new activity</p>
                <p className="mt-0.5 text-[11px] text-[#7c6ba3]">
                  Project invites and collaborator updates appear here live.
                </p>
              </div>
            ) : (
              items.map((item) => {
                const isInvite = item.type === "project_invite" && !item.read_at;
                const sender = item.payload.from_handle ? `@${item.payload.from_handle}` : "A creator";
                const projName = item.payload.project_name || "a project";
                return (
                  <div
                    key={item.id}
                    className={`px-4 py-3 transition ${!item.read_at ? "bg-[#1a1033]" : "hover:bg-[#160d2b]"}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 text-xs leading-relaxed text-[#e6dcfb]">
                        {item.type === "project_invite" ? (
                          <>
                            <span className="font-semibold text-white">{sender}</span> invited you to{" "}
                            <span className="font-semibold text-white">{projName}</span>
                            {item.payload.role ? (
                              <span className="ml-1 text-[10px] text-[#a855f7]">({item.payload.role})</span>
                            ) : null}
                          </>
                        ) : item.type === "friend_added" ? (
                          <>
                            <span className="font-semibold text-white">{sender}</span> added you as a friend!
                          </>
                        ) : item.type === "system_announcement" ? (
                          <>
                            <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300 mr-1.5">
                              ADMIN
                            </span>
                            <span>{item.payload.message}</span>
                          </>
                        ) : (
                          <span>{item.payload.message || "Project revision updated"}</span>
                        )}
                        <div className="mt-1 text-[10px] text-[#8a79b2]">{formatTime(item.created_at)}</div>
                      </div>
                      {!item.read_at && !isInvite && (
                        <button
                          type="button"
                          onClick={() => void markRead(item.id)}
                          className="text-[10px] text-[#a855f7] hover:underline cursor-pointer shrink-0"
                        >
                          Mark read
                        </button>
                      )}
                    </div>

                    {isInvite && (
                      <div className="mt-2.5 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void handleRespondInvite(item, "accept")}
                          className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] px-3 py-1 text-[11px] font-semibold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer"
                        >
                          <Check className="h-3 w-3" /> Accept
                        </button>
                        <button
                          type="button"
                          disabled={busyId === item.id}
                          onClick={() => void handleRespondInvite(item, "decline")}
                          className="inline-flex items-center gap-1 rounded-full border border-[#322059] bg-[#160c2c] px-3 py-1 text-[11px] font-medium text-[#c9bce8] hover:text-white disabled:opacity-50 cursor-pointer"
                        >
                          <X className="h-3 w-3" /> Decline
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

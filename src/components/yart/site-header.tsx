/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  Menu,
  X,
  Sliders,
  Disc3,
  AudioWaveform,
  Scissors,
  User,
  LogOut,
  Users,
  FolderOpen,
  Search,
  Plus,
  Home,
  Rss,
  Cpu,
  Sparkles,
  Upload,
  UserPlus,
  Check,
  Loader2,
  Crown,
} from "lucide-react";
import { BrandLogo } from "@/components/yart/brand-logo";
import { NotificationsBell } from "@/components/yart/notifications-bell";
import { useAuth } from "@/components/yart/auth-provider";
import { isAdminUser } from "@/lib/admin";
import { BASE_EXPLORE_TRACKS } from "@/lib/catalog-data";
import {
  addCloudFriend,
  fetchCloudFriends,
  loadLocalFriends,
  removeCloudFriend,
  searchCloudProfiles,
  type CloudFriendRecord,
  type PublicProfile,
} from "@/lib/social-store";

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuth();

  const [appGridOpen, setAppGridOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [userResults, setUserResults] = useState<PublicProfile[]>([]);
  const [searchingUsers, setSearchingUsers] = useState(false);
  const [friendsMap, setFriendsMap] = useState<Record<string, CloudFriendRecord>>({});
  const [friendBusyId, setFriendBusyId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) setFriendsMap(loadLocalFriends());
    });
    void fetchCloudFriends().then((map) => {
      if (active) setFriendsMap(map);
    });
    return () => {
      active = false;
    };
  }, [user?.id]);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) return;
    let active = true;
    const timer = window.setTimeout(() => {
      setSearchingUsers(true);
      void searchCloudProfiles(q).then((rows) => {
        if (!active) return;
        setUserResults(rows);
        setSearchingUsers(false);
      });
    }, 200);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [searchQuery]);

  const handleToggleFriend = async (profile: PublicProfile) => {
    setFriendBusyId(profile.id);
    try {
      if (friendsMap[profile.id]) {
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
      setFriendBusyId(null);
    }
  };

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { tracks: [] as typeof BASE_EXPLORE_TRACKS };
    return {
      tracks: BASE_EXPLORE_TRACKS.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.genre.toLowerCase().includes(q),
      ).slice(0, 5),
    };
  }, [searchQuery]);

  const handleLogout = async () => {
    setAccountOpen(false);
    setMobileOpen(false);
    await signOut();
    router.push("/");
  };

  const navTabs = [
    { href: "/", label: "Home", icon: Home, match: pathname === "/" || pathname === "/explore" },
    { href: "/feed", label: "Feed", icon: Rss, match: pathname === "/feed" },
    { href: "/distribution", label: "Services", icon: Sparkles, match: pathname === "/distribution" },
    { href: "/library", label: "Library", icon: FolderOpen, match: pathname === "/library" || pathname === "/projects" },
  ];

  return (
    <>
      {/* BANDLAB-EXACT PURE BLACK TOP NAVIGATION BAR */}
      <header className="fixed top-0 left-0 right-0 z-50 border-b border-white/10 bg-[#08080a]/95 backdrop-blur-md text-white">
        <div className="mx-auto flex h-[56px] max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
          {/* Left: YartLab Logo + 9-dot App Launcher + Primary Nav Pills */}
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/" className="shrink-0" aria-label="YartLab Home">
              <BrandLogo inverted />
            </Link>

            <div className="relative">
              <button
                type="button"
                onClick={() => setAppGridOpen((o) => !o)}
                aria-label="YartLab Tools"
                className="flex h-8 w-8 items-center justify-center rounded-full text-white/70 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <span className="grid grid-cols-2 gap-0.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                </span>
              </button>
              {appGridOpen && (
                <div className="absolute left-0 top-full mt-2 w-64 rounded-2xl border border-white/10 bg-[#121218] p-2 shadow-2xl z-50 grid grid-cols-2 gap-1.5">
                  {[
                    { href: "/studio", label: "Studio DAW", icon: Sliders },
                    { href: "/sounds", label: "Sounds", icon: Disc3 },
                    { href: "/mastering", label: "Mastering", icon: AudioWaveform },
                    { href: "/splitter", label: "Splitter", icon: Scissors },
                    { href: "/plugins", label: "Plugins & VST", icon: Cpu },
                    { href: "/collab", label: "Collab Hub", icon: Users },
                  ].map((app) => {
                    const Icon = app.icon;
                    return (
                      <Link
                        key={app.href}
                        href={app.href}
                        onClick={() => setAppGridOpen(false)}
                        className="flex flex-col items-center justify-center gap-1.5 rounded-xl bg-white/[0.04] p-3 text-xs font-medium text-white/85 hover:bg-[#7c3aed]/25 hover:text-white transition"
                      >
                        <Icon className="h-4 w-4 text-[#a855f7]" />
                        {app.label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            <nav className="hidden lg:flex items-center gap-1" aria-label="Main navigation">
              {navTabs.map((tab) => {
                const Icon = tab.icon;
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    className={`inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                      tab.match
                        ? "bg-white text-black"
                        : "text-white/75 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Center: Dark Search Input (Users + Tracks) */}
          <div className="relative hidden md:block flex-1 max-w-sm">
            <Search className="h-4 w-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onBlur={() => window.setTimeout(() => setSearchFocused(false), 220)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                if (!e.target.value.trim()) setUserResults([]);
              }}
              placeholder="Search users (@handle) or tracks…"
              className="w-full h-9 rounded-full bg-[#16161b] border border-white/10 pl-9 pr-4 text-xs text-white placeholder:text-white/40 focus:border-[#a855f7] focus:outline-none"
            />

            {searchFocused && searchQuery.trim().length > 0 && (
              <div
                onMouseDown={(e) => e.preventDefault()}
                className="absolute left-0 right-0 top-full mt-2 rounded-2xl border border-white/15 bg-[#121218] p-2 shadow-2xl space-y-2 z-50 max-h-96 overflow-y-auto"
              >
                {/* REAL SUPABASE USERS */}
                <div>
                  <div className="flex items-center justify-between px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#c084fc]">
                    <span>Creators &amp; Friends</span>
                    {searchingUsers && <Loader2 className="h-3 w-3 animate-spin" />}
                  </div>
                  {userResults.length === 0 && !searchingUsers ? (
                    <div className="px-2.5 py-1.5 text-xs text-white/45">
                      No users matching &ldquo;{searchQuery.trim()}&rdquo;
                    </div>
                  ) : (
                    userResults.map((profile) => {
                      const isSelf = user?.id === profile.id;
                      const isFriend = Boolean(friendsMap[profile.id]);
                      const busy = friendBusyId === profile.id;
                      return (
                        <div
                          key={profile.id}
                          className="flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs hover:bg-white/5"
                        >
                          <Link
                            href={`/u/${encodeURIComponent(profile.handle)}`}
                            onClick={() => setSearchFocused(false)}
                            className="flex items-center gap-2.5 min-w-0 flex-1"
                          >
                            {profile.avatar_url ? (
                              <img
                                src={profile.avatar_url}
                                alt={profile.display_name}
                                className="h-7 w-7 rounded-full object-cover shrink-0"
                              />
                            ) : (
                              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#2b1752] text-[11px] font-bold text-[#d8b4fe] uppercase">
                                {profile.display_name.slice(0, 1)}
                              </span>
                            )}
                            <div className="min-w-0">
                              <div className="truncate font-semibold text-white hover:text-[#c084fc] transition">
                                {profile.display_name}
                              </div>
                              <div className="truncate text-[11px] text-white/50">@{profile.handle}</div>
                            </div>
                          </Link>

                          {isSelf ? (
                            <span className="rounded-full bg-white/10 px-2.5 py-1 text-[10px] font-semibold text-white/60">
                              You
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleToggleFriend(profile)}
                              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold transition cursor-pointer shrink-0 ${
                                isFriend
                                  ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35 hover:bg-rose-500/20 hover:text-rose-300 hover:border-rose-500/35"
                                  : "bg-gradient-to-r from-[#7c3aed] to-[#a855f7] text-white hover:brightness-110"
                              }`}
                            >
                              {busy ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : isFriend ? (
                                <>
                                  <Check className="h-3 w-3" /> Friends
                                </>
                              ) : (
                                <>
                                  <UserPlus className="h-3 w-3" /> Add Friend
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* TRACKS */}
                {searchResults.tracks.length > 0 && (
                  <div className="border-t border-white/10 pt-1.5">
                    <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-white/40">
                      Tracks
                    </div>
                    {searchResults.tracks.map((t) => (
                      <Link
                        key={t.id}
                        href={`/studio?fork=${encodeURIComponent(t.title)}&bpm=${t.bpm}`}
                        onClick={() => setSearchFocused(false)}
                        className="flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs hover:bg-white/10"
                      >
                        <span className="font-medium text-white truncate">{t.title}</span>
                        <span className="text-[11px] text-white/50 shrink-0 ml-2">{t.artist}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Admin Pill (admins only) + Notifications Bell + Account + + Create Pill */}
          <div className="flex items-center gap-2.5 shrink-0">
            {isAdminUser(user) && (
              <Link
                href="/admin"
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-3 text-xs font-bold text-amber-300 hover:bg-amber-500/25 transition"
              >
                <Crown className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Admin</span>
              </Link>
            )}

            <NotificationsBell variant="dark" />

            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAccountOpen((o) => !o)}
                  className="inline-flex h-9 items-center gap-2 rounded-full bg-[#16161b] border border-white/10 pl-1.5 pr-3 text-xs font-semibold text-white hover:bg-[#1f1f27] cursor-pointer"
                >
                  {user.avatarUrl ? (
                    <img src={user.avatarUrl} alt={user.displayName} className="h-6 w-6 rounded-full object-cover" />
                  ) : (
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#7c3aed] text-[11px] font-bold text-white uppercase">
                      {user.displayName.slice(0, 1)}
                    </span>
                  )}
                  <span className="hidden sm:inline">@{user.handle}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-white/60" />
                </button>

                {accountOpen && (
                  <div className="absolute right-0 top-full mt-2 w-56 rounded-2xl border border-white/10 bg-[#121218] p-1.5 text-white shadow-2xl z-50">
                    <div className="px-3 py-2 border-b border-white/10">
                      <div className="text-xs font-semibold truncate">{user.displayName}</div>
                      <div className="text-[11px] text-white/50 truncate">{user.email}</div>
                    </div>
                    <Link
                      href="/profile"
                      onClick={() => setAccountOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs text-white/80 hover:bg-white/10 hover:text-white"
                    >
                      <User className="h-3.5 w-3.5" /> View Profile
                    </Link>
                    <Link
                      href="/library"
                      onClick={() => setAccountOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs text-white/80 hover:bg-white/10 hover:text-white"
                    >
                      <FolderOpen className="h-3.5 w-3.5" /> My Library
                    </Link>
                    <Link
                      href="/studio"
                      onClick={() => setAccountOpen(false)}
                      className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs text-white/80 hover:bg-white/10 hover:text-white"
                    >
                      <Sliders className="h-3.5 w-3.5" /> Open Studio
                    </Link>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Sign Out
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <Link
                  href="/login"
                  className="inline-flex h-9 items-center rounded-full border border-white/15 px-3.5 text-xs font-semibold text-white/90 hover:bg-white/10"
                >
                  Log in
                </Link>
                <Link
                  href="/signup"
                  className="inline-flex h-9 items-center rounded-full bg-white px-4 text-xs font-semibold text-black hover:bg-white/90"
                >
                  Sign up
                </Link>
              </div>
            )}

            <div className="relative">
              <button
                type="button"
                onClick={() => setCreateOpen((o) => !o)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] px-4 text-xs font-semibold text-white hover:brightness-110 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                Create
              </button>

              {createOpen && (
                <div className="absolute right-0 top-full mt-2 w-64 rounded-2xl border border-white/10 bg-[#121218] p-1.5 shadow-2xl z-50">
                  {[
                    { href: "/studio", label: "New Project", desc: "Open YartLab Studio DAW", icon: Sliders },
                    { href: "/studio?openImporter=bandlab", label: "Transfer BandLab Preset", desc: "Import BandLab FX chains or links", icon: Sparkles },
                    { href: "/studio?openImporter=vst", label: "Upload VST / Plugin", desc: "VST3, AU, DLL, FXP, JS", icon: Upload },
                    { href: "/splitter", label: "Splitter", desc: "Isolate Vocals, Drums, Bass, Other", icon: Scissors },
                    { href: "/mastering", label: "Mastering", desc: "Instant studio loudness & EQ", icon: AudioWaveform },
                    { href: "/sounds", label: "Sounds", desc: "Free royalty-free loops & packs", icon: Disc3 },
                    { href: "/collab", label: "Collaborations", desc: "Invite friends & bands", icon: Users },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.label}
                        href={item.href}
                        onClick={() => setCreateOpen(false)}
                        className="flex items-start gap-2.5 rounded-xl p-2.5 hover:bg-white/10"
                      >
                        <Icon className="h-4 w-4 text-[#a855f7] mt-0.5 shrink-0" />
                        <div>
                          <div className="text-xs font-semibold text-white">{item.label}</div>
                          <div className="text-[11px] text-white/50">{item.desc}</div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileOpen((o) => !o)}
              className="lg:hidden p-2 rounded-full text-white hover:bg-white/10 cursor-pointer"
              aria-label="Toggle menu"
            >
              {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="lg:hidden border-t border-white/10 bg-[#0b0b0f] px-4 py-3 space-y-1">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.href}
                  href={tab.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium ${
                    tab.match ? "bg-white text-black" : "text-white/80 hover:bg-white/10"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </Link>
              );
            })}
            {!user && (
              <div className="flex gap-2 pt-2">
                <Link
                  href="/login"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-full border border-white/15 py-2 text-center text-xs font-semibold text-white"
                >
                  Log in
                </Link>
                <Link
                  href="/signup"
                  onClick={() => setMobileOpen(false)}
                  className="flex-1 rounded-full bg-white py-2 text-center text-xs font-semibold text-black"
                >
                  Sign up
                </Link>
              </div>
            )}
          </div>
        )}
      </header>
      <div className="h-[60px]" aria-hidden="true" />
    </>
  );
}

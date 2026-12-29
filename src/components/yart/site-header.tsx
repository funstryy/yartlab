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
  Globe2,
  User,
  LogOut,
  Users,
  FolderOpen,
  Search,
  Plus,
  Bell,
  Home,
  Compass,
  Cpu,
  Sparkles,
} from "lucide-react";
import { BrandLogo } from "@/components/yart/brand-logo";
import { useAuth } from "@/components/yart/auth-provider";
import { BASE_EXPLORE_TRACKS } from "@/lib/catalog-data";
import { BUILTIN_FX_PRESETS } from "@/lib/plugins-and-presets";

const PRODUCT_LINKS = [
  { href: "/studio", label: "Studio DAW", desc: "Multitrack DAW with 42+ FX, AutoPitch, Sampler & Tuner", icon: Sliders },
  { href: "/plugins", label: "Plugins, VSTs & BandLab Transfer", desc: "Upload VST3/AU/FXP/JS or transfer BandLab presets", icon: Cpu },
  { href: "/feed", label: "For You Feed", desc: "Discover, fork & comment on creator tracks", icon: Home },
  { href: "/library", label: "My Library & Projects", desc: "Saved projects, revisions, tracks, albums & bands", icon: FolderOpen },
  { href: "/collab", label: "Collab & Bands", desc: "Live collab rooms, invites & revision history", icon: Users },
  { href: "/sounds", label: "Sounds", desc: "100% free royalty-free loops, packs & one-shots", icon: Disc3 },
  { href: "/mastering", label: "Mastering", desc: "Instant studio-grade EQ & dynamics mastering", icon: AudioWaveform },
  { href: "/splitter", label: "Splitter", desc: "Isolate Vocals, Drums, Bass & Other stems free", icon: Scissors },
  { href: "/distribution", label: "Distribution", desc: "Release planner & 100% artist royalty splits", icon: Globe2 },
];

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, signOut } = useAuth();
  const isHeroPage = pathname === "/";
  const isAuthPage = pathname === "/login" || pathname === "/signup" || pathname === "/auth/callback";
  const isAppBar = !isHeroPage && !isAuthPage;

  const [scrolled, setScrolled] = useState(false);
  const [productsOpen, setProductsOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { tracks: [], presets: [] };
    return {
      tracks: BASE_EXPLORE_TRACKS.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.genre.toLowerCase().includes(q),
      ).slice(0, 4),
      presets: BUILTIN_FX_PRESETS.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q),
      ).slice(0, 3),
    };
  }, [searchQuery]);

  const darkHeader = isHeroPage && !scrolled && !mobileOpen;

  const handleLogout = async () => {
    setAccountOpen(false);
    setMobileOpen(false);
    await signOut();
    router.push("/");
  };

  if (isAppBar) {
    return (
      <>
        {/* BANDLAB EXACT IN-APP TOP NAVIGATION BAR */}
        <header className="fixed top-0 left-0 right-0 z-50 border-b border-[#e5e9ee] bg-white text-[#222529]">
          <div className="mx-auto flex h-[64px] max-w-[1360px] items-center justify-between gap-4 px-4 sm:px-6">
            {/* Left: Logo + BandLab Search */}
            <div className="flex items-center gap-4 flex-1 max-w-md">
              <Link href="/feed" className="shrink-0" aria-label="YartStudio Feed">
                <BrandLogo />
              </Link>

              <div className="relative hidden md:block flex-1">
                <Search className="h-4 w-4 text-[#8d96a5] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => window.setTimeout(() => setSearchFocused(false), 180)}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search tracks, creators, presets, sounds..."
                  className="w-full h-9 rounded-full bg-[#f0f3f5] pl-9 pr-4 text-xs text-[#222529] placeholder:text-[#7c8594] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#3b5bff]/30"
                />

                {searchFocused && searchQuery.trim().length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-2 rounded-2xl border border-[#e2e7ec] bg-white p-2 shadow-2xl space-y-2 z-50">
                    {searchResults.tracks.length === 0 && searchResults.presets.length === 0 ? (
                      <div className="p-3 text-xs text-[#5d646e]">No matching tracks or presets found.</div>
                    ) : (
                      <>
                        {searchResults.tracks.length > 0 && (
                          <div>
                            <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#8d96a5]">
                              Tracks
                            </div>
                            {searchResults.tracks.map((t) => (
                              <Link
                                key={t.id}
                                href={`/studio?fork=${encodeURIComponent(t.title)}&bpm=${t.bpm}`}
                                className="flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs hover:bg-[#f0f3f5]"
                              >
                                <span className="font-medium text-[#222529] truncate">{t.title}</span>
                                <span className="text-[11px] text-[#5d646e] shrink-0 ml-2">{t.artist}</span>
                              </Link>
                            ))}
                          </div>
                        )}
                        {searchResults.presets.length > 0 && (
                          <div>
                            <div className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#8d96a5]">
                              FX Presets
                            </div>
                            {searchResults.presets.map((p) => (
                              <Link
                                key={p.id}
                                href={`/studio?preset=${encodeURIComponent(p.id)}`}
                                className="flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs hover:bg-[#f0f3f5]"
                              >
                                <span className="font-medium text-[#222529] truncate">{p.name}</span>
                                <span className="text-[11px] text-[#3b5bff] shrink-0 ml-2">Try in Studio</span>
                              </Link>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Center/Right: BandLab Primary Tabs */}
            <nav className="hidden lg:flex items-center gap-1" aria-label="App navigation">
              {[
                { href: "/feed", label: "Feed", icon: Home, match: pathname === "/feed" },
                { href: "/library", label: "Library", icon: FolderOpen, match: pathname === "/library" || pathname === "/projects" },
                { href: "/explore", label: "Explore", icon: Compass, match: pathname === "/explore" },
                { href: "/plugins", label: "Plugins & VST", icon: Cpu, match: pathname === "/plugins" },
                { href: "/sounds", label: "Sounds", icon: Disc3, match: pathname === "/sounds" },
              ].map((tab) => {
                const Icon = tab.icon;
                return (
                  <Link
                    key={tab.href}
                    href={tab.href}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold transition ${
                      tab.match
                        ? "bg-[#222529] text-white"
                        : "text-[#5d646e] hover:bg-[#f0f3f5] hover:text-[#222529]"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </Link>
                );
              })}
            </nav>

            {/* Far Right: + Create Pill (BandLab signature), Notifications, Account */}
            <div className="flex items-center gap-2">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setCreateOpen((o) => !o)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#3b5bff] px-4 text-xs font-semibold text-white hover:bg-[#2947e6] cursor-pointer"
                >
                  <Plus className="h-4 w-4" />
                  Create
                </button>

                {createOpen && (
                  <div className="absolute right-0 top-full mt-2 w-64 rounded-2xl border border-[#e2e7ec] bg-white p-1.5 shadow-2xl z-50">
                    {[
                      { href: "/studio", label: "New Project (Studio DAW)", desc: "42+ FX, AutoPitch, Sampler & MIDI", icon: Sliders },
                      { href: "/studio?openImporter=bandlab", label: "Transfer BandLab Preset", desc: "Import BandLab chains or links", icon: Sparkles },
                      { href: "/studio?openImporter=vst", label: "Upload VST / Plugin", desc: "VST3, AU, DLL, FXP, JS", icon: Cpu },
                      { href: "/splitter", label: "Stem Splitter (4-Stem)", desc: "Isolate Vocals, Drums, Bass, Other", icon: Scissors },
                      { href: "/mastering", label: "Instant Mastering", desc: "Free EQ & loudness chains", icon: AudioWaveform },
                      { href: "/collab", label: "Start a Collab Band", desc: "Invite friends to a live room", icon: Users },
                    ].map((item) => {
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.label}
                          href={item.href}
                          onClick={() => setCreateOpen(false)}
                          className="flex items-start gap-2.5 rounded-xl p-2.5 hover:bg-[#f0f3f5]"
                        >
                          <Icon className="h-4 w-4 text-[#3b5bff] mt-0.5 shrink-0" />
                          <div>
                            <div className="text-xs font-semibold text-[#222529]">{item.label}</div>
                            <div className="text-[11px] text-[#5d646e]">{item.desc}</div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  className="relative flex h-9 w-9 items-center justify-center rounded-full bg-[#f0f3f5] text-[#5d646e] hover:text-[#222529] cursor-pointer"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#3b5bff]" />
                </button>
                {notifOpen && (
                  <div className="absolute right-0 top-full mt-2 w-72 rounded-2xl border border-[#e2e7ec] bg-white p-3 shadow-2xl space-y-2 z-50">
                    <div className="text-xs font-semibold text-[#222529]">Activity</div>
                    <div className="rounded-xl bg-[#f4f6f8] p-2.5 text-xs text-[#222529]">
                      <span className="font-semibold">@milavance</span> pushed Revision v2 to <span className="font-semibold">Cobalt Session</span>.
                    </div>
                    <div className="rounded-xl bg-[#f4f6f8] p-2.5 text-xs text-[#222529]">
                      <span className="font-semibold">@koraanalog</span> forked your drum pocket.
                    </div>
                  </div>
                )}
              </div>

              {user ? (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setAccountOpen((o) => !o)}
                    className="inline-flex h-9 items-center gap-2 rounded-full bg-[#f0f3f5] pl-1.5 pr-3 text-xs font-semibold text-[#222529] hover:bg-[#e5e9ee] cursor-pointer"
                  >
                    {user.avatarUrl ? (
                      <img src={user.avatarUrl} alt={user.displayName} className="h-6 w-6 rounded-full object-cover" />
                    ) : (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#3b5bff] text-[11px] font-bold text-white uppercase">
                        {user.displayName.slice(0, 1)}
                      </span>
                    )}
                    <span className="hidden sm:inline">@{user.handle}</span>
                    <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                  </button>

                  {accountOpen && (
                    <div className="absolute right-0 top-full mt-2 w-52 rounded-2xl border border-[#e2e7ec] bg-white p-1.5 shadow-2xl z-50">
                      <div className="px-3 py-2 border-b border-[#eef1f5]">
                        <div className="text-xs font-semibold truncate">{user.displayName}</div>
                        <div className="text-[11px] text-[#5d646e] truncate">{user.email}</div>
                      </div>
                      <Link href="/library" onClick={() => setAccountOpen(false)} className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium hover:bg-[#f0f3f5]">
                        <FolderOpen className="h-3.5 w-3.5" /> My Library
                      </Link>
                      <Link href="/plugins" onClick={() => setAccountOpen(false)} className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium hover:bg-[#f0f3f5]">
                        <Cpu className="h-3.5 w-3.5" /> My Plugins &amp; Presets
                      </Link>
                      <Link href="/profile" onClick={() => setAccountOpen(false)} className="flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium hover:bg-[#f0f3f5]">
                        <User className="h-3.5 w-3.5" /> Profile Settings
                      </Link>
                      <button
                        type="button"
                        onClick={handleLogout}
                        className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" /> Log out
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="hidden sm:flex items-center gap-2">
                  <Link href="/login" className="px-3 py-1.5 text-xs font-semibold text-[#5d646e] hover:text-[#222529]">
                    Log in
                  </Link>
                  <Link href="/signup" className="inline-flex h-9 items-center rounded-full bg-[#222529] px-4 text-xs font-semibold text-white hover:bg-[#3a3f46]">
                    Sign up
                  </Link>
                </div>
              )}

              <button
                type="button"
                onClick={() => setMobileOpen((o) => !o)}
                className="lg:hidden rounded-lg p-2 text-[#222529] hover:bg-[#f0f3f5]"
                aria-label="Menu"
              >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {mobileOpen && (
            <div className="lg:hidden border-t border-[#e5e9ee] bg-white px-4 py-4 space-y-1 shadow-xl">
              {[
                { href: "/feed", label: "For You Feed" },
                { href: "/library", label: "My Library & Projects" },
                { href: "/explore", label: "Explore" },
                { href: "/plugins", label: "Plugins, VSTs & BandLab Transfer" },
                { href: "/sounds", label: "Free Sounds" },
                { href: "/collab", label: "Collab & Bands" },
                { href: "/splitter", label: "Stem Splitter" },
                { href: "/mastering", label: "Mastering" },
              ].map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="block rounded-xl px-3 py-2 text-sm font-medium text-[#222529] hover:bg-[#f0f3f5]"
                >
                  {item.label}
                </Link>
              ))}
            </div>
          )}
        </header>
        <div className="h-[64px]" />
      </>
    );
  }

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-50 ${
          darkHeader
            ? "bg-black text-white"
            : "bg-white text-[#222529] border-b border-[#e5e9ee]"
        }`}
      >
        <div className="mx-auto flex h-[80px] max-w-[1312px] items-center justify-between px-5 sm:px-8 lg:px-10">
          <Link href="/" className="shrink-0" aria-label="YartStudio Home">
            <BrandLogo inverted={darkHeader} />
          </Link>

          {/* Desktop Right Nav — BandLab landing rhythm */}
          <nav className="hidden lg:flex items-center gap-8" aria-label="Primary navigation">
            <div
              className="relative"
              onMouseEnter={() => setProductsOpen(true)}
              onMouseLeave={() => setProductsOpen(false)}
            >
              <button
                type="button"
                onClick={() => setProductsOpen((o) => !o)}
                className={`inline-flex items-center gap-1.5 py-2 text-[15px] font-medium transition-colors cursor-pointer ${
                  darkHeader ? "text-white hover:text-white/80" : "text-[#222529] hover:text-[#3b5bff]"
                }`}
                aria-expanded={productsOpen}
              >
                Products
                <ChevronDown className={`h-4 w-4 transition-transform ${productsOpen ? "rotate-180" : ""}`} />
              </button>

              {productsOpen && (
                <div className="absolute right-0 top-full pt-2 w-[380px]">
                  <div className="rounded-2xl border border-[#e2e7ec] bg-white p-2 shadow-2xl text-[#222529] max-h-[75vh] overflow-y-auto">
                    {PRODUCT_LINKS.map((item) => {
                      const Icon = item.icon;
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setProductsOpen(false)}
                          className="flex items-start gap-3 rounded-xl p-2.5 hover:bg-[#f0f3f5] transition-colors"
                        >
                          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f0f3f5] text-[#222529]">
                            <Icon className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="text-sm font-semibold text-[#222529]">{item.label}</div>
                            <div className="text-xs text-[#5d646e] leading-snug mt-0.5">{item.desc}</div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <Link
              href="/feed"
              className={`text-[15px] font-medium transition-colors ${
                darkHeader ? "text-white hover:text-white/80" : "text-[#222529] hover:text-[#3b5bff]"
              }`}
            >
              Feed
            </Link>

            <Link
              href="/plugins"
              className={`text-[15px] font-medium transition-colors ${
                darkHeader ? "text-white hover:text-white/80" : "text-[#222529] hover:text-[#3b5bff]"
              }`}
            >
              Plugins &amp; VST
            </Link>

            <Link
              href="/library"
              className={`text-[15px] font-medium transition-colors ${
                darkHeader ? "text-white hover:text-white/80" : "text-[#222529] hover:text-[#3b5bff]"
              }`}
            >
              Library
            </Link>

            {user ? (
              <div className="flex items-center gap-3">
                <Link
                  href="/feed"
                  className={`inline-flex items-center gap-2 rounded-full pl-1.5 pr-3 py-1 text-sm font-medium transition ${
                    darkHeader ? "bg-white/15 text-white hover:bg-white/25" : "bg-[#f0f3f5] text-[#222529]"
                  }`}
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#3b5bff] text-[11px] font-bold text-white uppercase">
                    {user.displayName.slice(0, 1)}
                  </span>
                  <span>@{user.handle}</span>
                </Link>
                <Link
                  href="/studio"
                  className={`inline-flex h-10 items-center justify-center rounded-full px-5 text-[15px] font-medium transition-colors ${
                    darkHeader ? "bg-white text-[#010101] hover:bg-[#e3e9ed]" : "bg-[#222529] text-white"
                  }`}
                >
                  Open Studio
                </Link>
              </div>
            ) : (
              <>
                <Link
                  href="/login"
                  className={`text-[15px] font-medium transition-colors ${
                    darkHeader ? "text-white hover:text-white/80" : "text-[#222529] hover:text-[#3b5bff]"
                  }`}
                >
                  Log in
                </Link>

                <Link
                  href="/signup"
                  className={`inline-flex h-10 items-center justify-center rounded-full px-5 text-[15px] font-medium transition-colors ${
                    darkHeader ? "bg-white text-[#010101] hover:bg-[#e3e9ed]" : "bg-[#222529] text-white hover:bg-[#3a3f46]"
                  }`}
                >
                  Sign up
                </Link>
              </>
            )}
          </nav>

          <button
            type="button"
            onClick={() => setMobileOpen((o) => !o)}
            className={`lg:hidden rounded-lg p-2 ${
              darkHeader ? "text-white hover:bg-white/10" : "text-[#222529] hover:bg-[#f0f3f5]"
            }`}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="lg:hidden border-t border-[#e5e9ee] bg-white px-5 py-5 text-[#222529] shadow-xl space-y-1">
            {PRODUCT_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="block rounded-xl px-3 py-2.5 text-[15px] font-medium hover:bg-[#f0f3f5]"
              >
                {item.label}
              </Link>
            ))}
          </div>
        )}
      </header>

      {!isHeroPage && <div className="h-[80px]" />}
    </>
  );
}

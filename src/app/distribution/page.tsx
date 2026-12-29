"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Play,
  Users,
  Zap,
  Globe2,
  Mic,
  Link2,
  FileText,
  Mail,
  Sparkles,
  CheckCircle2,
  BarChart3,
  DollarSign,
  Image as ImageIcon,
  Plus,
  Search,
} from "lucide-react";

type ServicesTab = "Dashboard" | "Opportunities" | "Distribution" | "Fan Reach" | "Boost" | "Pages";

const STORES = [
  "Spotify",
  "Apple Music",
  "YouTube Music",
  "TikTok",
  "Amazon Music",
  "Tidal",
  "Deezer",
  "Instagram Reels",
];

const OPPORTUNITIES = [
  {
    id: "opp-1",
    title: "Get Signed by Independent Label Manic Kat Records",
    tag: "Record Label · Online · Free on YartLab",
    daysLeft: "3 days left",
  },
  {
    id: "opp-2",
    title: "Submit to get Your Music Discovered by Old World Recordings",
    tag: "Record Label · Online · Free on YartLab",
    daysLeft: "37 days left",
  },
  {
    id: "opp-3",
    title: "Be Discovered by Tru Thoughts Recordings",
    tag: "Record Label · Online · Free on YartLab",
    daysLeft: "40 days left",
  },
  {
    id: "opp-4",
    title: "YartLab Underground Rap & Plugg Compilation Vol. 4",
    tag: "YartLab Platform · Online · Free",
    daysLeft: "12 days left",
  },
];

export default function ServicesDistributionPage() {
  const [activeTab, setActiveTab] = useState<ServicesTab>("Dashboard");
  const [distSubTab, setDistSubTab] = useState<"Create" | "Releases" | "Artwork" | "Earnings" | "Analytics">("Create");
  const [releaseTitle, setReleaseTitle] = useState("");
  const [artistName, setArtistName] = useState("");
  const [selectedStores, setSelectedStores] = useState<string[]>([...STORES]);
  const [submittedReleases, setSubmittedReleases] = useState<Array<{ title: string; artist: string; stores: number }>>([]);
  const [appliedOpps, setAppliedOpps] = useState<Record<string, boolean>>({});
  const [oppSearch, setOppSearch] = useState("");

  const tabs: ServicesTab[] = ["Dashboard", "Opportunities", "Distribution", "Fan Reach", "Boost", "Pages"];

  const toggleStore = (store: string) => {
    setSelectedStores((prev) => (prev.includes(store) ? prev.filter((s) => s !== store) : [...prev, store]));
  };

  return (
    <div className="min-h-[calc(100vh-56px)] bg-[#08080a] text-white pb-24">
      {/* BANDLAB EXACT SUB-NAVIGATION BAR (s02.png, s17.png, s18.png, s19.png) */}
      <div className="border-b border-white/[0.08] bg-[#08080a]">
        <div className="mx-auto max-w-[1280px] px-4 sm:px-6 flex items-center gap-6 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`relative py-3.5 text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                activeTab === tab ? "text-white" : "text-white/50 hover:text-white/85"
              }`}
            >
              {tab}
              {activeTab === tab && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-white rounded-full" />}
            </button>
          ))}
        </div>
      </div>

      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 py-8">
        {/* DASHBOARD TAB (BandLab s02.png) */}
        {activeTab === "Dashboard" && (
          <div className="space-y-8">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white/70">Last 7 days ▾</span>
              <span className="rounded-full bg-[#a855f7]/15 border border-[#a855f7]/35 px-3 py-1 text-[11px] font-semibold text-[#d8b4fe]">
                All Services 100% Free on YartLab
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-6 flex items-start justify-between">
                <div>
                  <div className="text-2xl font-bold text-white">28 Plays</div>
                  <div className="mt-1 text-xs text-white/50">0 in the last 7 days</div>
                  <div className="mt-4 text-xs text-white/50">
                    Want more plays?{" "}
                    <button
                      type="button"
                      onClick={() => setActiveTab("Boost")}
                      className="text-[#a855f7] font-semibold hover:underline cursor-pointer"
                    >
                      Try Boost
                    </button>
                  </div>
                </div>
                <Play className="h-5 w-5 text-white/40" />
              </div>

              <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-6 flex items-start justify-between">
                <div>
                  <div className="text-2xl font-bold text-white">3 Followers</div>
                  <div className="mt-1 text-xs text-white/50">0 in the last 7 days</div>
                  <div className="mt-4 text-xs text-white/50">
                    Want more followers?{" "}
                    <button
                      type="button"
                      onClick={() => setActiveTab("Boost")}
                      className="text-[#a855f7] font-semibold hover:underline cursor-pointer"
                    >
                      Boost Profile
                    </button>
                  </div>
                </div>
                <Users className="h-5 w-5 text-white/40" />
              </div>
            </div>

            {/* QUICK ACTIONS ROW (BandLab s02.png) */}
            <div className="space-y-4">
              <h2 className="text-sm font-bold text-white">Quick Actions</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-4">
                {[
                  { label: "Boost your post", icon: Zap, action: () => setActiveTab("Boost") },
                  { label: "Release your track", icon: Globe2, action: () => setActiveTab("Distribution") },
                  { label: "Apply for opportunities", icon: Mic, action: () => setActiveTab("Opportunities") },
                  { label: "Create a song link", icon: Link2, action: () => setActiveTab("Pages") },
                  { label: "Build your press kit", icon: FileText, action: () => setActiveTab("Pages") },
                  { label: "Set up your bio page", icon: Sparkles, action: () => setActiveTab("Pages") },
                  { label: "Reach your fans", icon: Mail, action: () => setActiveTab("Fan Reach") },
                ].map((qa) => {
                  const Icon = qa.icon;
                  return (
                    <button
                      key={qa.label}
                      type="button"
                      onClick={qa.action}
                      className="flex flex-col items-center gap-2.5 text-center group cursor-pointer"
                    >
                      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#18181f] border border-white/10 text-white/85 group-hover:border-[#a855f7] group-hover:bg-[#23153d] transition">
                        <Icon className="h-5 w-5" />
                      </span>
                      <span className="text-xs text-white/75 group-hover:text-white leading-snug">{qa.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* OPPORTUNITIES TAB (BandLab s17.png) */}
        {activeTab === "Opportunities" && (
          <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6">
            <aside className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4 space-y-3 h-fit">
              <div className="text-xs font-bold text-white">Opportunity Type</div>
              {["YartLab Platform", "Live", "Publication", "Radio Play", "Licensing", "Record Label"].map((t) => (
                <label key={t} className="flex items-center gap-2.5 text-xs text-white/70 cursor-pointer">
                  <input type="checkbox" className="accent-[#a855f7]" defaultChecked={t === "Record Label"} />
                  {t}
                </label>
              ))}
            </aside>

            <div className="space-y-4">
              <div className="relative">
                <Search className="h-4 w-4 text-white/40 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={oppSearch}
                  onChange={(e) => setOppSearch(e.target.value)}
                  placeholder="Search opportunities"
                  className="w-full h-10 rounded-xl border border-white/10 bg-[#121216] pl-10 pr-4 text-xs text-white placeholder:text-white/40 focus:border-[#a855f7] focus:outline-none"
                />
              </div>

              <div className="space-y-3">
                {OPPORTUNITIES.filter((o) => o.title.toLowerCase().includes(oppSearch.toLowerCase())).map((opp) => (
                  <div
                    key={opp.id}
                    className="rounded-2xl border border-white/[0.08] bg-[#121216] p-4 flex items-center justify-between gap-4"
                  >
                    <div>
                      <div className="text-sm font-semibold text-white">{opp.title}</div>
                      <div className="mt-1 text-xs text-white/50">{opp.tag}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <button
                        type="button"
                        onClick={() => setAppliedOpps((p) => ({ ...p, [opp.id]: true }))}
                        className={`rounded-full px-4 py-1.5 text-xs font-semibold transition cursor-pointer ${
                          appliedOpps[opp.id]
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                            : "bg-white text-black hover:bg-white/90"
                        }`}
                      >
                        {appliedOpps[opp.id] ? "Submitted" : "Submit"}
                      </button>
                      <div className="mt-1 text-[10px] text-white/40">{opp.daysLeft}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* DISTRIBUTION TAB (BandLab s18.png, s19.png) */}
        {activeTab === "Distribution" && (
          <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-6">
            <aside className="space-y-1">
              {[
                { id: "Create" as const, label: "Create Release", icon: Plus },
                { id: "Releases" as const, label: "Releases", icon: Globe2 },
                { id: "Artwork" as const, label: "AI Artwork Gallery", icon: ImageIcon },
                { id: "Earnings" as const, label: "Earnings ($0.00)", icon: DollarSign },
                { id: "Analytics" as const, label: "Analytics", icon: BarChart3 },
              ].map((item) => {
                const Icon = item.icon;
                const active = distSubTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setDistSubTab(item.id)}
                    className={`w-full flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold transition cursor-pointer ${
                      active
                        ? "bg-[#191922] border border-[#a855f7]/50 text-white"
                        : "text-white/60 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    <Icon className="h-4 w-4 text-[#a855f7]" />
                    {item.label}
                  </button>
                );
              })}
            </aside>

            <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-6">
              {distSubTab === "Create" && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!releaseTitle.trim()) return;
                    setSubmittedReleases((prev) => [
                      { title: releaseTitle.trim(), artist: artistName.trim() || "You", stores: selectedStores.length },
                      ...prev,
                    ]);
                    setReleaseTitle("");
                    setDistSubTab("Releases");
                  }}
                  className="space-y-5 max-w-xl"
                >
                  <div>
                    <h2 className="text-lg font-bold text-white">Create Free Global Release</h2>
                    <p className="text-xs text-white/55 mt-1">
                      Distribute to Spotify, Apple Music, TikTok, and YouTube Music — keep 100% of your royalties free.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      value={releaseTitle}
                      onChange={(e) => setReleaseTitle(e.target.value)}
                      placeholder="Release Title"
                      className="rounded-xl border border-white/10 bg-[#0b0b0f] px-3.5 py-2.5 text-xs text-white placeholder:text-white/35 focus:border-[#a855f7] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={artistName}
                      onChange={(e) => setArtistName(e.target.value)}
                      placeholder="Primary Artist Name"
                      className="rounded-xl border border-white/10 bg-[#0b0b0f] px-3.5 py-2.5 text-xs text-white placeholder:text-white/35 focus:border-[#a855f7] focus:outline-none"
                    />
                  </div>
                  <div>
                    <div className="text-xs font-semibold text-white/70 mb-2">Stores ({selectedStores.length})</div>
                    <div className="flex flex-wrap gap-2">
                      {STORES.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => toggleStore(s)}
                          className={`rounded-full px-3 py-1 text-xs font-semibold transition cursor-pointer ${
                            selectedStores.includes(s)
                              ? "bg-[#7c3aed] text-white"
                              : "bg-white/5 text-white/50 hover:text-white"
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="rounded-full bg-white px-6 py-2.5 text-xs font-bold text-black hover:bg-white/90 cursor-pointer"
                  >
                    Submit Release Free
                  </button>
                </form>
              )}

              {distSubTab === "Releases" && (
                <div className="space-y-3">
                  <h2 className="text-base font-bold text-white">Your Releases</h2>
                  {submittedReleases.length === 0 ? (
                    <div className="py-12 text-center space-y-3">
                      <p className="text-sm text-white/50">No releases yet.</p>
                      <button
                        type="button"
                        onClick={() => setDistSubTab("Create")}
                        className="rounded-full bg-white px-5 py-2 text-xs font-bold text-black cursor-pointer"
                      >
                        Create Release
                      </button>
                    </div>
                  ) : (
                    submittedReleases.map((r, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0b0b0f] p-4"
                      >
                        <div>
                          <div className="text-sm font-semibold text-white">{r.title}</div>
                          <div className="text-xs text-white/50">
                            {r.artist} · {r.stores} stores
                          </div>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Queued
                        </span>
                      </div>
                    ))
                  )}
                </div>
              )}

              {distSubTab === "Artwork" && (
                <div className="py-14 text-center space-y-3">
                  <ImageIcon className="h-8 w-8 text-white/30 mx-auto" />
                  <div className="text-sm font-bold text-white">No Artworks Yet</div>
                  <p className="text-xs text-white/50">Create a release to generate or upload your cover art.</p>
                  <button
                    type="button"
                    onClick={() => setDistSubTab("Create")}
                    className="rounded-full bg-white px-5 py-2 text-xs font-bold text-black cursor-pointer"
                  >
                    Create Release
                  </button>
                </div>
              )}

              {distSubTab === "Earnings" && (
                <div className="space-y-2">
                  <div className="text-xs text-white/50">Available Balance (100% yours)</div>
                  <div className="text-3xl font-bold text-white">$0.00</div>
                  <p className="text-xs text-white/45">Royalties from distributed tracks appear here with zero YartLab cut.</p>
                </div>
              )}

              {distSubTab === "Analytics" && (
                <div className="space-y-5">
                  <div className="grid grid-cols-3 gap-3">
                    {[
                      { label: "Streams", val: "0" },
                      { label: "Playtime", val: "0" },
                      { label: "Listeners", val: "0" },
                    ].map((stat) => (
                      <div key={stat.label} className="rounded-xl border border-white/[0.08] bg-[#0b0b0f] p-4">
                        <div className="text-xs text-white/50">{stat.label}</div>
                        <div className="mt-1 text-2xl font-bold text-white">{stat.val}</div>
                      </div>
                    ))}
                  </div>
                  <div className="text-xs text-white/45">Publish and distribute tracks from Studio to view live streaming analytics.</div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* FAN REACH / BOOST / PAGES */}
        {(activeTab === "Fan Reach" || activeTab === "Boost" || activeTab === "Pages") && (
          <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-8 text-center space-y-4 max-w-xl mx-auto">
            <Sparkles className="h-8 w-8 text-[#a855f7] mx-auto" />
            <h2 className="text-xl font-bold text-white">{activeTab} — 100% Free on YartLab</h2>
            <p className="text-xs text-white/60 leading-relaxed">
              Promote your releases, send fan updates, and build your artist bio link without any subscription fees.
            </p>
            <div className="flex items-center justify-center gap-3 pt-2">
              <Link
                href="/studio"
                className="rounded-full bg-white px-5 py-2 text-xs font-bold text-black hover:bg-white/90"
              >
                Open Studio
              </Link>
              <Link
                href="/profile"
                className="rounded-full border border-white/15 px-5 py-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                View Profile
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import React, { useState } from "react";
import { Globe2, CheckCircle2, DollarSign, Calendar } from "lucide-react";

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

interface SplitRow {
  id: string;
  role: string;
  share: number;
}

export default function DistributionPage() {
  const [releaseTitle, setReleaseTitle] = useState("Cobalt Sessions EP");
  const [artistName, setArtistName] = useState("Yart Collective");
  const [releaseDate, setReleaseDate] = useState("2027-02-14");
  const [selectedStores, setSelectedStores] = useState<string[]>([...STORES]);
  const [submitted, setSubmitted] = useState(false);

  const [monthlyStreams, setMonthlyStreams] = useState(250000);
  const [splits, setSplits] = useState<SplitRow[]>([
    { id: "1", role: "Lead Artist", share: 60 },
    { id: "2", role: "Producer", share: 30 },
    { id: "3", role: "Mix / Master", share: 10 },
  ]);

  const totalShare = splits.reduce((sum, s) => sum + s.share, 0);
  const estimatedGrossUsd = Math.round(monthlyStreams * 0.0041);

  const toggleStore = (store: string) => {
    setSelectedStores((prev) =>
      prev.includes(store) ? prev.filter((s) => s !== store) : [...prev, store],
    );
  };

  return (
    <div className="bg-white text-[#222529]">
      <section className="border-b border-[#e5e9ee] bg-[#f0f3f5] py-14">
        <div className="mx-auto max-w-[1160px] px-5 sm:px-8 space-y-3">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#3b5bff] border border-[#e2e7ec]">
            <Globe2 className="h-3.5 w-3.5" /> 100% Free Distribution · Keep 100% Earnings
          </span>
          <h1 className="text-[36px] leading-[44px] sm:text-[46px] sm:leading-[54px] font-medium tracking-[-0.025em]">
            Release Everywhere. Zero Subscriptions.
          </h1>
          <p className="max-w-2xl text-[16px] leading-[26px] text-[#5d646e]">
            Plan your global streaming release, configure collaborator splits, and keep 100% of your royalties — no annual membership fees.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-[1160px] px-5 py-12 sm:px-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSubmitted(true);
          }}
          className="lg:col-span-7 rounded-2xl border border-[#e2e7ec] bg-white p-6 sm:p-8 space-y-6"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold">Release Metadata</h2>
            <span className="font-mono text-xs text-[#5d646e]">{selectedStores.length} stores</span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="rel-title" className="block text-xs font-semibold text-[#5d646e] mb-1.5">
                Release Title
              </label>
              <input
                id="rel-title"
                type="text"
                value={releaseTitle}
                onChange={(e) => {
                  setReleaseTitle(e.target.value);
                  setSubmitted(false);
                }}
                className="w-full rounded-xl border border-[#d5dce3] px-3.5 py-2.5 text-sm focus:border-[#3b5bff] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="rel-artist" className="block text-xs font-semibold text-[#5d646e] mb-1.5">
                Primary Artist
              </label>
              <input
                id="rel-artist"
                type="text"
                value={artistName}
                onChange={(e) => {
                  setArtistName(e.target.value);
                  setSubmitted(false);
                }}
                className="w-full rounded-xl border border-[#d5dce3] px-3.5 py-2.5 text-sm focus:border-[#3b5bff] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="rel-date" className="block text-xs font-semibold text-[#5d646e] mb-1.5">
              Release Date
            </label>
            <div className="relative max-w-xs">
              <Calendar className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5d646e]" />
              <input
                id="rel-date"
                type="date"
                value={releaseDate}
                onChange={(e) => {
                  setReleaseDate(e.target.value);
                  setSubmitted(false);
                }}
                className="w-full rounded-xl border border-[#d5dce3] pl-10 pr-3.5 py-2.5 text-sm focus:border-[#3b5bff] focus:outline-none"
              />
            </div>
          </div>

          <div>
            <div className="text-xs font-semibold text-[#5d646e] mb-2.5">Target Streaming Stores</div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {STORES.map((store) => {
                const active = selectedStores.includes(store);
                return (
                  <button
                    key={store}
                    type="button"
                    onClick={() => toggleStore(store)}
                    className={`rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer ${
                      active
                        ? "border-[#222529] bg-[#222529] text-white"
                        : "border-[#e2e7ec] bg-white text-[#5d646e] hover:bg-[#f0f3f5]"
                    }`}
                  >
                    {store}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="submit"
            disabled={selectedStores.length === 0}
            className="inline-flex h-11 items-center rounded-full bg-[#222529] px-7 text-sm font-medium text-white hover:bg-[#3a3f46] disabled:opacity-40 cursor-pointer"
          >
            Validate Free Release
          </button>

          {submitted && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900 flex items-start gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">
                  “{releaseTitle}” by {artistName} is validated for {selectedStores.length} stores.
                </div>
                <div className="text-xs text-emerald-700 mt-0.5">
                  Target release: {releaseDate} · $0 distribution fee.
                </div>
              </div>
            </div>
          )}
        </form>

        <div id="royalties" className="lg:col-span-5 rounded-2xl border border-[#e2e7ec] bg-[#f8fafb] p-6 sm:p-8 space-y-6">
          <h2 className="text-xl font-semibold flex items-center gap-2">
            <DollarSign className="h-5 w-5 text-[#3b5bff]" />
            100% Artist Royalty Simulator
          </h2>

          <div className="rounded-xl border border-[#e2e7ec] bg-white p-5">
            <div className="flex items-center justify-between text-xs text-[#5d646e]">
              <span>Monthly Streams</span>
              <span className="font-mono text-sm font-bold text-[#222529]">
                {monthlyStreams.toLocaleString()}
              </span>
            </div>
            <input
              type="range"
              min={10000}
              max={2000000}
              step={10000}
              value={monthlyStreams}
              onChange={(e) => setMonthlyStreams(Number(e.target.value))}
              className="mt-3 w-full accent-[#3b5bff]"
            />
            <div className="mt-4 flex items-baseline justify-between border-t border-[#eef1f5] pt-3">
              <span className="text-xs text-[#5d646e]">Artist Payout (100% kept)</span>
              <span className="font-mono text-2xl font-bold text-[#222529]">
                ${estimatedGrossUsd.toLocaleString()}
              </span>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold uppercase tracking-wider text-[#5d646e]">Collaborator Splits</span>
              <span className={`font-mono font-bold ${totalShare === 100 ? "text-emerald-600" : "text-red-600"}`}>
                Total: {totalShare}%
              </span>
            </div>
            {splits.map((row) => (
              <div key={row.id} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">{row.role}</span>
                  <span className="font-mono text-xs text-[#5d646e]">
                    {row.share}% · ${Math.round((estimatedGrossUsd * row.share) / 100).toLocaleString()}/mo
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={row.share}
                  onChange={(e) =>
                    setSplits((prev) =>
                      prev.map((s) => (s.id === row.id ? { ...s, share: Number(e.target.value) } : s)),
                    )
                  }
                  className="w-full accent-[#222529]"
                />
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

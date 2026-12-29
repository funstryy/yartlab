"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Users, Plus, Radio, ArrowRight, GitBranch, Copy, Check } from "lucide-react";
import {
  INITIAL_BAND_ROOMS,
  loadBandRooms,
  saveBandRoom,
  type BandRoom,
} from "@/lib/projects-store";

export default function CollabPage() {
  const [rooms, setRooms] = useState<BandRoom[]>(INITIAL_BAND_ROOMS);
  const [joinCode, setJoinCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newGenre, setNewGenre] = useState("Hip-Hop");
  const [newBpm, setNewBpm] = useState(120);
  const [creating, setCreating] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      setRooms(loadBandRooms());
    });
    return () => window.cancelAnimationFrame(raf);
  }, []);

  const handleCreateRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newName.trim();
    if (!title) return;
    const code = `YART-${Math.floor(1000 + Math.random() * 9000)}`;
    const room: BandRoom = {
      id: `band-${code.toLowerCase()}`,
      name: title,
      collabCode: code,
      genre: newGenre,
      bpm: newBpm,
      description: "Live YartLab collaboration room with real-time cross-tab sync and revision history.",
      members: [
        { id: `m-${code}`, name: "You", handle: "@yart_creator", role: "Owner", color: "#3b5bff", online: true },
      ],
      revisionCount: 1,
      lastActive: "Active now",
      openToJoin: true,
    };
    const next = saveBandRoom(room);
    setRooms(next);
    setNewName("");
    setCreating(false);
  };

  const copyCode = (code: string) => {
    if (typeof window !== "undefined" && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(`${window.location.origin}/studio?collab=${code}`);
    }
    setCopiedId(code);
    window.setTimeout(() => setCopiedId(null), 1800);
  };

  return (
    <div className="min-h-[calc(100vh-56px)] bg-[#08080a] text-white">
      <section className="border-b border-white/[0.08] bg-[#0e0e13] py-14">
        <div className="mx-auto max-w-[1160px] px-5 sm:px-8 flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#121218] px-3 py-1 text-xs font-semibold text-[#a855f7] border border-white/[0.08]">
              <Users className="h-3.5 w-3.5" /> Free Unlimited Collaborations &amp; Bands
            </span>
            <h1 className="text-[36px] leading-[44px] sm:text-[46px] sm:leading-[54px] font-medium tracking-[-0.025em]">
              Collaborate live. Track every revision.
            </h1>
            <p className="text-[16px] leading-[26px] text-white/60">
              Spin up a Band room, invite musicians with a room code, drop stems onto the shared timeline, leave bar-pinned notes, and roll back any revision — 100% free.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setCreating((c) => !c)}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-[#222529] px-6 text-sm font-medium text-white hover:bg-[#3a3f46] cursor-pointer"
            >
              <Plus className="h-4 w-4" /> Create Band Room
            </button>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-[1160px] px-5 py-10 sm:px-8 space-y-8">
        {/* Join by room code */}
        <div className="rounded-2xl border border-white/[0.08] bg-[#f8fafb] p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm font-semibold text-white">Join an Active Collab Session</div>
            <p className="text-xs text-white/60">
              Enter a room code (e.g. <span className="font-mono font-semibold text-white">YART-4920</span>) or open the same room in two tabs to test live sync.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              placeholder="YART-4920"
              className="w-40 rounded-full border border-white/[0.12] bg-[#121218] px-4 py-2 font-mono text-xs uppercase text-white focus:border-[#a855f7] focus:outline-none"
            />
            <Link
              href={`/studio?collab=${encodeURIComponent(joinCode.trim().toUpperCase() || "YART-4920")}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#7c3aed] px-5 text-xs font-semibold text-white hover:bg-[#2947e6]"
            >
              Join Studio <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>

        {/* Create Band Form */}
        {creating && (
          <form
            onSubmit={handleCreateRoom}
            className="rounded-2xl border border-[#a855f7]/35 bg-[#f8faff] p-6 grid grid-cols-1 gap-4 sm:grid-cols-4 items-end"
          >
            <div className="sm:col-span-2">
              <label htmlFor="band-name" className="block text-xs font-semibold text-white/60 mb-1.5">
                Band / Session Name
              </label>
              <input
                id="band-name"
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Late Night Synth Crew"
                className="w-full rounded-xl border border-white/[0.12] bg-[#121218] px-3.5 py-2 text-sm focus:border-[#a855f7] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="band-genre" className="block text-xs font-semibold text-white/60 mb-1.5">
                Genre / BPM
              </label>
              <div className="flex gap-2">
                <input
                  id="band-genre"
                  type="text"
                  value={newGenre}
                  onChange={(e) => setNewGenre(e.target.value)}
                  className="w-full rounded-xl border border-white/[0.12] bg-[#121218] px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  min={70}
                  max={180}
                  value={newBpm}
                  onChange={(e) => setNewBpm(Number(e.target.value))}
                  aria-label="Room BPM"
                  className="w-20 rounded-xl border border-white/[0.12] bg-[#121218] px-2.5 py-2 font-mono text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              className="h-10 rounded-full bg-[#222529] px-5 text-sm font-medium text-white hover:bg-[#3a3f46] cursor-pointer"
            >
              Create Room
            </button>
          </form>
        )}

        {/* Active Band Rooms Grid */}
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {rooms.map((room) => (
            <div
              key={room.id}
              className="rounded-2xl border border-white/[0.08] bg-[#121218] p-6 flex flex-col justify-between space-y-5 hover:border-[#a855f7]/50 transition"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    <Radio className="h-3 w-3" /> {room.lastActive}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyCode(room.collabCode)}
                    className="inline-flex items-center gap-1 font-mono text-xs text-white/60 hover:text-white cursor-pointer"
                    title="Copy invite link"
                  >
                    {copiedId === room.collabCode ? (
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {room.collabCode}
                  </button>
                </div>

                <div>
                  <h2 className="text-lg font-semibold text-white">{room.name}</h2>
                  <div className="text-xs text-white/60 mt-0.5">
                    {room.genre} · <span className="font-mono">{room.bpm} BPM</span>
                  </div>
                </div>

                <p className="text-sm text-white/60 leading-relaxed">{room.description}</p>
              </div>

              <div className="space-y-4 pt-3 border-t border-[#eef1f5]">
                <div className="flex items-center justify-between text-xs text-white/60">
                  <div className="flex -space-x-2">
                    {room.members.map((m) => (
                      <span
                        key={m.id}
                        style={{ backgroundColor: m.color }}
                        title={`${m.name} (${m.role})`}
                        className="flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-[10px] font-bold text-white uppercase"
                      >
                        {m.name.slice(0, 1)}
                      </span>
                    ))}
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono">
                    <GitBranch className="h-3.5 w-3.5" /> {room.revisionCount} revisions
                  </span>
                </div>

                <Link
                  href={`/studio?collab=${encodeURIComponent(room.collabCode)}&bpm=${room.bpm}`}
                  className="w-full inline-flex h-10 items-center justify-center gap-2 rounded-full bg-[#222529] text-xs font-semibold text-white hover:bg-[#3a3f46]"
                >
                  Open Collab in Studio <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

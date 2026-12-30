/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  X,
  Link2,
  Loader2,
  Sparkles,
  LogIn,
  Music2,
  CheckCircle2,
  LogOut,
  ChevronDown,
  ChevronRight,
  Lock,
  Globe,
  RefreshCw,
} from "lucide-react";
import { DEFAULT_FX, type DawTrack, type TrackKind } from "@/lib/projects-store";
import {
  DEFAULT_AUTOPITCH,
  parseBandLabPresetInput,
  getAllFxPlugins,
  createModuleInstance,
  type FxModuleInstance,
} from "@/lib/plugins-and-presets";

interface BandLabSongSummary {
  id: string;
  name: string;
  revisionId?: string;
  picture?: string;
  modifiedOn?: string;
  isPublic?: boolean;
}

interface ExtractedBandLabRegion {
  id?: string;
  sampleId?: string;
  name: string;
  audioUrl?: string;
  startSec: number;
  endSec: number;
  startBar: number;
  lengthBars: number;
  sampleOffsetSec: number;
  loopLengthSec?: number;
  gainDb: number;
  pitchShift: number;
  playbackRate: number;
  fadeInSec: number;
  fadeOutSec: number;
}

interface ExtractedBandLabTrack {
  name: string;
  kind: TrackKind;
  color?: string;
  volume: number;
  pan: number;
  muted: boolean;
  solo: boolean;
  audioUrl?: string;
  startBar: number;
  lengthBars: number;
  gainDb?: number;
  fadeInSec?: number;
  fadeOutSec?: number;
  regions?: ExtractedBandLabRegion[];
  effects: Array<{ slug: string; params: Record<string, number>; bypass?: boolean }>;
}

interface BandLabImportModalProps {
  open: boolean;
  onClose: () => void;
  onImportComplete: (payload: {
    projectName?: string;
    bpm?: number;
    tracks: DawTrack[];
  }) => void;
}

const TRACK_COLORS = ["#a855f7", "#3b82f6", "#14b8a6", "#f59e0b", "#ec4899", "#10b981"];
const SESSION_TOKEN_KEY = "yartlab_bandlab_session_token";
const SESSION_USER_KEY = "yartlab_bandlab_username";

const BANDLAB_SLUG_TO_YART: Record<string, string> = {
  expGate: "noise-gate",
  noiseGate: "noise-gate",
  compressor: "yart-1176",
  fbkCompressor: "yart-1176",
  digicomp: "yart-1176",
  tecLabBa2a: "yart-1176",
  deEsser: "de-esser",
  threeBandEq: "eq3-m",
  eq3m: "eq3-m",
  bossGE7: "graphic-eq",
  graphicEq: "graphic-eq",
  simpleStudioReverb: "studio-reverb",
  reverbHybrid: "studio-reverb",
  studioReverb: "studio-reverb",
  spaceMaker: "studio-reverb",
  tapeDelay: "tape-delay",
  dDelay: "tape-delay",
  pingPongDelay: "ping-pong-delay",
  chorus: "chorus-ensemble",
  chorusEnsemble: "chorus-ensemble",
  dimensionB: "chorus-ensemble",
  phaser: "phaser",
  flanger: "flanger",
  tapeSaturator: "tape-saturator",
  blDriver: "ys-driver",
};

function mapBandLabEffectsToChain(
  effects: Array<{ slug: string; params: Record<string, number>; bypass?: boolean }>,
  prefix: string,
): FxModuleInstance[] {
  if (!effects || effects.length === 0) return [];
  const allPl = getAllFxPlugins();
  const mapped: FxModuleInstance[] = [];

  effects.forEach((fx, idx) => {
    const directId = BANDLAB_SLUG_TO_YART[fx.slug];
    let def = directId ? allPl.find((p) => p.id === directId) : undefined;
    if (!def) {
      const parsed = parseBandLabPresetInput(fx.slug);
      const pid = parsed?.preset.modules[0]?.pluginId;
      if (pid) def = allPl.find((p) => p.id === pid);
    }
    if (def) {
      mapped.push({
        ...createModuleInstance(def, `${prefix}-fx-${idx}`),
        enabled: !fx.bypass,
      });
    }
  });

  return mapped;
}

export function BandLabImportModal({ open, onClose, onImportComplete }: BandLabImportModalProps) {
  const [blUsername, setBlUsername] = useState("");
  const [blPassword, setBlPassword] = useState("");
  const [connectedUser, setConnectedUser] = useState<string | null>(null);
  const [accessToken, setAccessToken] = useState<string>("");
  const [songs, setSongs] = useState<BandLabSongSummary[]>([]);
  const [loadingSongs, setLoadingSongs] = useState(false);
  const [loginBusy, setLoginBusy] = useState(false);
  const [importingId, setImportingId] = useState<string | null>(null);
  const [projectUrl, setProjectUrl] = useState("");
  const [showTokenFallback, setShowTokenFallback] = useState(false);
  const [manualToken, setManualToken] = useState("");
  const [status, setStatus] = useState<{ kind: "info" | "warn" | "error"; text: string } | null>(null);
  const idCounter = useRef(1);

  const loadLibraryWithToken = async (token: string) => {
    setLoadingSongs(true);
    setStatus(null);
    try {
      const resp = await fetch("/api/bandlab-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "list", bandlabToken: token }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        accessToken?: string;
        username?: string;
        songs?: BandLabSongSummary[];
      };
      if (!resp.ok || !data.ok) {
        setStatus({ kind: "error", text: data.error || "BandLab session expired. Sign in again." });
        return;
      }
      const nextTok = data.accessToken || token;
      setAccessToken(nextTok);
      setConnectedUser(data.username || "BandLab Account");
      setSongs(data.songs ?? []);
      try {
        window.sessionStorage.setItem(SESSION_TOKEN_KEY, nextTok);
        if (data.username) window.sessionStorage.setItem(SESSION_USER_KEY, data.username);
      } catch {
        // ignore
      }
    } catch {
      setStatus({ kind: "error", text: "Could not load your BandLab library." });
    } finally {
      setLoadingSongs(false);
    }
  };

  useEffect(() => {
    if (!open || typeof window === "undefined") return;
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const cachedTok = window.sessionStorage.getItem(SESSION_TOKEN_KEY);
        const cachedUser = window.sessionStorage.getItem(SESSION_USER_KEY);
        if (cachedTok) {
          setAccessToken(cachedTok);
          setConnectedUser(cachedUser || "BandLab Account");
          void loadLibraryWithToken(cachedTok);
        }
      } catch {
        // ignore
      }
    });
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const handleBandLabLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blUsername.trim() || !blPassword) return;
    setLoginBusy(true);
    setStatus({ kind: "info", text: "Connecting to your BandLab account & loading your projects…" });
    try {
      const resp = await fetch("/api/bandlab-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "login",
          username: blUsername.trim(),
          password: blPassword,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        accessToken?: string;
        username?: string;
        songs?: BandLabSongSummary[];
      };
      if (!resp.ok || !data.ok || !data.accessToken) {
        setStatus({
          kind: "error",
          text:
            data.error ||
            "Could not sign in to BandLab. If you use Google/Apple login on BandLab, use the Session Token option below.",
        });
        return;
      }
      setAccessToken(data.accessToken);
      setConnectedUser(data.username || blUsername.trim());
      setSongs(data.songs ?? []);
      setBlPassword("");
      setStatus(null);
      try {
        window.sessionStorage.setItem(SESSION_TOKEN_KEY, data.accessToken);
        window.sessionStorage.setItem(SESSION_USER_KEY, data.username || blUsername.trim());
      } catch {
        // ignore
      }
    } catch {
      setStatus({ kind: "error", text: "Network error while signing in to BandLab." });
    } finally {
      setLoginBusy(false);
    }
  };

  const handleDisconnect = () => {
    setAccessToken("");
    setConnectedUser(null);
    setSongs([]);
    setStatus(null);
    try {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
      window.sessionStorage.removeItem(SESSION_USER_KEY);
    } catch {
      // ignore
    }
  };

  const reconstructAndFinish = async (params: {
    url?: string;
    songId?: string;
    revisionId?: string;
    fallbackName?: string;
    keyId: string;
  }) => {
    setImportingId(params.keyId);
    setStatus({
      kind: "info",
      text: `Reconstructing "${params.fallbackName || "BandLab Project"}" — pulling tracks, vocals, beat & FX…`,
    });
    try {
      const resp = await fetch("/api/bandlab-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "import",
          mode: "project",
          url: params.url,
          songId: params.songId,
          revisionId: params.revisionId,
          bandlabToken: accessToken || undefined,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        error?: string;
        title?: string;
        author?: string;
        bpm?: number;
        audioUrl?: string | null;
        tracks?: ExtractedBandLabTrack[];
        isPrivate?: boolean;
      };
      if (!resp.ok || !data.ok) {
        setStatus({ kind: "error", text: data.error || "Could not reconstruct that BandLab project." });
        return;
      }

      const importedTitle = data.title || params.fallbackName || "BandLab Project";
      const importedBpm = data.bpm ?? 120;
      const tokenSuffix = accessToken ? `&token=${encodeURIComponent(accessToken)}` : "";
      const proxiedMixdown = data.audioUrl
        ? `/api/bandlab-import?audio=${encodeURIComponent(data.audioUrl)}${tokenSuffix}`
        : undefined;

      const toProxy = (rawUrl?: string) =>
        rawUrl ? `/api/bandlab-import?audio=${encodeURIComponent(rawUrl)}${tokenSuffix}` : undefined;
      const toSampleProxy = (sampleId?: string) =>
        sampleId ? `/api/bandlab-import?sampleId=${encodeURIComponent(sampleId)}${tokenSuffix}` : undefined;

      let builtTracks: DawTrack[] = [];
      if (Array.isArray(data.tracks) && data.tracks.length > 0) {
        const anyTrackHasRealStem = data.tracks.some(
          (t) =>
            Boolean(t.audioUrl) ||
            (Array.isArray(t.regions) && t.regions.some((r) => Boolean(r.audioUrl || r.sampleId))),
        );
        builtTracks = data.tracks.map((tr, idx) => {
          const fallbackStem = tr.audioUrl
            ? toProxy(tr.audioUrl)
            : !anyTrackHasRealStem && idx === 0
              ? proxiedMixdown
              : undefined;
          const fxChain = mapBandLabEffectsToChain(tr.effects, `bl-${idCounter.current}`);
          const regions = Array.isArray(tr.regions) ? tr.regions : [];

          const clips =
            regions.length > 0
              ? regions.map((reg, rIdx) => ({
                  id: `imp-clip-${idCounter.current++}-${rIdx}`,
                  name: reg.name || tr.name || importedTitle,
                  startBar: reg.startBar ?? 0,
                  lengthBars: reg.lengthBars ?? 4,
                  audioUrl: toProxy(reg.audioUrl) ?? toSampleProxy(reg.sampleId) ?? fallbackStem,
                  sampleOffsetSec: reg.sampleOffsetSec ?? 0,
                  loopLengthSec: reg.loopLengthSec,
                  gainDb: reg.gainDb ?? 0,
                  pitchShift: reg.pitchShift ?? 0,
                  playbackRate: reg.playbackRate ?? 1,
                  fadeInSec: reg.fadeInSec ?? 0,
                  fadeOutSec: reg.fadeOutSec ?? 0,
                }))
              : fallbackStem
                ? [
                    {
                      id: `imp-clip-${idCounter.current++}`,
                      name: tr.name || importedTitle,
                      startBar: tr.startBar ?? 0,
                      lengthBars: tr.lengthBars ?? 8,
                      audioUrl: fallbackStem,
                      gainDb: tr.gainDb ?? 0,
                      fadeInSec: tr.fadeInSec ?? 0,
                      fadeOutSec: tr.fadeOutSec ?? 0,
                    },
                  ]
                : [];

          const primaryAudio = clips.find((c) => Boolean(c.audioUrl))?.audioUrl ?? fallbackStem;

          return {
            id: `imp-bl-${idCounter.current++}-${idx}`,
            name: tr.name || `Track ${idx + 1}`,
            kind: primaryAudio ? "audio" : tr.kind || "audio",
            color: tr.color || TRACK_COLORS[idx % TRACK_COLORS.length],
            volume: tr.volume ?? 0.85,
            pan: tr.pan ?? 0,
            muted: Boolean(tr.muted),
            solo: Boolean(tr.solo),
            fx: { ...DEFAULT_FX },
            fxChain,
            autoPitch: { ...DEFAULT_AUTOPITCH },
            audioUrl: primaryAudio,
            audioDataUrl: primaryAudio,
            addedBy: data.author || "@bandlab",
            clips,
          };
        });
      }

      if (builtTracks.length === 0 && proxiedMixdown) {
        builtTracks = [
          {
            id: `imp-bl-${idCounter.current++}`,
            name: importedTitle,
            kind: "audio",
            color: "#a855f7",
            volume: 0.85,
            pan: 0,
            muted: false,
            solo: false,
            fx: { ...DEFAULT_FX },
            fxChain: [],
            autoPitch: { ...DEFAULT_AUTOPITCH },
            audioUrl: proxiedMixdown,
            audioDataUrl: proxiedMixdown,
            addedBy: data.author || "@bandlab",
            clips: [{ id: `imp-clip-${idCounter.current++}`, name: importedTitle, startBar: 0, lengthBars: 8 }],
          },
          {
            id: `imp-bl-vox-${idCounter.current++}`,
            name: "Voice/Audio",
            kind: "audio",
            color: "#3b82f6",
            volume: 0.85,
            pan: 0,
            muted: false,
            solo: false,
            fx: { ...DEFAULT_FX },
            fxChain: [],
            autoPitch: { ...DEFAULT_AUTOPITCH },
            addedBy: "@you",
            clips: [],
          },
        ];
      }

      if (builtTracks.length === 0) {
        setStatus({
          kind: "warn",
          text: accessToken
            ? "BandLab returned no audio tracks for this revision. Try selecting the song directly from your connected BandLab Library above."
            : "Connect your BandLab account above first so YartLab can automatically pull all private & multi-track projects!",
        });
        return;
      }

      onImportComplete({
        projectName: importedTitle,
        bpm: importedBpm,
        tracks: builtTracks,
      });
      setProjectUrl("");
      setStatus(null);
      onClose();
    } catch {
      setStatus({ kind: "error", text: "Network error while reconstructing project." });
    } finally {
      setImportingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-xl rounded-2xl border border-[#322059] bg-gradient-to-b from-[#170c30] to-[#0b0616] p-5 text-white shadow-2xl max-h-[90vh] overflow-y-auto space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#c084fc]" />
              Auto-Import from BandLab
            </h2>
            <p className="mt-0.5 text-xs text-[#b6a6d9]">
              Link your BandLab account once — YartLab lists all your projects and reconstructs tracks, audio &amp; FX automatically in 1 click.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="rounded-lg p-1 text-[#9b89c4] hover:bg-[#241645] hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* CONNECTED BANDLAB LIBRARY OR AUTO-CONNECT FORM */}
        {connectedUser && accessToken ? (
          <div className="rounded-xl border border-emerald-500/35 bg-[#110a24] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span className="font-semibold text-white">Connected to BandLab as @{connectedUser}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void loadLibraryWithToken(accessToken)}
                  className="inline-flex items-center gap-1 rounded-full border border-white/15 px-2.5 py-1 text-[11px] text-white/80 hover:text-white cursor-pointer"
                >
                  <RefreshCw className={`h-3 w-3 ${loadingSongs ? "animate-spin" : ""}`} /> Refresh
                </button>
                <button
                  type="button"
                  onClick={handleDisconnect}
                  className="inline-flex items-center gap-1 rounded-full border border-rose-500/30 px-2.5 py-1 text-[11px] text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                >
                  <LogOut className="h-3 w-3" /> Unlink
                </button>
              </div>
            </div>

            {loadingSongs ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-white/60">
                <Loader2 className="h-4 w-4 animate-spin text-[#a855f7]" /> Loading your BandLab projects…
              </div>
            ) : songs.length === 0 ? (
              <div className="py-4 text-center text-xs text-white/55">
                No songs returned automatically — paste any BandLab project link below to reconstruct it!
              </div>
            ) : (
              <div className="max-h-60 overflow-y-auto divide-y divide-white/10 pr-1">
                {songs.map((song) => {
                  const busy = importingId === song.id;
                  return (
                    <div key={song.id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        {song.picture ? (
                          <img src={song.picture} alt={song.name} className="h-10 w-10 rounded-lg object-cover shrink-0 border border-white/10" />
                        ) : (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#241645] text-[#c084fc]">
                            <Music2 className="h-4 w-4" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-semibold text-white">{song.name}</span>
                            {song.isPublic ? (
                              <Globe className="h-3 w-3 text-emerald-400 shrink-0" />
                            ) : (
                              <Lock className="h-3 w-3 text-white/40 shrink-0" />
                            )}
                          </div>
                          {song.modifiedOn && (
                            <div className="text-[10px] text-white/45">
                              Updated {new Date(song.modifiedOn).toLocaleDateString()}
                            </div>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={Boolean(importingId)}
                        onClick={() =>
                          void reconstructAndFinish({
                            songId: song.id,
                            revisionId: song.revisionId,
                            fallbackName: song.name,
                            keyId: song.id,
                          })
                        }
                        className="inline-flex h-8 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] px-3.5 text-[11px] font-semibold text-white hover:brightness-110 disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : "Import"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleBandLabLogin} className="rounded-xl border border-[#3a2663] bg-[#120926] p-4 space-y-3">
            <div className="text-xs font-semibold text-[#e9d5ff] flex items-center gap-1.5">
              <LogIn className="h-3.5 w-3.5 text-[#a855f7]" />
              Link your BandLab account (auto-imports all your projects)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={blUsername}
                onChange={(e) => setBlUsername(e.target.value)}
                placeholder="BandLab email or username"
                className="h-9 rounded-lg border border-[#322059] bg-[#0a0614] px-3 text-xs text-white placeholder:text-[#7a68a6] focus:border-[#a855f7] focus:outline-none"
              />
              <input
                type="password"
                required
                value={blPassword}
                onChange={(e) => setBlPassword(e.target.value)}
                placeholder="BandLab password"
                className="h-9 rounded-lg border border-[#322059] bg-[#0a0614] px-3 text-xs text-white placeholder:text-[#7a68a6] focus:border-[#a855f7] focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] text-white/45">
                Password is never stored — used once to fetch your BandLab projects.
              </span>
              <button
                type="submit"
                disabled={loginBusy || !blUsername.trim() || !blPassword}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#7c3aed] to-[#a855f7] px-4 text-xs font-semibold text-white hover:brightness-110 disabled:opacity-45 cursor-pointer shrink-0"
              >
                {loginBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Connect BandLab"}
              </button>
            </div>
          </form>
        )}

        {/* PASTE ANY BANDLAB LINK DIRECTLY */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!projectUrl.trim()) return;
            void reconstructAndFinish({ url: projectUrl.trim(), keyId: "url" });
          }}
          className="rounded-xl border border-white/10 bg-[#100920] p-3.5 space-y-2"
        >
          <label className="flex items-center gap-1.5 text-xs font-semibold text-[#d8b4fe]">
            <Link2 className="h-3.5 w-3.5 text-[#a855f7]" />
            Or paste a BandLab Project / Track Link
          </label>
          <div className="flex items-center gap-2">
            <input
              type="url"
              value={projectUrl}
              onChange={(e) => setProjectUrl(e.target.value)}
              placeholder="https://www.bandlab.com/track/...?revId=..."
              className="flex-1 h-9 rounded-lg border border-[#322059] bg-[#0a0614] px-3 text-xs text-white placeholder:text-[#7a68a6] focus:border-[#a855f7] focus:outline-none"
            />
            <button
              type="submit"
              disabled={Boolean(importingId) || !projectUrl.trim()}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-white/10 border border-white/15 px-3.5 text-xs font-semibold text-white hover:bg-[#7c3aed] disabled:opacity-45 cursor-pointer shrink-0"
            >
              {importingId === "url" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Reconstruct"}
            </button>
          </div>
        </form>

        {/* OPTIONAL GOOGLE-LOGIN BANDLAB TOKEN FALLBACK */}
        {!connectedUser && (
          <div className="border-t border-white/10 pt-2">
            <button
              type="button"
              onClick={() => setShowTokenFallback((v) => !v)}
              className="flex items-center gap-1.5 text-[11px] font-medium text-[#9b89c4] hover:text-white cursor-pointer"
            >
              {showTokenFallback ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
              Signed in to BandLab with Google/Apple? Connect with Session Token instead
            </button>
            {showTokenFallback && (
              <div className="mt-2.5 flex items-center gap-2">
                <input
                  type="password"
                  value={manualToken}
                  onChange={(e) => setManualToken(e.target.value)}
                  placeholder="Paste BandLab refreshToken or Bearer eyJ..."
                  className="flex-1 h-9 rounded-lg border border-[#322059] bg-[#0a0614] px-3 text-xs text-white placeholder:text-[#7a68a6] focus:border-[#a855f7] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!manualToken.trim() || loadingSongs}
                  onClick={() => void loadLibraryWithToken(manualToken.trim())}
                  className="h-9 rounded-lg bg-[#7c3aed] px-3.5 text-xs font-semibold text-white hover:bg-[#6d28d9] disabled:opacity-45 cursor-pointer"
                >
                  Connect
                </button>
              </div>
            )}
          </div>
        )}

        {status && (
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
              status.kind === "error"
                ? "border-rose-500/40 bg-rose-950/40 text-rose-200"
                : status.kind === "warn"
                  ? "border-amber-500/40 bg-amber-950/35 text-amber-200"
                  : "border-purple-500/40 bg-purple-950/40 text-purple-200"
            }`}
          >
            {status.text}
          </div>
        )}
      </div>
    </div>
  );
}

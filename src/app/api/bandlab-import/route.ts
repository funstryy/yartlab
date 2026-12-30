import { NextRequest, NextResponse } from "next/server";

const ALLOWED_HOSTS = new Set([
  "bandlab.com",
  "www.bandlab.com",
  "m.bandlab.com",
  "bnd.lc",
  "static.bandlab.com",
  "cdn.bandlab.com",
  "bandlabimages.azureedge.net",
  "bl-prod-images.azureedge.net",
  "bl-prod-samples.azureedge.net",
  "bandlab-samples.azureedge.net",
]);

function isAllowedBandLabUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const host = parsed.hostname.toLowerCase();
    if (
      ALLOWED_HOSTS.has(host) ||
      host.endsWith(".bandlab.com") ||
      host.endsWith(".azureedge.net") ||
      host.endsWith(".blob.core.windows.net") ||
      host.endsWith(".cloudfront.net") ||
      host.endsWith(".amazonaws.com")
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

function extractMeta(html: string, prop: string): string | undefined {
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']+)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${prop}["']`, "i"),
  ];
  for (const re of patterns) {
    const m = html.match(re);
    if (m?.[1]) return decodeEntities(m[1]);
  }
  return undefined;
}

function extractAllUuids(str: string): string[] {
  const matches = str.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi);
  return matches ? Array.from(new Set(matches)) : [];
}

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

/**
 * Exchange a BandLab OAuth refreshToken (from bandlab.com cookies) for a 24h access JWT,
 * or return the token directly if the user pasted a Bearer JWT (eyJ...).
 */
async function resolveBandLabBearer(rawToken?: string): Promise<string | null> {
  if (!rawToken) return null;
  const cleaned = rawToken.trim().replace(/^Bearer\s+/i, "").trim();
  if (!cleaned) return null;

  if (cleaned.startsWith("eyJ") && cleaned.split(".").length === 3) {
    return cleaned;
  }

  try {
    const form = new URLSearchParams({
      grant_type: "refresh_token",
      client_id: "bandlab_web",
      refresh_token: cleaned,
    });
    const res = await fetch("https://accounts.bandlab.com/oauth/connect/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
        "User-Agent": UA,
      },
      body: form.toString(),
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const json = (await res.json()) as { access_token?: string };
      if (json.access_token) return json.access_token;
    }
  } catch {
    // fall through
  }

  try {
    const legacyRes = await fetch("https://www.bandlab.com/api/v1.3/authorizations", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", "User-Agent": UA },
      body: JSON.stringify({ provider: "Token", refreshToken: cleaned }),
      signal: AbortSignal.timeout(5500),
    });
    if (legacyRes.ok) {
      const json = (await legacyRes.json()) as { accessToken?: string; access_token?: string };
      if (json.accessToken || json.access_token) return (json.accessToken ?? json.access_token)!;
    }
  } catch {
    // fall back
  }

  return cleaned;
}

async function loginToBandLab(
  username: string,
  password: string,
): Promise<{ accessToken?: string; error?: string }> {
  // Try BandLab v1.3 POST /authorizations with provider: "Password"
  try {
    const res = await fetch("https://www.bandlab.com/api/v1.3/authorizations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": UA,
        Origin: "https://www.bandlab.com",
        Referer: "https://www.bandlab.com/login",
      },
      body: JSON.stringify({
        provider: "Password",
        username: username.trim(),
        password,
      }),
      signal: AbortSignal.timeout(8000),
    });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      // non-json
    }

    // BandLab returns HTTP 201 Created with { accessToken }, { key }, { token }, or a JWT in body/cookies
    const nested = (json.data ?? json.authorization ?? json.result) as Record<string, unknown> | undefined;
    let token =
      (typeof json.accessToken === "string" && json.accessToken) ||
      (typeof json.access_token === "string" && json.access_token) ||
      (typeof json.key === "string" && json.key) ||
      (typeof json.sessionKey === "string" && json.sessionKey) ||
      (typeof json.token === "string" && json.token) ||
      (typeof json.jwt === "string" && json.jwt) ||
      (typeof nested?.accessToken === "string" && nested.accessToken) ||
      (typeof nested?.key === "string" && nested.key) ||
      undefined;

    // Fallback: scan response body for any JWT (eyJ...)
    if (!token && res.ok) {
      const jwtMatch = text.match(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/);
      if (jwtMatch?.[0]) token = jwtMatch[0];
    }

    // Fallback: check Set-Cookie for refreshToken / accessToken
    if (!token && res.ok) {
      const setCookie = res.headers.get("set-cookie") ?? "";
      const cookieTok =
        setCookie.match(/(?:access_token|accessToken|bl_token)=([^;]+)/i)?.[1] ||
        setCookie.match(/refreshToken=([^;]+)/i)?.[1];
      if (cookieTok) {
        const resolved = await resolveBandLabBearer(decodeURIComponent(cookieTok));
        if (resolved) token = resolved;
      }
    }

    // Fallback: if response has refreshToken in JSON, exchange it via OAuth!
    if (!token && res.ok) {
      const refreshTok =
        (typeof json.refreshToken === "string" && json.refreshToken) ||
        (typeof json.refresh_token === "string" && json.refresh_token);
      if (refreshTok) {
        const resolved = await resolveBandLabBearer(refreshTok);
        if (resolved) token = resolved;
      }
    }

    if (res.ok && token) {
      return { accessToken: token };
    }
    const errMsg =
      (json.error_description as string | undefined) ||
      (json.message as string | undefined) ||
      (json.error as string | undefined) ||
      `BandLab login returned ${res.status} (keys: ${Object.keys(json).join(", ") || "none"})`;
    return { error: errMsg };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not reach BandLab login server." };
  }
}

interface BandLabSongSummary {
  id: string;
  name: string;
  revisionId?: string;
  picture?: string;
  modifiedOn?: string;
  isPublic?: boolean;
}

async function fetchBandLabLibrary(bearer: string): Promise<{
  username?: string;
  songs: BandLabSongSummary[];
  error?: string;
}> {
  const headers = {
    Authorization: `Bearer ${bearer}`,
    Accept: "application/json",
    "User-Agent": UA,
  };

  let userId: string | undefined;
  let username: string | undefined;

  try {
    const meRes = await fetch("https://www.bandlab.com/api/v1.3/me", {
      headers,
      signal: AbortSignal.timeout(6000),
    });
    if (meRes.status === 401 || meRes.status === 403) {
      return { songs: [], error: "BandLab session expired or invalid. Sign in again." };
    }
    if (meRes.ok) {
      const me = (await meRes.json()) as { id?: string; username?: string; name?: string };
      userId = me.id;
      username = me.username || me.name;
    }
  } catch {
    // continue
  }

  const songEndpoints = [
    ...(userId ? [`https://www.bandlab.com/api/v1.3/users/${encodeURIComponent(userId)}/songs?limit=50`] : []),
    "https://www.bandlab.com/api/v1.3/me/songs?limit=50",
    "https://www.bandlab.com/api/v1.3/songs?limit=50",
  ];

  for (const ep of songEndpoints) {
    try {
      const res = await fetch(ep, { headers, signal: AbortSignal.timeout(7000) });
      if (!res.ok) continue;
      const json = (await res.json()) as {
        data?: Array<{
          id?: string;
          name?: string;
          picture?: { url?: string };
          modifiedOn?: string;
          isPublic?: boolean;
          latestRevisionId?: string;
          lastRevisionId?: string;
          lastRevision?: { id?: string };
          revision?: { id?: string };
        }>;
      };
      const rows = Array.isArray(json.data) ? json.data : Array.isArray(json) ? (json as unknown as NonNullable<typeof json.data>) : [];
      if (rows.length > 0) {
        return {
          username,
          songs: rows
            .filter((s) => s?.id)
            .map((s) => ({
              id: String(s.id),
              name: s.name || "Untitled BandLab Song",
              revisionId: s.latestRevisionId || s.lastRevisionId || s.lastRevision?.id || s.revision?.id,
              picture: s.picture?.url,
              modifiedOn: s.modifiedOn,
              isPublic: s.isPublic,
            })),
        };
      }
    } catch {
      // try next endpoint
    }
  }

  return { username, songs: [] };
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
  kind: "audio" | "drums" | "synth" | "bass" | "guitar";
  color?: string;
  order?: number;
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
  regions: ExtractedBandLabRegion[];
  effects: Array<{ slug: string; params: Record<string, number>; bypass?: boolean }>;
}

interface BandLabSample {
  id?: string;
  audioUrl?: string;
  file?: string;
  url?: string;
  streamUrl?: string;
  downloadUrl?: string;
}

interface BandLabRegion {
  id?: string;
  name?: string;
  sampleId?: string;
  startPosition?: number;
  endPosition?: number;
  sampleOffset?: number;
  loopLength?: number;
  playbackRate?: number;
  pitchShift?: number;
  gain?: number;
  fadeIn?: number;
  fadeOut?: number;
}

interface BandLabTrackRaw {
  id?: string;
  name?: string;
  order?: number;
  type?: string;
  colorName?: string;
  volume?: number;
  pan?: number;
  isMuted?: boolean;
  isSolo?: boolean;
  sample?: BandLabSample;
  regions?: BandLabRegion[];
  effects?: Array<{ slug?: string; id?: string; bypass?: boolean; params?: Record<string, number> }>;
  effectChain?: Array<{ slug?: string; id?: string; bypass?: boolean; params?: Record<string, number> }>;
}

interface BandLabRevisionPayload {
  id?: string;
  latestRevisionId?: string;
  lastRevisionId?: string;
  lastRevision?: { id?: string };
  name?: string;
  description?: string;
  bpm?: number;
  metronome?: {
    bpm?: number;
    signature?: { notesCount?: number; noteValue?: number };
  };
  key?: string;
  creator?: { username?: string; name?: string };
  mixdown?: { file?: string; url?: string; audioUrl?: string };
  song?: { name?: string; description?: string; author?: { username?: string; name?: string } };
  tracks?: BandLabTrackRaw[];
  samples?: BandLabSample[];
  revision?: BandLabRevisionPayload;
  track?: { sample?: { audioUrl?: string; file?: string }; name?: string };
}

const BANDLAB_COLOR_MAP: Record<string, string> = {
  red: "#ef4444",
  blue: "#3b82f6",
  violet: "#a855f7",
  purple: "#a855f7",
  pink: "#ec4899",
  green: "#22c55e",
  yellow: "#eab308",
  orange: "#f97316",
  cyan: "#06b6d4",
};

function mapBandLabTrackKind(rawType?: string, name?: string): ExtractedBandLabTrack["kind"] {
  const t = `${rawType ?? ""} ${name ?? ""}`.toLowerCase();
  if (/drum|beat|808|perc|kit/.test(t)) return "drums";
  if (/bass|sub/.test(t)) return "bass";
  if (/guitar|gtr/.test(t)) return "guitar";
  if (/midi|synth|keys|piano|pad|lead|instrument/.test(t)) return "synth";
  return "audio";
}

function parseRevisionTracks(
  data: BandLabRevisionPayload,
  bpm: number,
  extraSampleMap?: Map<string, string>,
): ExtractedBandLabTrack[] {
  const rev = data.revision ?? data;
  const rawTracks = Array.isArray(rev.tracks) ? [...rev.tracks] : [];
  if (rawTracks.length === 0) return [];

  // Preserve BandLab's exact track order
  rawTracks.sort((a, b) => (a.order ?? 999) - (b.order ?? 999));

  const sampleMap = new Map<string, string>();
  if (extraSampleMap) {
    for (const [k, v] of extraSampleMap.entries()) sampleMap.set(k, v);
  }
  if (Array.isArray(rev.samples)) {
    for (const s of rev.samples) {
      const url = s.audioUrl || s.file || s.url || s.streamUrl || s.downloadUrl;
      if (s.id && url) sampleMap.set(s.id, url);
    }
  }

  const beatsPerBar = Math.max(1, rev.metronome?.signature?.notesCount || 4);
  const secondsPerBar = (beatsPerBar * 60) / Math.max(40, bpm || 120);

  return rawTracks.map((tr, idx) => {
    const rawRegions = Array.isArray(tr.regions) ? tr.regions : [];
    const trackFallbackAudio =
      tr.sample?.audioUrl || tr.sample?.file || tr.sample?.url || tr.sample?.streamUrl || tr.sample?.downloadUrl;

    const parsedRegions: ExtractedBandLabRegion[] = rawRegions
      .map((r, rIdx) => {
        const regAudioUrl = (r.sampleId ? sampleMap.get(r.sampleId) : undefined) || trackFallbackAudio;
        const startSec = typeof r.startPosition === "number" && Number.isFinite(r.startPosition)
          ? Math.max(0, r.startPosition)
          : 0;
        const endSec =
          typeof r.endPosition === "number" && Number.isFinite(r.endPosition) && r.endPosition > startSec
            ? r.endPosition
            : startSec + secondsPerBar * 4;
        const startBar = Number((startSec / secondsPerBar).toFixed(4));
        const lengthBars = Number(Math.max(0.0625, (endSec - startSec) / secondsPerBar).toFixed(4));
        const sampleOffsetSec =
          typeof r.sampleOffset === "number" && Number.isFinite(r.sampleOffset)
            ? Math.max(0, r.sampleOffset)
            : 0;
        const gainDb =
          typeof r.gain === "number" && r.gain > 0
            ? Math.max(-24, Math.min(12, Number((20 * Math.log10(r.gain)).toFixed(1))))
            : 0;
        return {
          id: r.id,
          sampleId: r.sampleId,
          name: r.name?.trim() || tr.name?.trim() || `Region ${rIdx + 1}`,
          audioUrl: regAudioUrl,
          startSec,
          endSec,
          startBar,
          lengthBars,
          sampleOffsetSec,
          loopLengthSec:
            typeof r.loopLength === "number" && Number.isFinite(r.loopLength) && r.loopLength > 0
              ? r.loopLength
              : undefined,
          gainDb,
          pitchShift: typeof r.pitchShift === "number" && Number.isFinite(r.pitchShift) ? r.pitchShift : 0,
          playbackRate:
            typeof r.playbackRate === "number" && Number.isFinite(r.playbackRate) && r.playbackRate > 0
              ? r.playbackRate
              : 1,
          fadeInSec: typeof r.fadeIn === "number" && Number.isFinite(r.fadeIn) ? Math.max(0, r.fadeIn) : 0,
          fadeOutSec: typeof r.fadeOut === "number" && Number.isFinite(r.fadeOut) ? Math.max(0, r.fadeOut) : 0,
        };
      })
      .sort((a, b) => a.startBar - b.startBar);

    const firstRegionWithAudio = parsedRegions.find((r) => Boolean(r.audioUrl));
    const primaryRegion = firstRegionWithAudio ?? parsedRegions[0];
    const audioUrl = firstRegionWithAudio?.audioUrl || trackFallbackAudio;

    const rawFx = Array.isArray(tr.effects)
      ? tr.effects
      : Array.isArray(tr.effectChain)
        ? tr.effectChain
        : [];

    const colorHex = tr.colorName ? BANDLAB_COLOR_MAP[tr.colorName.toLowerCase()] : undefined;

    return {
      name: tr.name?.trim() || `Track ${idx + 1}`,
      kind:
        audioUrl || parsedRegions.some((r) => Boolean(r.audioUrl || r.sampleId))
          ? "audio"
          : mapBandLabTrackKind(tr.type, tr.name),
      color: colorHex,
      order: tr.order ?? idx,
      volume: typeof tr.volume === "number" ? Math.max(0, Math.min(1.5, tr.volume)) : 0.85,
      pan: typeof tr.pan === "number" ? Math.max(-1, Math.min(1, tr.pan)) : 0,
      muted: Boolean(tr.isMuted),
      solo: Boolean(tr.isSolo),
      audioUrl,
      startBar: primaryRegion?.startBar ?? 0,
      lengthBars: primaryRegion?.lengthBars ?? 8,
      gainDb: primaryRegion?.gainDb ?? 0,
      fadeInSec: primaryRegion?.fadeInSec ?? 0,
      fadeOutSec: primaryRegion?.fadeOutSec ?? 0,
      regions: parsedRegions,
      effects: rawFx
        .filter((e) => e && (e.slug || e.id))
        .map((e) => ({
          slug: String(e.slug ?? e.id),
          params: e.params ?? {},
          bypass: Boolean(e.bypass),
        })),
    };
  });
}

export async function GET(req: NextRequest) {
  const audioParam = req.nextUrl.searchParams.get("audio");
  const sampleIdParam = req.nextUrl.searchParams.get("sampleId");
  const tokenParam = req.nextUrl.searchParams.get("token");

  const upstreamHeaders: Record<string, string> = { "User-Agent": UA };
  if (tokenParam) {
    upstreamHeaders.Authorization = `Bearer ${tokenParam.replace(/^Bearer\s+/i, "")}`;
  }

  let targetUrl: URL | null = null;
  if (audioParam) {
    targetUrl = isAllowedBandLabUrl(audioParam);
    if (!targetUrl) {
      return NextResponse.json({ error: "Only BandLab audio URLs are permitted" }, { status: 400 });
    }
  } else if (sampleIdParam) {
    const cleanId = sampleIdParam.trim();
    if (!/^[a-zA-Z0-9_-]{6,80}$/.test(cleanId)) {
      return NextResponse.json({ error: "Invalid BandLab sampleId" }, { status: 400 });
    }
    try {
      const metaRes = await fetch(`https://www.bandlab.com/api/v1.3/samples/${encodeURIComponent(cleanId)}`, {
        headers: { ...upstreamHeaders, Accept: "application/json" },
        signal: AbortSignal.timeout(6000),
      });
      if (metaRes.ok) {
        const meta = (await metaRes.json()) as Record<string, unknown>;
        const rawAudio =
          (typeof meta.audioUrl === "string" && meta.audioUrl) ||
          (typeof meta.file === "string" && meta.file) ||
          (typeof meta.url === "string" && meta.url) ||
          (typeof meta.streamUrl === "string" && meta.streamUrl) ||
          (typeof meta.downloadUrl === "string" && meta.downloadUrl) ||
          (typeof meta.audioFile === "string" && meta.audioFile) ||
          undefined;
        if (rawAudio) targetUrl = isAllowedBandLabUrl(rawAudio);
      }
      if (!targetUrl) {
        targetUrl = new URL(`https://www.bandlab.com/api/v1.3/samples/${encodeURIComponent(cleanId)}/audio`);
      }
    } catch {
      return NextResponse.json({ error: "Failed to resolve BandLab sample" }, { status: 502 });
    }
  } else {
    return NextResponse.json({ error: "Missing audio URL or sampleId" }, { status: 400 });
  }

  try {
    const upstream = await fetch(targetUrl.toString(), { headers: upstreamHeaders });
    if (!upstream.ok) {
      return NextResponse.json({ error: `Upstream audio returned ${upstream.status}` }, { status: 502 });
    }
    const buf = await upstream.arrayBuffer();
    const contentType = upstream.headers.get("content-type") || "audio/mpeg";
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "Failed to proxy BandLab audio" }, { status: 502 });
  }
}

export async function POST(req: NextRequest) {
  let body: {
    action?: "login" | "list" | "import";
    username?: string;
    password?: string;
    url?: string;
    songId?: string;
    revisionId?: string;
    mode?: "preset" | "project";
    bandlabToken?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  // ACTION 1: Automated BandLab Login -> returns accessToken + user's BandLab song library
  if (body.action === "login") {
    if (!body.username?.trim() || !body.password) {
      return NextResponse.json({ ok: false, error: "Enter your BandLab email/username and password." }, { status: 400 });
    }
    const loginRes = await loginToBandLab(body.username, body.password);
    if (!loginRes.accessToken) {
      return NextResponse.json(
        { ok: false, error: loginRes.error || "BandLab login failed. Check your email/password." },
        { status: 401 },
      );
    }
    const lib = await fetchBandLabLibrary(loginRes.accessToken);
    return NextResponse.json({
      ok: true,
      accessToken: loginRes.accessToken,
      username: lib.username || body.username.trim(),
      songs: lib.songs,
    });
  }

  // ACTION 2: List user's BandLab library using existing session token
  if (body.action === "list") {
    const bearer = await resolveBandLabBearer(body.bandlabToken);
    if (!bearer) {
      return NextResponse.json({ ok: false, error: "Missing BandLab session token." }, { status: 401 });
    }
    const lib = await fetchBandLabLibrary(bearer);
    if (lib.error) {
      return NextResponse.json({ ok: false, error: lib.error }, { status: 401 });
    }
    return NextResponse.json({
      ok: true,
      accessToken: bearer,
      username: lib.username,
      songs: lib.songs,
    });
  }

  // ACTION 3: Import / reconstruct a BandLab project (by songId, revisionId, or URL)
  const bearerToken = await resolveBandLabBearer(body.bandlabToken);
  const mode = body.mode === "preset" ? "preset" : "project";

  const baseHeaders: Record<string, string> = {
    "User-Agent": UA,
    Accept: "application/json, text/html;q=0.9,*/*;q=0.8",
  };
  const apiHeaders: Record<string, string> = {
    ...baseHeaders,
    Accept: "application/json",
    ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
  };

  let resolvedUrlStr = "";
  let revIdParam = body.revisionId?.trim() || undefined;
  const songIdParam = body.songId?.trim() || undefined;
  let sharedKey: string | undefined;
  let allUuids: string[] = [];
  let lastSegment = "";

  if (body.url?.trim()) {
    let parsed = isAllowedBandLabUrl(body.url.trim());
    if (!parsed) {
      return NextResponse.json(
        { ok: false, error: "Please paste a valid BandLab URL (e.g. https://www.bandlab.com/track/...)" },
        { status: 400 },
      );
    }
    if (parsed.hostname.toLowerCase() === "bnd.lc") {
      try {
        const redirRes = await fetch(parsed.toString(), {
          headers: baseHeaders,
          redirect: "follow",
          signal: AbortSignal.timeout(5000),
        });
        const resolved = isAllowedBandLabUrl(redirRes.url);
        if (resolved) parsed = resolved;
      } catch {
        // keep original
      }
    }
    resolvedUrlStr = parsed.toString();
    revIdParam = revIdParam || parsed.searchParams.get("revId") || parsed.searchParams.get("revisionId") || undefined;
    sharedKey = parsed.searchParams.get("sharedKey") || parsed.searchParams.get("key") || undefined;
    allUuids = extractAllUuids(resolvedUrlStr);
    const pathParts = parsed.pathname.split("/").filter(Boolean);
    lastSegment = pathParts[pathParts.length - 1] ?? "";
  } else if (!revIdParam && !songIdParam) {
    return NextResponse.json({ ok: false, error: "Provide a BandLab link, songId, or revisionId." }, { status: 400 });
  }

  // If we have a songId but no revId yet, resolve the song's LATEST revision!
  // IMPORTANT: BandLab's /songs/{id}/revisions returns revisions OLDEST-FIRST, so limit=1 returns Revision 1!
  if (songIdParam && !revIdParam && bearerToken) {
    try {
      const songRes = await fetch(`https://www.bandlab.com/api/v1.3/songs/${encodeURIComponent(songIdParam)}`, {
        headers: apiHeaders,
        signal: AbortSignal.timeout(6000),
      });
      if (songRes.ok) {
        const songJson = (await songRes.json()) as {
          latestRevisionId?: string;
          lastRevisionId?: string;
          lastRevision?: { id?: string };
          revision?: { id?: string };
        };
        revIdParam =
          songJson.latestRevisionId ||
          songJson.lastRevisionId ||
          songJson.lastRevision?.id ||
          songJson.revision?.id ||
          revIdParam;
      }
    } catch {
      // continue
    }

    if (!revIdParam) {
      try {
        let after: string | undefined;
        let lastSeenId: string | undefined;
        for (let pageIdx = 0; pageIdx < 12; pageIdx++) {
          const qs = after ? `?limit=50&after=${encodeURIComponent(after)}` : "?limit=50";
          const revListRes = await fetch(
            `https://www.bandlab.com/api/v1.3/songs/${encodeURIComponent(songIdParam)}/revisions${qs}`,
            { headers: apiHeaders, signal: AbortSignal.timeout(6000) },
          );
          if (!revListRes.ok) break;
          const revJson = (await revListRes.json()) as {
            data?: Array<{ id?: string }>;
            paging?: { cursors?: { after?: string }; nextCursor?: string };
          };
          const batch = revJson.data ?? [];
          if (batch.length > 0 && batch[batch.length - 1]?.id) {
            lastSeenId = batch[batch.length - 1].id;
          }
          after = revJson.paging?.cursors?.after ?? revJson.paging?.nextCursor;
          if (!after || batch.length === 0) break;
        }
        if (lastSeenId) revIdParam = lastSeenId;
      } catch {
        // continue
      }
    }
  }

  const sharedQuery = sharedKey ? `?sharedKey=${encodeURIComponent(sharedKey)}` : "";
  const primaryUuid = allUuids[0] || songIdParam || revIdParam;

  let title = "";
  let author = "BandLab Creator";
  let description = "";
  let bpm: number | undefined;
  let musicalKey: string | undefined;
  let audioUrl: string | undefined;
  let isPrivate = false;
  let authRequired = false;
  let extractedEffects: Array<{ slug: string; params: Record<string, number>; bypass?: boolean }> = [];
  let extractedTracks: ExtractedBandLabTrack[] = [];

  if (mode === "preset" && (primaryUuid || lastSegment)) {
    const slugOrId = primaryUuid || lastSegment;
    try {
      const apiRes = await fetch(
        `https://www.bandlab.com/api/v1.3/presets/${encodeURIComponent(slugOrId)}${sharedQuery}`,
        { headers: apiHeaders, signal: AbortSignal.timeout(5500) },
      );
      if (apiRes.ok) {
        const data = (await apiRes.json()) as {
          name?: string;
          description?: string;
          creator?: { username?: string; name?: string };
          effects?: Array<{ slug?: string; id?: string; bypass?: boolean; params?: Record<string, number> }>;
        };
        if (data.name) title = data.name;
        if (data.description) description = data.description;
        if (data.creator?.username) author = `@${data.creator.username}`;
        else if (data.creator?.name) author = data.creator.name;
        if (Array.isArray(data.effects)) {
          extractedEffects = data.effects
            .filter((e) => e && (e.slug || e.id))
            .map((e) => ({
              slug: String(e.slug ?? e.id),
              params: e.params ?? {},
              bypass: Boolean(e.bypass),
            }));
        }
      }
    } catch {
      // fall through
    }
  } else if (mode === "project") {
    const endpoints: string[] = [];
    if (revIdParam) {
      endpoints.push(`https://www.bandlab.com/api/v1.3/revisions/${encodeURIComponent(revIdParam)}${sharedQuery}`);
    }
    if (songIdParam && songIdParam !== revIdParam) {
      endpoints.push(`https://www.bandlab.com/api/v1.3/songs/${encodeURIComponent(songIdParam)}${sharedQuery}`);
    }
    for (const u of allUuids) {
      if (u !== revIdParam) {
        endpoints.push(`https://www.bandlab.com/api/v1.3/revisions/${encodeURIComponent(u)}${sharedQuery}`);
        endpoints.push(`https://www.bandlab.com/api/v1.3/posts/${encodeURIComponent(u)}${sharedQuery}`);
        endpoints.push(`https://www.bandlab.com/api/v1.3/songs/${encodeURIComponent(u)}${sharedQuery}`);
      }
    }

    for (const endpoint of endpoints) {
      try {
        const apiRes = await fetch(endpoint, { headers: apiHeaders, signal: AbortSignal.timeout(7500) });
        if (apiRes.status === 401 || apiRes.status === 403) {
          isPrivate = true;
          authRequired = true;
          continue;
        }
        if (!apiRes.ok) continue;

        let data = (await apiRes.json()) as BandLabRevisionPayload;
        let rev = data.revision ?? data;

        // If this revision points to a newer latestRevisionId, upgrade to the latest revision so we get ALL tracks & vocals!
        const newerRevId = rev.latestRevisionId || rev.lastRevisionId || rev.lastRevision?.id;
        if (newerRevId && newerRevId !== rev.id && bearerToken) {
          try {
            const latestRes = await fetch(
              `https://www.bandlab.com/api/v1.3/revisions/${encodeURIComponent(newerRevId)}${sharedQuery}`,
              { headers: apiHeaders, signal: AbortSignal.timeout(7500) },
            );
            if (latestRes.ok) {
              data = (await latestRes.json()) as BandLabRevisionPayload;
              rev = data.revision ?? data;
            }
          } catch {
            // keep current rev if latest fetch fails
          }
        }

        title = rev.song?.name || rev.name || data.name || data.track?.name || title;
        description = rev.description || rev.song?.description || description;
        const rawBpm = rev.metronome?.bpm ?? rev.bpm;
        if (typeof rawBpm === "number" && rawBpm >= 40 && rawBpm <= 240) bpm = Math.round(rawBpm);
        if (typeof rev.key === "string" && rev.key.length > 0) musicalKey = rev.key;
        if (rev.creator?.username) author = `@${rev.creator.username}`;
        else if (rev.song?.author?.username) author = `@${rev.song.author.username}`;
        else if (rev.creator?.name) author = rev.creator.name;

        const mixFile =
          rev.mixdown?.audioUrl ||
          rev.mixdown?.file ||
          rev.mixdown?.url ||
          data.track?.sample?.audioUrl ||
          data.track?.sample?.file;
        if (mixFile && !audioUrl) audioUrl = mixFile;

        // Every region carries its inline audioUrl OR sampleId (resolved lazily on-demand via GET ?sampleId=...)
        const parsedTracks = parseRevisionTracks(data, bpm ?? 120);
        if (parsedTracks.length > 0 && extractedTracks.length === 0) {
          extractedTracks = parsedTracks;
        }

        if (extractedTracks.length > 0) {
          isPrivate = false;
          authRequired = false;
          break;
        }
      } catch {
        // try next
      }
    }
  }

  // Fallback HTML scraping when URL was provided and API didn't return tracks/audio
  if (resolvedUrlStr && extractedTracks.length === 0 && !audioUrl) {
    try {
      const pageRes = await fetch(resolvedUrlStr, {
        headers: baseHeaders,
        redirect: "follow",
        signal: AbortSignal.timeout(6500),
      });
      if (pageRes.status === 401 || pageRes.status === 403) {
        isPrivate = true;
        authRequired = true;
      } else if (pageRes.ok) {
        const html = await pageRes.text();
        const ogTitle = extractMeta(html, "og:title");
        const ogDesc = extractMeta(html, "og:description") || extractMeta(html, "description");
        const ogAudio = extractMeta(html, "og:audio") || extractMeta(html, "og:audio:secure_url");
        const htmlTitle = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1];

        if (!title && ogTitle) title = ogTitle.replace(/\s*\|\s*BandLab.*$/i, "").trim();
        else if (!title && htmlTitle) title = decodeEntities(htmlTitle).replace(/\s*\|\s*BandLab.*$/i, "").trim();
        if (!description && ogDesc) description = ogDesc;
        if (!audioUrl && ogAudio) audioUrl = ogAudio;

        if (!audioUrl) {
          const embeddedAudio = html.match(
            /"(?:file|audioUrl|mixdownUrl)"\s*:\s*"(https?:\/\/[^"]+\.(?:m4a|mp3|wav|ogg)[^"]*)"/i,
          );
          if (embeddedAudio?.[1]) audioUrl = embeddedAudio[1].replace(/\\u002F/g, "/");
        }
        if (!bpm) {
          const bpmMatch = html.match(/"bpm"\s*:\s*(\d{2,3})/i) ?? description.match(/\b(\d{2,3})\s*bpm\b/i);
          if (bpmMatch) {
            const val = Number(bpmMatch[1]);
            if (val >= 50 && val <= 220) bpm = val;
          }
        }
        if (!musicalKey) {
          const keyMatch = html.match(/"key"\s*:\s*"([A-G][#b]?\s*(?:maj|min|major|minor)?)"/i);
          if (keyMatch?.[1]) musicalKey = keyMatch[1];
        }
        if (!audioUrl && extractedTracks.length === 0 && html.includes("Sign in to BandLab")) {
          isPrivate = true;
          authRequired = true;
        }
      }
    } catch {
      // ignore
    }
  }

  if (!title || title.toLowerCase() === "bandlab" || title.toLowerCase().includes("make music online")) {
    const slugGuess = lastSegment
      .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "")
      .replace(/[-_]+/g, " ")
      .trim();
    title = slugGuess
      ? slugGuess.replace(/\b\w/g, (c) => c.toUpperCase())
      : mode === "preset"
        ? "BandLab Imported Preset"
        : "BandLab Imported Project";
  }

  return NextResponse.json({
    ok: true,
    mode,
    url: resolvedUrlStr,
    title,
    author,
    description,
    bpm: bpm ?? 120,
    musicalKey: musicalKey ?? "C Minor",
    audioUrl: audioUrl ?? null,
    tracks: extractedTracks,
    isPrivate,
    authRequired,
    usedToken: Boolean(bearerToken),
    effects: extractedEffects,
  });
}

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
      host.endsWith(".blob.core.windows.net")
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

/**
 * Exchange a BandLab OAuth refreshToken (from bandlab.com cookies) for a 24h access JWT,
 * or return the token directly if the user pasted a Bearer JWT (eyJ...).
 */
async function resolveBandLabBearer(rawToken?: string): Promise<string | null> {
  if (!rawToken) return null;
  const cleaned = rawToken.trim().replace(/^Bearer\s+/i, "").trim();
  if (!cleaned) return null;

  // Already a JWT access token (eyJ... with 3 dot-separated segments)
  if (cleaned.startsWith("eyJ") && cleaned.split(".").length === 3) {
    return cleaned;
  }

  // Otherwise try exchanging as an OAuth refresh_token at BandLab's identity server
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
      },
      body: form.toString(),
      signal: AbortSignal.timeout(6000),
    });
    if (res.ok) {
      const json = (await res.json()) as { access_token?: string };
      if (json.access_token) return json.access_token;
    }
  } catch {
    // fall through to legacy v1.3 token exchange
  }

  try {
    const legacyRes = await fetch("https://www.bandlab.com/api/v1.3/authorizations", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ provider: "Token", refreshToken: cleaned }),
      signal: AbortSignal.timeout(5500),
    });
    if (legacyRes.ok) {
      const json = (await legacyRes.json()) as { accessToken?: string; access_token?: string };
      if (json.accessToken || json.access_token) return (json.accessToken ?? json.access_token)!;
    }
  } catch {
    // fall back to using raw token as bearer
  }

  return cleaned;
}

interface ExtractedBandLabTrack {
  name: string;
  kind: "audio" | "drums" | "synth" | "bass" | "guitar";
  volume: number;
  pan: number;
  muted: boolean;
  solo: boolean;
  audioUrl?: string;
  startBar: number;
  lengthBars: number;
  effects: Array<{ slug: string; params: Record<string, number>; bypass?: boolean }>;
}

interface BandLabSample {
  id?: string;
  audioUrl?: string;
  file?: string;
  url?: string;
  waveformUrl?: string;
}

interface BandLabRegion {
  sampleId?: string;
  startPosition?: number;
  endPosition?: number;
  sampleOffset?: number;
}

interface BandLabTrackRaw {
  name?: string;
  type?: string;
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
  name?: string;
  description?: string;
  bpm?: number;
  key?: string;
  creator?: { username?: string; name?: string };
  mixdown?: { file?: string; url?: string };
  song?: { name?: string; description?: string; author?: { username?: string; name?: string } };
  tracks?: BandLabTrackRaw[];
  samples?: BandLabSample[];
  revision?: BandLabRevisionPayload;
  track?: { sample?: { audioUrl?: string; file?: string }; name?: string };
}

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
): ExtractedBandLabTrack[] {
  const rev = data.revision ?? data;
  const rawTracks = Array.isArray(rev.tracks) ? rev.tracks : [];
  if (rawTracks.length === 0) return [];

  const sampleMap = new Map<string, string>();
  if (Array.isArray(rev.samples)) {
    for (const s of rev.samples) {
      const url = s.audioUrl || s.file || s.url;
      if (s.id && url) sampleMap.set(s.id, url);
    }
  }

  const secondsPerBar = (4 * 60) / Math.max(60, bpm || 120);

  return rawTracks.map((tr, idx) => {
    const regions = Array.isArray(tr.regions) ? tr.regions : [];
    const firstRegionWithSample = regions.find((r) => r.sampleId && sampleMap.has(r.sampleId));
    const audioUrl =
      (firstRegionWithSample?.sampleId ? sampleMap.get(firstRegionWithSample.sampleId) : undefined) ||
      tr.sample?.audioUrl ||
      tr.sample?.file ||
      tr.sample?.url;

    const startSec = firstRegionWithSample?.startPosition ?? regions[0]?.startPosition ?? 0;
    const endSec = firstRegionWithSample?.endPosition ?? regions[0]?.endPosition ?? startSec + secondsPerBar * 8;
    const startBar = Math.max(0, Math.round((startSec / secondsPerBar) * 4) / 4);
    const lengthBars = Math.max(1, Math.round(((endSec - startSec) / secondsPerBar) * 4) / 4);

    const rawFx = Array.isArray(tr.effects)
      ? tr.effects
      : Array.isArray(tr.effectChain)
        ? tr.effectChain
        : [];

    return {
      name: tr.name?.trim() || `Track ${idx + 1}`,
      kind: mapBandLabTrackKind(tr.type, tr.name),
      volume: typeof tr.volume === "number" ? Math.max(0, Math.min(1.2, tr.volume)) : 0.85,
      pan: typeof tr.pan === "number" ? Math.max(-1, Math.min(1, tr.pan)) : 0,
      muted: Boolean(tr.isMuted),
      solo: Boolean(tr.isSolo),
      audioUrl,
      startBar,
      lengthBars,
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
  if (!audioParam) {
    return NextResponse.json({ error: "Missing audio URL" }, { status: 400 });
  }
  const safeUrl = isAllowedBandLabUrl(audioParam);
  if (!safeUrl) {
    return NextResponse.json({ error: "Only BandLab audio URLs are permitted" }, { status: 400 });
  }
  try {
    const upstream = await fetch(safeUrl.toString(), {
      headers: {
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0 Safari/537.36",
      },
    });
    if (!upstream.ok) {
      return NextResponse.json({ error: `Upstream audio returned ${upstream.status}` }, { status: 502 });
    }
    const buf = await upstream.arrayBuffer();
    const contentType = upstream.headers.get("content-type") || "audio/mpeg";
    return new NextResponse(buf, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=300",
      },
    });
  } catch {
    return NextResponse.json({ error: "Failed to proxy BandLab audio" }, { status: 502 });
  }
}

export async function POST(req: NextRequest) {
  let body: { url?: string; mode?: "preset" | "project"; bandlabToken?: string };
  try {
    body = (await req.json()) as { url?: string; mode?: "preset" | "project"; bandlabToken?: string };
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const rawUrl = (body.url ?? "").trim();
  const mode = body.mode === "preset" ? "preset" : "project";
  let parsed = isAllowedBandLabUrl(rawUrl);
  if (!parsed) {
    return NextResponse.json(
      { ok: false, error: "Please paste a valid BandLab URL (e.g. https://www.bandlab.com/track/...)" },
      { status: 400 },
    );
  }

  const bearerToken = await resolveBandLabBearer(body.bandlabToken);

  const baseHeaders: Record<string, string> = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0 Safari/537.36",
    Accept: "application/json, text/html;q=0.9,*/*;q=0.8",
  };
  const apiHeaders: Record<string, string> = {
    ...baseHeaders,
    Accept: "application/json",
    ...(bearerToken ? { Authorization: `Bearer ${bearerToken}` } : {}),
  };

  // Resolve short links (e.g. bnd.lc/...) first so we capture final revId & sharedKey params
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
      // keep original parsed URL
    }
  }

  const resolvedUrlStr = parsed.toString();
  const revIdParam = parsed.searchParams.get("revId") || parsed.searchParams.get("revisionId") || undefined;
  const sharedKey = parsed.searchParams.get("sharedKey") || parsed.searchParams.get("key") || undefined;
  const sharedQuery = sharedKey ? `?sharedKey=${encodeURIComponent(sharedKey)}` : "";
  const allUuids = extractAllUuids(resolvedUrlStr);
  const primaryUuid = allUuids[0];
  const pathParts = parsed.pathname.split("/").filter(Boolean);
  const lastSegment = pathParts[pathParts.length - 1] ?? "";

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

  // 1. Query BandLab v1.3 JSON API (with optional Bearer token for full multi-track DAW tree!)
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
      // fall through to HTML metadata scraping
    }
  } else if (mode === "project") {
    const endpoints: string[] = [];
    if (revIdParam) {
      endpoints.push(`https://www.bandlab.com/api/v1.3/revisions/${encodeURIComponent(revIdParam)}${sharedQuery}`);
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
        const apiRes = await fetch(endpoint, {
          headers: apiHeaders,
          signal: AbortSignal.timeout(6000),
        });
        if (apiRes.status === 401 || apiRes.status === 403) {
          isPrivate = true;
          authRequired = true;
          continue;
        }
        if (!apiRes.ok) continue;

        const data = (await apiRes.json()) as BandLabRevisionPayload;
        const rev = data.revision ?? data;
        title = rev.song?.name || rev.name || data.name || data.track?.name || title;
        description = rev.description || rev.song?.description || description;
        if (typeof rev.bpm === "number" && rev.bpm >= 40 && rev.bpm <= 240) bpm = Math.round(rev.bpm);
        if (typeof rev.key === "string" && rev.key.length > 0) musicalKey = rev.key;
        if (rev.creator?.username) author = `@${rev.creator.username}`;
        else if (rev.song?.author?.username) author = `@${rev.song.author.username}`;
        else if (rev.creator?.name) author = rev.creator.name;

        const mixFile = rev.mixdown?.file || rev.mixdown?.url || data.track?.sample?.audioUrl || data.track?.sample?.file;
        if (mixFile && !audioUrl) audioUrl = mixFile;

        const parsedTracks = parseRevisionTracks(data, bpm ?? 120);
        if (parsedTracks.length > 0 && extractedTracks.length === 0) {
          extractedTracks = parsedTracks;
        }

        // If we got the full multi-track DAW tree, we're done!
        if (extractedTracks.length > 0) {
          isPrivate = false;
          authRequired = false;
          break;
        }
      } catch {
        // try next endpoint
      }
    }
  }

  // 2. Fallback: fetch the BandLab web page HTML for OpenGraph / embedded audio / metadata
  if (extractedTracks.length === 0 && !audioUrl) {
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

        if (!title && ogTitle) {
          title = ogTitle.replace(/\s*\|\s*BandLab.*$/i, "").trim();
        } else if (!title && htmlTitle) {
          title = decodeEntities(htmlTitle).replace(/\s*\|\s*BandLab.*$/i, "").trim();
        }
        if (!description && ogDesc) description = ogDesc;
        if (!audioUrl && ogAudio) audioUrl = ogAudio;

        if (!audioUrl) {
          const embeddedAudio = html.match(
            /"(?:file|audioUrl|mixdownUrl)"\s*:\s*"(https?:\/\/[^"]+\.(?:m4a|mp3|wav|ogg)[^"]*)"/i,
          );
          if (embeddedAudio?.[1]) {
            audioUrl = embeddedAudio[1].replace(/\\u002F/g, "/");
          }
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
        if (
          !audioUrl &&
          extractedTracks.length === 0 &&
          html.includes("Sign in to BandLab") &&
          (!title || title.toLowerCase() === "bandlab")
        ) {
          isPrivate = true;
          authRequired = true;
        }
      }
    } catch {
      // Graceful fallback below
    }
  }

  // Clean fallback title from URL slug if BandLab gated the page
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

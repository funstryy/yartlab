import { NextRequest, NextResponse } from "next/server";

const ALLOWED_HOSTS = new Set([
  "bandlab.com",
  "www.bandlab.com",
  "m.bandlab.com",
  "bnd.lc",
  "static.bandlab.com",
  "bandlabimages.azureedge.net",
  "bl-prod-images.azureedge.net",
]);

function isAllowedBandLabUrl(raw: string): URL | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const host = parsed.hostname.toLowerCase();
    if (ALLOWED_HOSTS.has(host) || host.endsWith(".bandlab.com") || host.endsWith(".azureedge.net")) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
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

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}

function extractUuid(str: string): string | undefined {
  const m = str.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
  return m?.[0];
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
      headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0 Safari/537.36" },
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
  let body: { url?: string; mode?: "preset" | "project" };
  try {
    body = (await req.json()) as { url?: string; mode?: "preset" | "project" };
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body" }, { status: 400 });
  }

  const rawUrl = (body.url ?? "").trim();
  const mode = body.mode === "preset" ? "preset" : "project";
  const parsed = isAllowedBandLabUrl(rawUrl);
  if (!parsed) {
    return NextResponse.json(
      { ok: false, error: "Please paste a valid BandLab URL (e.g. https://www.bandlab.com/...)" },
      { status: 400 },
    );
  }

  const headers = {
    "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/126.0 Safari/537.36",
    Accept: "application/json, text/html;q=0.9,*/*;q=0.8",
  };

  const uuid = extractUuid(rawUrl);
  const pathParts = parsed.pathname.split("/").filter(Boolean);
  const lastSegment = pathParts[pathParts.length - 1] ?? "";

  let title = "";
  let author = "BandLab Creator";
  let description = "";
  let bpm: number | undefined;
  let musicalKey: string | undefined;
  let audioUrl: string | undefined;
  let isPrivate = false;
  let extractedEffects: Array<{ slug: string; params: Record<string, number>; bypass?: boolean }> = [];

  // 1. Try BandLab public JSON API first when a UUID or preset slug is present
  if (mode === "preset" && (uuid || lastSegment)) {
    const slugOrId = uuid || lastSegment;
    try {
      const apiRes = await fetch(`https://www.bandlab.com/api/v1.3/presets/${encodeURIComponent(slugOrId)}`, {
        headers: { ...headers, Accept: "application/json" },
        signal: AbortSignal.timeout(5500),
      });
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
  } else if (mode === "project" && uuid) {
    for (const endpoint of [
      `https://www.bandlab.com/api/v1.3/revisions/${uuid}`,
      `https://www.bandlab.com/api/v1.3/songs/${uuid}`,
    ]) {
      try {
        const apiRes = await fetch(endpoint, {
          headers: { ...headers, Accept: "application/json" },
          signal: AbortSignal.timeout(5500),
        });
        if (apiRes.status === 401 || apiRes.status === 403) {
          isPrivate = true;
        } else if (apiRes.ok) {
          const data = (await apiRes.json()) as {
            name?: string;
            description?: string;
            bpm?: number;
            key?: string;
            creator?: { username?: string; name?: string };
            mixdown?: { file?: string };
            song?: { name?: string; description?: string; author?: { username?: string } };
          };
          title = data.name || data.song?.name || title;
          description = data.description || data.song?.description || description;
          if (typeof data.bpm === "number" && data.bpm >= 40 && data.bpm <= 240) bpm = Math.round(data.bpm);
          if (typeof data.key === "string" && data.key.length > 0) musicalKey = data.key;
          if (data.creator?.username) author = `@${data.creator.username}`;
          else if (data.song?.author?.username) author = `@${data.song.author.username}`;
          if (data.mixdown?.file) audioUrl = data.mixdown.file;
          if (title) break;
        }
      } catch {
        // fall through to HTML scraping
      }
    }
  }

  // 2. Fetch the BandLab web page HTML for OpenGraph / title / description / audio / embedded JSON
  try {
    const pageRes = await fetch(parsed.toString(), {
      headers,
      redirect: "follow",
      signal: AbortSignal.timeout(6500),
    });
    if (pageRes.status === 401 || pageRes.status === 403) {
      isPrivate = true;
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

      // Check for BPM / key in page text or embedded JSON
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
      if (html.includes("Sign in to BandLab") && (!title || title.toLowerCase() === "bandlab")) {
        isPrivate = true;
      }
    }
  } catch {
    // Graceful fallback below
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
    url: rawUrl,
    title,
    author,
    description,
    bpm: bpm ?? 120,
    musicalKey: musicalKey ?? "C Minor",
    audioUrl: audioUrl ?? null,
    isPrivate,
    effects: extractedEffects,
  });
}

import "server-only";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { googleAccessToken } from "@/lib/integrations";

/**
 * YouTube Music no tiene API oficial: Matrix usa la YouTube Data API (gratis, 10 000 unidades al día;
 * una búsqueda gasta 100) con la cuenta de Google, y reproduce con el reproductor oficial de YouTube.
 */
export const YT_SCOPE = "https://www.googleapis.com/auth/youtube.readonly";
export class YtError extends Error {}

export type YtVideo = { id: string; title: string; channel: string; thumb: string | null; duration?: string };
export type YtPlaylist = { id: string; title: string; count: number; thumb: string | null; channel?: string };

export async function ytAccount(userId: string) {
  const rows = await db()
    .select()
    .from(schema.integrations)
    .where(and(eq(schema.integrations.userId, userId), eq(schema.integrations.provider, "google")));
  return rows.find((r) => r.scopes.includes(YT_SCOPE)) ?? null;
}

async function yt<T>(userId: string, path: string, params: Record<string, string>): Promise<T> {
  const acc = await ytAccount(userId);
  if (!acc) throw new YtError("Conecta YouTube con tu cuenta de Google en Música › YouTube Music.");
  const token = await googleAccessToken(acc.id);
  const res = await fetch(`https://www.googleapis.com/youtube/v3/${path}?${new URLSearchParams(params)}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: AbortSignal.timeout(12_000) });
  const j = (await res.json()) as T & { error?: { message?: string; errors?: { reason?: string }[] } };
  if (!res.ok) {
    const reason = j.error?.errors?.[0]?.reason;
    if (reason === "quotaExceeded") throw new YtError("Se acabó la cuota diaria gratis de YouTube (se renueva a medianoche, hora del Pacífico).");
    throw new YtError(j.error?.message ?? `YouTube ${res.status}`);
  }
  return j;
}

type Thumbs = Record<string, { url: string; width?: number }> | undefined;
const thumb = (t: Thumbs) => t?.high?.url ?? t?.medium?.url ?? t?.default?.url ?? null;
const clean = (s: string) => s.replace(/ - Topic$/, "");

const cache = new Map<string, { at: number; v: unknown }>();
async function cached<T>(key: string, ms: number, fn: () => Promise<T>): Promise<T> {
  const c = cache.get(key);
  if (c && Date.now() - c.at < ms) return c.v as T;
  const v = await fn();
  cache.set(key, { at: Date.now(), v });
  if (cache.size > 300) cache.delete(cache.keys().next().value!);
  return v;
}

/** Búsqueda de música (categoría Música). Se guarda 1 h para no gastar cuota. */
export function ytSearch(userId: string, q: string): Promise<YtVideo[]> {
  return cached(`s:${q.toLowerCase()}`, 3600_000, async () => {
    const j = await yt<{ items: { id: { videoId: string }; snippet: { title: string; channelTitle: string; thumbnails: Thumbs } }[] }>(userId, "search", {
      part: "snippet",
      q,
      type: "video",
      videoCategoryId: "10",
      maxResults: "20",
      safeSearch: "none",
    });
    return j.items.map((i) => ({ id: i.id.videoId, title: decode(i.snippet.title), channel: clean(i.snippet.channelTitle), thumb: thumb(i.snippet.thumbnails) }));
  });
}

export function ytPlaylists(userId: string): Promise<YtPlaylist[]> {
  return cached(`p:${userId}`, 600_000, async () => {
    const j = await yt<{ items: { id: string; snippet: { title: string; thumbnails: Thumbs }; contentDetails: { itemCount: number } }[] }>(userId, "playlists", { part: "snippet,contentDetails", mine: "true", maxResults: "50" });
    return j.items.map((p) => ({ id: p.id, title: p.snippet.title, count: p.contentDetails.itemCount, thumb: thumb(p.snippet.thumbnails) }));
  });
}

/** Canciones de una lista. «LM» es «Me gusta» de YouTube Music; si no se puede leer, se usan los vídeos que te gustan. */
export function ytPlaylistItems(userId: string, playlistId: string): Promise<{ title: string; items: YtVideo[] }> {
  return cached(`i:${userId}:${playlistId}`, 300_000, async () => {
    const load = async (id: string) => {
      const out: YtVideo[] = [];
      let page = "";
      for (let n = 0; n < 4; n++) {
        const j = await yt<{ nextPageToken?: string; items: { snippet: { title: string; videoOwnerChannelTitle?: string; thumbnails: Thumbs; resourceId: { videoId: string } } }[] }>(userId, "playlistItems", {
          part: "snippet",
          playlistId: id,
          maxResults: "50",
          ...(page ? { pageToken: page } : {}),
        });
        for (const i of j.items) if (i.snippet.title !== "Private video" && i.snippet.title !== "Deleted video") out.push({ id: i.snippet.resourceId.videoId, title: decode(i.snippet.title), channel: clean(i.snippet.videoOwnerChannelTitle ?? ""), thumb: thumb(i.snippet.thumbnails) });
        if (!j.nextPageToken) break;
        page = j.nextPageToken;
      }
      return out;
    };
    if (playlistId === "LM") {
      try {
        const items = await load("LM");
        if (items.length) return { title: "Me gusta (YouTube Music)", items };
      } catch {}
      const j = await yt<{ items: { id: string; snippet: { title: string; channelTitle: string; thumbnails: Thumbs; categoryId?: string } }[] }>(userId, "videos", { part: "snippet", myRating: "like", maxResults: "50" });
      return { title: "Me gusta", items: j.items.map((v) => ({ id: v.id, title: decode(v.snippet.title), channel: clean(v.snippet.channelTitle), thumb: thumb(v.snippet.thumbnails) })) };
    }
    const [meta] = (await yt<{ items: { snippet: { title: string } }[] }>(userId, "playlists", { part: "snippet", id: playlistId })).items;
    return { title: meta?.snippet.title ?? "Lista", items: await load(playlistId) };
  });
}

function decode(s: string) {
  return s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
}

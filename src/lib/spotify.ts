import "server-only";
import { Spotify } from "arctic";
import { and, eq } from "drizzle-orm";
import { db, schema } from "@/db";
import { env } from "@/lib/env";
import { open, seal } from "@/lib/vault";

export const SPOTIFY_SCOPES = [
  "user-read-email",
  "user-read-private",
  "user-read-playback-state",
  "user-modify-playback-state",
  "user-read-currently-playing",
  "user-read-recently-played",
  "user-top-read",
  "user-library-read",
  "playlist-read-private",
  "playlist-read-collaborative",
  "streaming",
];

export class SpotifyError extends Error {
  constructor(
    message: string,
    public status = 0,
  ) {
    super(message);
  }
}

export function spotifyClient() {
  const e = env();
  if (!e.SPOTIFY_CLIENT_ID || !e.SPOTIFY_CLIENT_SECRET) return null;
  return new Spotify(e.SPOTIFY_CLIENT_ID, e.SPOTIFY_CLIENT_SECRET, `${e.APP_URL}/api/auth/spotify/callback`);
}

const cache = new Map<string, { token: string; until: number }>();

async function integration(userId: string) {
  const [row] = await db()
    .select()
    .from(schema.integrations)
    .where(and(eq(schema.integrations.userId, userId), eq(schema.integrations.provider, "spotify")))
    .limit(1);
  return row ?? null;
}

export async function spotifyAccount(userId: string) {
  const r = await integration(userId);
  return r ? { account: r.account } : null;
}

/** Token de acceso vigente (se renueva solo). */
export async function spotifyToken(userId: string): Promise<string> {
  const hit = cache.get(userId);
  if (hit && hit.until > Date.now()) return hit.token;
  const row = await integration(userId);
  if (!row) throw new SpotifyError("Conecta tu cuenta de Spotify en Música › Conexión.");
  if (row.expiresAt && row.expiresAt.getTime() - Date.now() > 120_000) {
    const token = open(row.accessToken);
    cache.set(userId, { token, until: row.expiresAt.getTime() - 120_000 });
    return token;
  }
  const client = spotifyClient();
  if (!client || !row.refreshToken) throw new SpotifyError("La sesión de Spotify caducó; vuelve a conectarla.");
  const t = await client.refreshAccessToken(open(row.refreshToken)).catch(() => {
    throw new SpotifyError("Spotify no renovó la sesión; vuelve a conectarla.");
  });
  const token = t.accessToken();
  const expiresAt = t.accessTokenExpiresAt();
  const refresh = t.hasRefreshToken() ? t.refreshToken() : null;
  await db()
    .update(schema.integrations)
    .set({ accessToken: seal(token), expiresAt, ...(refresh ? { refreshToken: seal(refresh) } : {}) })
    .where(eq(schema.integrations.id, row.id));
  cache.set(userId, { token, until: expiresAt.getTime() - 120_000 });
  return token;
}

export async function sp<T = unknown>(userId: string, path: string, init?: RequestInit): Promise<T | null> {
  const token = await spotifyToken(userId);
  const res = await fetch(`https://api.spotify.com/v1${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init?.headers ?? {}) },
    cache: "no-store",
    signal: AbortSignal.timeout(12_000),
  });
  if (res.status === 204 || res.status === 202) return null;
  const text = await res.text();
  if (!res.ok) {
    let msg = text.slice(0, 200);
    try {
      const j = JSON.parse(text) as { error?: { message?: string; reason?: string } };
      msg = j.error?.reason === "PREMIUM_REQUIRED" ? "Controlar la reproducción requiere Spotify Premium." : (j.error?.message ?? msg);
    } catch {}
    if (res.status === 404 && /device/i.test(msg)) msg = "No hay ningún dispositivo de Spotify activo: abre Spotify en tu teléfono, PC o Alexa, o usa «Reproducir en Matrix».";
    throw new SpotifyError(msg, res.status);
  }
  return (text ? JSON.parse(text) : null) as T;
}

// ─── Tipos mínimos de la API ─────────────────────────────────────────
export type SpImage = { url: string; width?: number; height?: number };
export type SpTrack = { id: string; uri: string; name: string; duration_ms: number; explicit?: boolean; artists: { id: string; name: string }[]; album: { id: string; name: string; images: SpImage[]; uri?: string }; external_urls?: { spotify?: string } };
export type SpPlayback = {
  is_playing: boolean;
  progress_ms: number | null;
  shuffle_state: boolean;
  repeat_state: "off" | "track" | "context";
  device: { id: string; name: string; type: string; volume_percent: number | null; is_active: boolean } | null;
  item: SpTrack | null;
  context: { uri: string; type: string } | null;
  currently_playing_type: string;
};
export type SpDevice = { id: string; name: string; type: string; is_active: boolean; volume_percent: number | null; is_restricted: boolean };
export type SpPlaylist = { id: string; uri: string; name: string; description: string; images: SpImage[] | null; tracks: { total: number }; owner: { display_name: string } };

export const art = (imgs?: SpImage[] | null, min = 0) => (imgs ?? []).slice().sort((a, b) => (a.width ?? 0) - (b.width ?? 0)).find((i) => (i.width ?? 640) >= min)?.url ?? imgs?.[0]?.url ?? null;

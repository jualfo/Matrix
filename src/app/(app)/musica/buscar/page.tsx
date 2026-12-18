import { requireUser } from "@/lib/auth";
import { SpotifyError, art, sp, type SpTrack } from "@/lib/spotify";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { PlayButton } from "@/components/music/player";

export const metadata = { title: "Buscar música" };

type Album = { id: string; uri: string; name: string; images: { url: string; width?: number }[]; artists: { name: string }[] };
type Pl = { id: string; uri: string; name: string; images: { url: string; width?: number }[] | null; owner: { display_name: string } } | null;

export default async function MusicSearch({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { user } = await requireUser();
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  let r: { tracks?: { items: SpTrack[] }; albums?: { items: Album[] }; playlists?: { items: Pl[] } } | null = null;
  let error: string | null = null;
  if (q) {
    try {
      r = await sp(user.id, `/search?q=${encodeURIComponent(q)}&type=track,album,playlist&limit=8&market=from_token`);
    } catch (e) {
      error = e instanceof SpotifyError ? e.message : "Error con Spotify";
    }
  }
  return (
    <>
      <PageHeader title="Buscar" />
      <form action="/musica/buscar" className="mb-4">
        <input name="q" defaultValue={q} placeholder="Canción, artista, álbum o playlist…" className="h-10 w-full max-w-xl rounded-md border border-input bg-transparent px-3 text-sm" autoFocus />
      </form>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {r && (
        <div className="grid gap-6">
          <Card className="divide-y divide-border">
            {(r.tracks?.items ?? []).map((t) => (
              <div key={t.id} className="flex items-center gap-3 px-3 py-2 text-[13px]">
                {/* eslint-disable-next-line @next/next/no-img-element -- carátula */}
                <img src={art(t.album.images, 64) ?? ""} alt="" className="size-10 rounded object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{t.name}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {t.artists.map((a) => a.name).join(", ")} · {t.album.name}
                  </p>
                </div>
                <PlayButton uris={[t.uri]} />
              </div>
            ))}
          </Card>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {[...(r.albums?.items ?? []).map((a) => ({ id: a.id, uri: a.uri, name: a.name, sub: a.artists.map((x) => x.name).join(", "), img: art(a.images, 200) })), ...(r.playlists?.items ?? []).filter((p): p is NonNullable<Pl> => !!p).map((p) => ({ id: p.id, uri: p.uri, name: p.name, sub: `Playlist · ${p.owner.display_name}`, img: art(p.images, 200) }))].map((x) => (
              <div key={x.uri} className="grid gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element -- portada */}
                {x.img ? <img src={x.img} alt="" className="aspect-square w-full rounded-xl object-cover" /> : <div className="aspect-square rounded-xl bg-muted" />}
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium">{x.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{x.sub}</p>
                  </div>
                  <PlayButton contextUri={x.uri} />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}

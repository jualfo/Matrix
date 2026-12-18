import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { SpotifyError, art, sp, type SpPlaylist } from "@/lib/spotify";
import { PageHeader } from "@/components/ui/page-header";
import { PlayButton } from "@/components/music/player";

export const metadata = { title: "Playlists" };

export default async function PlaylistsPage() {
  const { user } = await requireUser();
  let lists: SpPlaylist[] = [];
  let error: string | null = null;
  try {
    lists = (await sp<{ items: SpPlaylist[] }>(user.id, "/me/playlists?limit=50"))?.items.filter(Boolean) ?? [];
  } catch (e) {
    error = e instanceof SpotifyError ? e.message : "Error con Spotify";
  }
  return (
    <>
      <PageHeader title="Playlists" />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {lists.map((p) => (
          <div key={p.id} className="group grid min-w-0 grid-cols-1 gap-2 wrap-anywhere">
            <Link href={`/musica/playlists/${p.id}`} className="block overflow-hidden rounded-xl bg-muted">
              {/* eslint-disable-next-line @next/next/no-img-element -- portada de Spotify */}
              {art(p.images, 300) ? <img src={art(p.images, 300)!} alt="" className="aspect-square w-full object-cover transition-transform group-hover:scale-105" /> : <div className="aspect-square" />}
            </Link>
            <div className="flex items-start gap-2">
              <Link href={`/musica/playlists/${p.id}`} className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-medium">{p.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {p.tracks?.total ?? 0} canciones · {p.owner.display_name}
                </p>
              </Link>
              <PlayButton contextUri={p.uri} />
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

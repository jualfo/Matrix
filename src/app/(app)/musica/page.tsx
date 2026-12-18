import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { art, sp, spotifyAccount, type SpTrack } from "@/lib/spotify";
import { PageHeader } from "@/components/ui/page-header";
import { MusicPlayer, PlayButton } from "@/components/music/player";

export const metadata = { title: "Música" };

export default async function MusicPage() {
  const { user } = await requireUser();
  const acc = await spotifyAccount(user.id);
  if (!acc)
    return (
      <>
        <PageHeader title="Música" />
        <p className="rounded-lg border border-border p-6 text-center text-sm text-muted-foreground">
          Conecta tu Spotify en{" "}
          <Link href="/musica/conexion" className="text-foreground underline">
            Música › Conexión
          </Link>
          .
        </p>
      </>
    );
  const recent = await sp<{ items: { track: SpTrack; played_at: string }[] }>(user.id, "/me/player/recently-played?limit=20").catch(() => null);
  const seen = new Set<string>();
  const tracks = (recent?.items ?? []).filter((i) => !seen.has(i.track.id) && seen.add(i.track.id)).slice(0, 12);
  return (
    <>
      <PageHeader title="Música" description={`Spotify · ${acc.account}`} />
      <div className="grid gap-6">
        <MusicPlayer />
        {tracks.length > 0 && (
          <section className="grid gap-2">
            <h2 className="text-sm font-semibold">Escuchado hace poco</h2>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {tracks.map(({ track }) => (
                <div key={track.id} className="flex items-center gap-3 rounded-xl border border-border bg-card p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element -- carátula */}
                  <img src={art(track.album.images, 64) ?? ""} alt="" className="size-12 rounded-md object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-medium">{track.name}</p>
                    <p className="truncate text-xs text-muted-foreground">{track.artists.map((a) => a.name).join(", ")}</p>
                  </div>
                  <PlayButton uris={[track.uri]} />
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}

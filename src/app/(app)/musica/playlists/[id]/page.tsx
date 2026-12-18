import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { art, sp, type SpPlaylist, type SpTrack } from "@/lib/spotify";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { PlayButton } from "@/components/music/player";

const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;

export default async function PlaylistPage({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireUser();
  const id = (await params).id;
  if (!/^[A-Za-z0-9]+$/.test(id)) notFound();
  const [p, items] = await Promise.all([
    sp<SpPlaylist>(user.id, `/playlists/${id}?fields=id,uri,name,description,images,owner(display_name),tracks(total)`),
    sp<{ items: { track: SpTrack | null }[] }>(user.id, `/playlists/${id}/tracks?limit=100&fields=items(track(id,uri,name,duration_ms,artists(name),album(name,images)))`),
  ]).catch(() => [null, null] as const);
  if (!p) notFound();
  const tracks = (items?.items ?? []).map((i) => i.track).filter((t): t is SpTrack => !!t?.id);
  return (
    <>
      <PageHeader title={p.name} description={`${p.tracks.total} canciones · ${p.owner.display_name}`} actions={<PlayButton contextUri={p.uri} label="Reproducir" className="px-4 py-2 text-sm" />} />
      <Card className="divide-y divide-border">
        {tracks.map((t, i) => (
          <div key={`${t.id}-${i}`} className="group flex items-center gap-3 px-3 py-2 text-[13px]">
            <span className="w-6 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
            {/* eslint-disable-next-line @next/next/no-img-element -- carátula */}
            <img src={art(t.album.images, 64) ?? ""} alt="" className="size-9 rounded object-cover" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{t.name}</p>
              <p className="truncate text-xs text-muted-foreground">{t.artists.map((a) => a.name).join(", ")}</p>
            </div>
            <span className="hidden text-xs text-muted-foreground sm:block">{t.album.name}</span>
            <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">{mmss(t.duration_ms)}</span>
            <PlayButton contextUri={p.uri} offset={i} />
          </div>
        ))}
      </Card>
    </>
  );
}

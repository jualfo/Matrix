import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { YtError, ytPlaylistItems } from "@/lib/youtube";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { YtPlay } from "@/components/music/yt-dock";

export default async function YtList({ params }: { params: Promise<{ id: string }> }) {
  const { user } = await requireUser();
  const id = (await params).id;
  if (!/^[A-Za-z0-9_-]{2,64}$/.test(id)) notFound();
  let data: Awaited<ReturnType<typeof ytPlaylistItems>> | null = null;
  let error: string | null = null;
  try {
    data = await ytPlaylistItems(user.id, id);
  } catch (e) {
    error = e instanceof YtError ? e.message : "Error con YouTube";
  }
  const items = data?.items ?? [];
  return (
    <>
      <PageHeader title={data?.title ?? "Lista"} description={`${items.length} canciones`} actions={items.length ? <YtPlay queue={items} label="Reproducir" className="px-4 py-2 text-sm" /> : undefined} />
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Card className="divide-y divide-border">
        {items.map((v, i) => (
          <div key={`${v.id}-${i}`} className="flex items-center gap-3 px-3 py-2 text-[13px]">
            <span className="w-6 text-right text-xs tabular-nums text-muted-foreground">{i + 1}</span>
            {/* eslint-disable-next-line @next/next/no-img-element -- miniatura de YouTube */}
            {v.thumb ? <img src={v.thumb} alt="" className="h-9 w-14 rounded object-cover" /> : <div className="h-9 w-14 rounded bg-muted" />}
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{v.title}</p>
              <p className="truncate text-xs text-muted-foreground">{v.channel}</p>
            </div>
            <YtPlay queue={items} index={i} />
          </div>
        ))}
      </Card>
    </>
  );
}

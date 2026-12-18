import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { YtError, ytAccount, ytPlaylists, ytSearch, type YtPlaylist, type YtVideo } from "@/lib/youtube";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { YtPlay } from "@/components/music/yt-dock";

export const metadata = { title: "YouTube Music" };

export default async function YouTubeMusic({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { user } = await requireUser();
  const q = ((await searchParams).q ?? "").trim().slice(0, 100);
  const acc = await ytAccount(user.id);
  if (!acc)
    return (
      <>
        <PageHeader title="YouTube Music" />
        <Card className="grid gap-3 p-6 text-sm">
          <p>Para buscar música, ver tus listas y tus «Me gusta», conecta YouTube con tu cuenta de Google. Es gratis: Matrix usa la API oficial de YouTube y su reproductor.</p>
          <a href="/api/connect/google?back=/musica/youtube" className="w-fit rounded-full bg-red-600 px-5 py-2 text-sm font-medium text-white hover:bg-red-500">
            Conectar YouTube
          </a>
          <p className="text-xs text-muted-foreground">Google te pedirá permiso para ver tu cuenta de YouTube (solo lectura). Si ves «Google no verificó esta app», usa «Configuración avanzada › Ir a Matrix».</p>
        </Card>
      </>
    );
  let results: YtVideo[] = [];
  let lists: YtPlaylist[] = [];
  let error: string | null = null;
  try {
    [results, lists] = await Promise.all([q ? ytSearch(user.id, q) : Promise.resolve([]), ytPlaylists(user.id)]);
  } catch (e) {
    error = e instanceof YtError ? e.message : "Error con YouTube";
  }
  return (
    <>
      <PageHeader title="YouTube Music" description={`Con ${acc.account} · sigue sonando mientras navegas por Matrix`} />
      <form action="/musica/youtube" className="mb-5">
        <input name="q" defaultValue={q} placeholder="Busca una canción, artista o álbum…" className="h-11 w-full max-w-xl rounded-full border border-input bg-transparent px-5 text-sm" autoFocus={!q} />
      </form>
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}
      {results.length > 0 && (
        <section className="mb-8 grid gap-2">
          <div className="flex items-center gap-3">
            <h2 className="text-sm font-semibold">Resultados</h2>
            <YtPlay queue={results} label="Reproducir todo" />
          </div>
          <Card className="divide-y divide-border">
            {results.map((v, i) => (
              <div key={v.id} className="flex items-center gap-3 px-3 py-2 text-[13px]">
                {/* eslint-disable-next-line @next/next/no-img-element -- miniatura de YouTube */}
                {v.thumb ? <img src={v.thumb} alt="" className="h-10 w-16 rounded object-cover" /> : <div className="h-10 w-16 rounded bg-muted" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{v.title}</p>
                  <p className="truncate text-xs text-muted-foreground">{v.channel}</p>
                </div>
                <YtPlay queue={results} index={i} />
              </div>
            ))}
          </Card>
        </section>
      )}
      <section className="grid gap-3">
        <h2 className="text-sm font-semibold">Tu biblioteca</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <Link href="/musica/youtube/lista/LM" className="group grid min-w-0 grid-cols-1 gap-2 wrap-anywhere">
            <div className="grid aspect-square place-items-center rounded-xl bg-gradient-to-br from-red-600 to-rose-900 text-4xl text-white">♥</div>
            <p className="text-[13px] font-medium">Me gusta</p>
          </Link>
          {lists.map((p) => (
            <Link key={p.id} href={`/musica/youtube/lista/${p.id}`} className="group grid min-w-0 grid-cols-1 gap-2 wrap-anywhere">
              {/* eslint-disable-next-line @next/next/no-img-element -- portada de YouTube */}
              {p.thumb ? <img src={p.thumb} alt="" className="aspect-square w-full rounded-xl object-cover transition-transform group-hover:scale-105" /> : <div className="aspect-square rounded-xl bg-muted" />}
              <div>
                <p className="truncate text-[13px] font-medium">{p.title}</p>
                <p className="text-xs text-muted-foreground">{p.count} canciones</p>
              </div>
            </Link>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">Gratis con un límite diario de YouTube (unas 100 búsquedas al día; ver tus listas casi no gasta). Puede salir publicidad si no tienes YouTube Premium.</p>
      </section>
    </>
  );
}

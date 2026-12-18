import { requireUser } from "@/lib/auth";
import { env } from "@/lib/env";
import { disconnectSpotify } from "@/lib/actions/music";
import { spotifyAccount } from "@/lib/spotify";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Conexión con Spotify" };

const ERRORS: Record<string, string> = { denied: "Cancelaste el permiso en Spotify.", state: "La conexión caducó; inténtalo otra vez.", off: "Falta configurar la app de Spotify en el servidor.", token: "Spotify no aceptó la conexión; inténtalo otra vez.", premium: "Spotify no da acceso a su API a esta cuenta: hoy exige Spotify Premium para apps de desarrollador." };

export default async function SpotifyConn({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { user } = await requireUser();
  const [acc, sp] = await Promise.all([spotifyAccount(user.id), searchParams]);
  const ready = !!env().SPOTIFY_CLIENT_ID;
  return (
    <>
      <PageHeader title="Conexión con Spotify" />
      <Card>
        <CardContent className="grid gap-3 pt-5 text-[13px]">
          {sp.error && <p className="text-xs text-destructive">{ERRORS[sp.error] ?? "No se pudo conectar."}</p>}
          {acc ? (
            <div className="flex flex-wrap items-center gap-3">
              <span className="size-2 rounded-full bg-success" /> Conectado como <b>{acc.account}</b>
              <form action={disconnectSpotify} className="ml-auto">
                <Button variant="ghost" size="sm" className="text-muted-foreground">
                  Desconectar
                </Button>
              </form>
            </div>
          ) : ready ? (
            <a href="/api/auth/spotify" className="w-fit rounded-full bg-emerald-500 px-5 py-2 text-sm font-medium text-black hover:bg-emerald-400">
              Conectar Spotify
            </a>
          ) : (
            <p className="text-muted-foreground">La app de Spotify aún no está configurada en el servidor.</p>
          )}
          <p className="text-xs text-muted-foreground">Ver lo que suena, tus playlists y buscar funciona con cualquier cuenta. Controlar la reproducción (play, pausa, saltar, cambiar de dispositivo) y escuchar dentro de Matrix requiere Spotify Premium.</p>
        </CardContent>
      </Card>
    </>
  );
}

import { requireUser } from "@/lib/auth";
import { githubFor, type GhEvent } from "@/lib/github";
import { gitTerrain } from "@/lib/git-activity";
import { PageHeader } from "@/components/ui/page-header";
import { ConnectGithub } from "@/components/github/connect";
import { ActivityTerrain } from "@/components/arc/blocks/activity-terrain/activity-terrain";

export const metadata = { title: "Actividad en Git" };

export default async function GitActivityPage() {
  const { user } = await requireUser();
  const gh = await githubFor(user.id);
  if (!gh) return (<><PageHeader title="Actividad en Git" /><ConnectGithub /></>);
  const me = await gh.me();
  // GitHub da como mucho 300 eventos (3 páginas) de los últimos 90 días.
  const pages = await Promise.all([1, 2, 3].map((p) => gh.events(me.login, p).catch(() => [] as GhEvent[])));
  const { metrics, repos, from } = gitTerrain(pages.flat());
  const fmt = (d: Date) => d.toLocaleDateString("es-DO", { day: "numeric", month: "short", timeZone: "America/Santo_Domingo" });
  const total = metrics.reduce((s, m) => s + m.total, 0);
  return (
    <>
      <PageHeader title="Actividad en Git" description={`Tus commits, pull requests e issues de las últimas 4 semanas en ${repos} ${repos === 1 ? "repositorio" : "repositorios"}, por día y hora.`} />
      {total === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">Sin actividad en GitHub en las últimas 4 semanas.</p>
      ) : (
        <div style={{ "--accent": "var(--brand)" } as React.CSSProperties}><ActivityTerrain metrics={metrics} title={`@${me.login}`} period={`${fmt(from)} – hoy · 4 semanas superpuestas · hora de Santo Domingo`} /></div>
      )}
    </>
  );
}

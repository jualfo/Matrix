import { HaError, haStates, haStatus } from "@/lib/ha/client";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { RunButton } from "@/components/casa/forms";

export const metadata = { title: "Escenas y automatizaciones" };

export default async function AutomationsPage() {
  const st = await haStatus();
  let states: Awaited<ReturnType<typeof haStates>> = [];
  let error: string | null = null;
  if (st.connected) {
    try {
      states = await haStates();
    } catch (e) {
      error = e instanceof HaError ? e.message : "No se pudo leer Home Assistant";
    }
  }
  const of = (d: string) => states.filter((s) => s.entity_id.startsWith(`${d}.`)).sort((a, b) => String(a.attributes.friendly_name).localeCompare(String(b.attributes.friendly_name)));
  const name = (s: (typeof states)[number]) => String(s.attributes.friendly_name ?? s.entity_id);
  const when = (v: unknown) => (v ? new Date(String(v)).toLocaleString("es-DO", { timeZone: "America/Santo_Domingo", dateStyle: "short", timeStyle: "short" }) : "nunca");
  return (
    <>
      <PageHeader title="Escenas y automatizaciones" />
      {error && <p className="mb-4 text-sm text-destructive">{error}</p>}
      {!st.connected && <p className="text-sm text-muted-foreground">Conecta Home Assistant primero.</p>}
      {st.connected && !error && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Escenas y scripts</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border">
              {[...of("scene"), ...of("script")].map((s) => (
                <div key={s.entity_id} className="flex items-center gap-3 py-2 text-[13px]">
                  <Badge>{s.entity_id.startsWith("scene.") ? "Escena" : "Script"}</Badge>
                  <span className="min-w-0 flex-1 wrap-anywhere">{name(s)}</span>
                  <RunButton domain={s.entity_id.split(".")[0]} service="turn_on" entity={s.entity_id} label="Activar" />
                </div>
              ))}
              {!of("scene").length && !of("script").length && <p className="py-4 text-xs text-muted-foreground">Sin escenas ni scripts.</p>}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Automatizaciones</CardTitle>
            </CardHeader>
            <CardContent className="divide-y divide-border">
              {of("automation").map((s) => (
                <div key={s.entity_id} className="flex flex-wrap items-center gap-3 py-2 text-[13px]">
                  <span className={`size-2 rounded-full ${s.state === "on" ? "bg-success" : "bg-muted-foreground"}`} />
                  <span className="min-w-0 flex-[1_1_13rem] wrap-anywhere">
                    <span className="block wrap-anywhere">{name(s)}</span>
                    <span className="text-[11px] text-muted-foreground">Última vez: {when(s.attributes.last_triggered)}</span>
                  </span>
                  <div className="ml-auto flex items-center gap-2">
                    <RunButton domain="automation" service="trigger" entity={s.entity_id} label="Ejecutar" variant="ghost" />
                    <RunButton domain="automation" service={s.state === "on" ? "turn_off" : "turn_on"} entity={s.entity_id} label={s.state === "on" ? "Desactivar" : "Activar"} />
                  </div>
                </div>
              ))}
              {!of("automation").length && <p className="py-4 text-xs text-muted-foreground">Sin automatizaciones.</p>}
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}

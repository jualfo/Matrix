import { HaError, alexaTargets, haStates, haStatus } from "@/lib/ha/client";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AlexaForm } from "@/components/casa/forms";
import { requirePermission } from "@/lib/auth";
import { Forbidden } from "@/components/forbidden";

export const metadata = { title: "Alexa" };

export default async function AlexaPage() {
  if (!(await requirePermission("infra.manage"))) return <Forbidden what="Casa" />;
  const st = await haStatus();
  let speakers: { service: string; label: string }[] = [];
  let echos: { id: string; name: string }[] = [];
  let error: string | null = null;
  if (st.connected) {
    try {
      const [t, states] = await Promise.all([alexaTargets(), haStates()]);
      speakers = t;
      echos = states
        .filter((s) => s.entity_id.startsWith("media_player.") && ("last_called" in s.attributes || /echo|alexa/i.test(String(s.attributes.friendly_name ?? s.entity_id))))
        .map((s) => ({ id: s.entity_id, name: String(s.attributes.friendly_name ?? s.entity_id) }));
    } catch (e) {
      error = e instanceof HaError ? e.message : "No se pudo leer Home Assistant";
    }
  }
  return (
    <>
      <PageHeader title="Alexa" description="Haz que tus Alexa digan algo o cumplan una orden, desde Matrix." />
      <Card className="max-w-2xl">
        <CardHeader>
          <div>
            <CardTitle>Enviar a Alexa</CardTitle>
            <CardDescription>Usa la integración Alexa Media Player de tu Home Assistant. Se escucha en voz alta en casa: no envíes nada personal.</CardDescription>
          </div>
        </CardHeader>
        <CardContent>{error ? <p className="text-sm text-destructive">{error}</p> : st.connected ? <AlexaForm speakers={speakers} echos={echos} /> : <p className="text-sm text-muted-foreground">Conecta Home Assistant primero.</p>}</CardContent>
      </Card>
    </>
  );
}

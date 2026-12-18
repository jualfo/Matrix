import { revalidatePath } from "next/cache";
import { authorize, requireUser } from "@/lib/auth";
import { mailAccountsFor, unifiedCounts } from "@/lib/mail";
import { cancelQueued, outbox } from "@/lib/mail/outbox";
import { MailShell } from "@/components/mail/mail-shell";
import { DeleteForm } from "@/components/ui/confirm-delete";
import { Button } from "@/components/ui/button";

async function cancel(data: FormData) {
  "use server";
  const { user } = await authorize();
  await cancelQueued(user.id, String(data.get("key")));
  revalidatePath("/correo/programados");
}

export default async function ScheduledPage() {
  const { user } = await requireUser();
  const accounts = await mailAccountsFor(user.id);
  const [counts, items] = await Promise.all([unifiedCounts(accounts), outbox(user.id)]);
  return <MailShell accounts={accounts} counts={counts}>
    <h1 className="mb-4 text-lg font-semibold">Programados</h1>
    {!items.length && <p className="text-sm text-muted-foreground">No hay envíos pendientes.</p>}
    {items.map(item => <article key={item.key} className="mb-2 flex flex-wrap items-center gap-3 rounded-xl border p-4">
      <div className="min-w-0 flex-1 basis-56 text-sm [overflow-wrap:anywhere]">
        <h2 className="font-medium">{item.subject}</h2>
        <p>Para {item.to}</p>
        <p className="text-xs text-muted-foreground">{new Date(item.time).toLocaleString("es-DO", { timeZone: "America/Santo_Domingo", dateStyle: "medium", timeStyle: "short" })} · Hora de Santo Domingo</p>
        {item.status === "failed" && <p role="alert">Envío sin confirmar. Revisa Enviados antes de reenviar.</p>}
        {item.status === "sending" && <p>Envío en curso o sin confirmar.</p>}
      </div>
      {item.status !== "sending" && <DeleteForm action={cancel} title={item.status === "pending" ? "¿Cancelar envío?" : "¿Quitar aviso?"}>
        <input type="hidden" name="key" value={item.key} />
        <Button variant="outline" size="sm">{item.status === "pending" ? "Cancelar envío" : "Quitar aviso"}</Button>
      </DeleteForm>}
    </article>)}
  </MailShell>;
}

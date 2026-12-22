import { getBillingSettings } from "@/lib/billing/settings";
import { env } from "@/lib/env";
import { openRequestLink, uploadsFor } from "@/lib/files/requests";
import { RequestUpload } from "@/components/files/request-upload";

export const dynamic = "force-dynamic";
export const metadata = { title: "Enviar documentos", robots: { index: false, follow: false } };

const longDate = (d: Date) => new Intl.DateTimeFormat("es-DO", { dateStyle: "long", timeZone: "America/Santo_Domingo" }).format(d);

function Shell({ who, children }: { who: string; children: React.ReactNode }) {
  return (
    <main className="min-h-dvh bg-[var(--surface-muted,#f5f7f8)]">
      <header className="bg-[#163031] text-white">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- logo de la marca */}
          <img src="/marca/logo.png" alt="" width={36} height={36} className="size-9" />
          <div className="min-w-0">
            <p className="truncate font-semibold">{who}</p>
            <p className="text-xs uppercase tracking-wide text-[#6bfdd9]">Envío de documentos</p>
          </div>
        </div>
      </header>
      <div className="mx-auto max-w-2xl p-4 md:py-8">{children}</div>
    </main>
  );
}

/** Página pública donde el cliente sube los documentos que se le pidieron. El enlace es único y vence. */
export default async function RequestPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const { closed, req } = await openRequestLink(token);
  const s = await getBillingSettings();
  const who = s.nombreComercial || s.razonSocial || "Matrix";
  if (closed || !req)
    return (
      <Shell who={who}>
        <div className="rounded-[var(--radius-panel)] border border-border bg-[var(--surface,#fff)] p-6 text-center">
          <p className="font-medium">{closed}</p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{who} · juliojimenezdev.com · 829-452-3486</p>
        </div>
      </Shell>
    );
  const files = await uploadsFor([req.id]);
  return (
    <Shell who={who}>
      <div className="mb-5 grid gap-2">
        <h1 className="text-2xl font-semibold">{req.title}</h1>
        <p className="text-[15px] leading-relaxed text-[var(--text-secondary)]">
          {req.message?.trim() || `${req.recipientName ? `Hola ${req.recipientName.split(" ")[0]}, n` : "N"}ecesitamos que nos envíes estos documentos. Súbelos desde aquí; no necesitas crear cuenta.`}
        </p>
        <p className="text-sm text-[var(--text-secondary)]">Disponible hasta el {longDate(req.expiresAt)} · Los archivos llegan de forma privada a {who}.</p>
      </div>
      <RequestUpload token={token} items={req.items} maxMb={env().MATRIX_MAX_UPLOAD_MB} completed={req.status === "completed"} uploaded={files.map((f) => ({ id: f.id, name: f.name, size: f.size, item: f.requestItem ?? "" }))} />
      <p className="mt-6 text-center text-xs text-[var(--text-secondary)]">
        ¿Dudas? Escríbenos por <a className="underline" href="https://wa.me/18294523486">WhatsApp al 829-452-3486</a> o visita <a className="underline" href="https://juliojimenezdev.com">juliojimenezdev.com</a>.
      </p>
    </Shell>
  );
}

import Link from "next/link";
import { AlertTriangle, Inbox, PenSquare, Search } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { mailAccountsFor, unifiedList, type MailFolder } from "@/lib/mail";
import { PageHeader } from "@/components/ui/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/ui/empty";
import { MailList } from "@/components/mail/mail-list";

export const metadata = { title: "Correo" };

const FOLDERS: Record<MailFolder, string> = {
  inbox: "Bandeja unificada",
  unread: "No leídos",
  starred: "Destacados",
  sent: "Enviados",
  archive: "Archivados",
  trash: "Papelera",
};

export default async function MailPage({ searchParams }: { searchParams: Promise<{ carpeta?: string; cuenta?: string; q?: string; mas?: string }> }) {
  const { user } = await requireUser();
  const sp = await searchParams;
  const folder = (sp.carpeta && sp.carpeta in FOLDERS ? sp.carpeta : "inbox") as MailFolder;
  const all = await mailAccountsFor(user.id);

  if (!all.length) {
    return (
      <>
        <PageHeader title="Correo" />
        <EmptyState
          icon={Inbox}
          title="Conecta tus correos"
          description="Une tus Gmail y los correos de tus dominios en una sola bandeja."
          action={
            <Button asChild>
              <Link href="/correo/cuentas">Conectar una cuenta</Link>
            </Button>
          }
        />
      </>
    );
  }

  const accounts = sp.cuenta ? all.filter((a) => a.id === sp.cuenta) : all;
  let cursors: Record<string, string> | undefined;
  try {
    cursors = sp.mas ? JSON.parse(Buffer.from(sp.mas, "base64url").toString("utf8")) : undefined;
  } catch {}
  const page = await unifiedList(accounts, { folder, query: sp.q, cursors });
  const meta = Object.fromEntries(all.map((a) => [a.id, { email: a.email, color: a.color }]));
  const qs = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    const merged = { carpeta: folder === "inbox" ? undefined : folder, cuenta: sp.cuenta, q: sp.q, ...extra };
    for (const [k, v] of Object.entries(merged)) if (v) p.set(k, v);
    const s = p.toString();
    return s ? `/correo?${s}` : "/correo";
  };
  const self = qs({ mas: sp.mas });

  return (
    <>
      <PageHeader
        title={FOLDERS[folder]}
        actions={
          <Button asChild>
            <Link href="/correo/redactar">
              <PenSquare /> Redactar
            </Link>
          </Button>
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <form className="relative w-full max-w-sm" action="/correo">
          {folder !== "inbox" && <input type="hidden" name="carpeta" value={folder} />}
          {sp.cuenta && <input type="hidden" name="cuenta" value={sp.cuenta} />}
          <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input name="q" defaultValue={sp.q} placeholder="Buscar en todas las cuentas…" className="pl-8" />
        </form>
        <div className="flex flex-wrap gap-1.5">
          <Link href={qs({ cuenta: undefined })} className={`rounded-full border px-2.5 py-1 text-xs ${!sp.cuenta ? "border-foreground" : "border-border text-muted-foreground"}`}>
            Todas
          </Link>
          {all.map((a) => (
            <Link
              key={a.id}
              href={qs({ cuenta: a.id })}
              className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs ${sp.cuenta === a.id ? "border-foreground" : "border-border text-muted-foreground"}`}
            >
              <span className="size-2 rounded-full" style={{ background: a.color }} />
              {a.email}
              {a.lastError && <AlertTriangle className="size-3 text-destructive" />}
            </Link>
          ))}
        </div>
      </div>
      {page.errors.length > 0 && (
        <div className="mb-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {page.errors.map((e) => (
            <p key={e.accountId}>
              {e.label}: {e.message} · <Link href="/correo/cuentas" className="underline">revisar cuenta</Link>
            </p>
          ))}
        </div>
      )}
      <Card className="overflow-hidden">
        {page.messages.length ? (
          <MailList messages={page.messages} accounts={meta} back={self} />
        ) : (
          <p className="py-12 text-center text-sm text-muted-foreground">No hay mensajes aquí.</p>
        )}
      </Card>
      {Object.keys(page.cursors).length > 0 && (
        <div className="mt-3 flex justify-center">
          <Button asChild variant="outline" size="sm">
            <Link href={qs({ mas: Buffer.from(JSON.stringify(page.cursors)).toString("base64url") })}>Más antiguos</Link>
          </Button>
        </div>
      )}
    </>
  );
}

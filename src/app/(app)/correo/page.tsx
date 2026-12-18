import { mailFilters, type MailFilters } from "@/lib/mail/search";
import { ThreadNav } from "@/components/mail/thread-nav";
import { MailReader } from "@/components/mail/mail-reader";
import Link from "next/link";
import { Inbox } from "lucide-react";
import { requireUser } from "@/lib/auth";
import { mailAccountsFor, unifiedCounts, unifiedList } from "@/lib/mail";
import { FOLDER_META, mailHref, TAB_META } from "@/lib/mail/folders";
import { MAIL_CATEGORIES, type MailCategory, type MailFolder } from "@/lib/mail/types";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty";
import { MailShell } from "@/components/mail/mail-shell";
import { MailTable } from "@/components/mail/mail-table";
import { CategoryTabs } from "@/components/mail/category-tabs";

export const metadata = { title: "Correo" };
const PAGE = 50;

type Search = MailFilters & { leer?: string; carpeta?: string; tab?: string; cuenta?: string; etiqueta?: string; q?: string; pag?: string; noleidos?: string };

export default async function MailPage({ searchParams }: { searchParams: Promise<Search> }) {
  const { user } = await requireUser();
  const sp = await searchParams;
  const all = await mailAccountsFor(user.id);
  if (!all.length) {
    return (
      <div className="p-6">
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
      </div>
    );
  }

  const folder = (sp.carpeta && sp.carpeta in FOLDER_META ? sp.carpeta : "inbox") as MailFolder;
  const tab = (MAIL_CATEGORIES.includes(sp.tab as MailCategory) ? sp.tab : "primary") as MailCategory;
  const accounts = sp.cuenta ? all.filter((a) => a.id === sp.cuenta) : all;
  // Pila de cursores para ir adelante y atrás.
  let stack: Record<string, string>[] = [];
  try {
    stack = sp.pag ? JSON.parse(Buffer.from(sp.pag, "base64url").toString("utf8")) : [];
  } catch {}
  const filters = mailFilters(sp);
  const searching = !!sp.q || Object.values(filters).some(Boolean);
  const [page, counts] = await Promise.all([
    unifiedList(accounts, {
      folder: sp.etiqueta ? "all" : searching ? "all" : folder,
      category: folder === "inbox" && !searching && !sp.etiqueta ? tab : undefined,
      labelId: sp.etiqueta,
      unreadOnly: sp.noleidos === "1",
      query: sp.q, filters,
      cursors: stack.at(-1),
      // Con varias cuentas se reparte la página para no saltarse correos al paginar.
      limit: accounts.length > 1 ? Math.max(15, Math.ceil(PAGE / accounts.length)) : PAGE,
    }),
    unifiedCounts(all),
  ]);
  const selected = page.messages.find(m => m.id === sp.leer);
  const meta = Object.fromEntries(all.map((a) => [a.id, { email: a.email, color: a.color }]));
  const base = { carpeta: folder === "inbox" ? undefined : folder, tab: tab === "primary" ? undefined : tab, cuenta: sp.cuenta, etiqueta: sp.etiqueta, q: sp.q, ...filters };
  const enc = (s: Record<string, string>[]) => (s.length ? Buffer.from(JSON.stringify(s)).toString("base64url") : undefined);
  const self = mailHref({ ...base, pag: enc(stack) });
  const next = Object.keys(page.cursors).length ? mailHref({ ...base, pag: enc([...stack, page.cursors]) }) : undefined;
  const prev = stack.length ? mailHref({ ...base, pag: enc(stack.slice(0, -1)) }) : undefined;
  const label = sp.etiqueta ? counts.labels.find((l) => l.id === sp.etiqueta)?.name : undefined;
  const title = searching && !sp.q ? "Resultados filtrados" : searching ? `Resultados de «${sp.q}»` : label ?? (folder === "inbox" ? null : FOLDER_META[folder].label);

  return (
    <MailShell accounts={all} counts={counts} current={folder} cuenta={sp.cuenta} etiqueta={sp.etiqueta} q={sp.q} filters={filters}>
      {page.errors.length > 0 && (
        <div className="mb-3 rounded-xl border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {page.errors.map((e) => (
            <p key={e.accountId}>
              {e.label}: {e.message} ·{" "}
              <Link href="/correo/cuentas" className="underline">
                revisar cuenta
              </Link>
            </p>
          ))}
        </div>
      )}
      {title && <h1 className="mb-3 text-lg font-semibold [overflow-wrap:anywhere]">{title}</h1>}
      {folder === "inbox" && !searching && !sp.etiqueta && <div className={selected ? "hidden xl:block" : ""}><CategoryTabs current={tab} counts={counts} cuenta={sp.cuenta} /></div>}
      <div className={selected ? "grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(19rem,38%)_minmax(0,1fr)]" : ""}>
      <div className={selected ? "hidden min-w-0 xl:block xl:max-h-[70dvh] xl:overflow-y-auto" : ""}>
      <MailTable
        key={self}
        active={selected?.id}
        messages={page.messages}
        accounts={meta}
        back={self}
        total={page.total}
        from={stack.length * PAGE}
        next={next}
        prev={prev}
        showCategory={folder !== "inbox" || searching}
      />
      </div>
      {selected && <section key={selected.id} aria-label="Lectura" className="min-w-0 xl:max-h-[70dvh] xl:overflow-y-auto xl:rounded-2xl xl:border xl:border-border xl:p-4">
        <ThreadNav rows={page.messages} selected={selected} back={self} />
        <MailReader id={selected.id} userId={user.id} back={self} />
      </section>}
      </div>
      {folder === "inbox" && !searching && tab !== "primary" && (
        <p className="mt-2 text-center text-[11px] text-muted-foreground">
          {TAB_META[tab].label}: en Gmail se usa su categoría; en correos de dominio Matrix la deduce por el remitente y las cabeceras.
        </p>
      )}
    </MailShell>
  );
}

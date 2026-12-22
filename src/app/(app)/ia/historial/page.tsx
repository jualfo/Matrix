import Link from "next/link";
import { and, desc, eq, like, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { PROVIDERS } from "@/lib/ai/runner";
import { IaShell } from "@/components/ai/ia-shell";
import { HistoryImporter } from "@/components/ai/importer";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn, likeText } from "@/lib/utils";
import { Input } from "@/components/ui/input";

export const metadata = { title: "Historial de IA" };

const SOURCES = { "": "Todo", matrix: "Matrix", claude_ai: "claude.ai", chatgpt: "ChatGPT", gemini: "Gemini" } as const;
const PAGE = 50;

export default async function HistoryPage({ searchParams }: { searchParams: Promise<{ q?: string; origen?: string; pag?: string }> }) {
  const { user } = await requireUser();
  const sp = await searchParams;
  const q = (sp.q ?? "").trim();
  const origen = (sp.origen ?? "") in SOURCES ? (sp.origen ?? "") : "";
  const page = Math.max(0, Number(sp.pag ?? 0) || 0);
  const conds: SQL[] = [eq(schema.aiConversations.userId, user.id)];
  if (origen) conds.push(eq(schema.aiConversations.source, origen as "matrix"));
  if (q)
    conds.push(
      or(
        like(schema.aiConversations.title, `%${likeText(q)}%`),
        sql`EXISTS (SELECT 1 FROM ai_messages m WHERE m.conversation_id = ${schema.aiConversations.id} AND m.content LIKE ${`%${likeText(q)}%`})`,
      )!,
    );
  const [rows, counts] = await Promise.all([
    db()
      .select({ c: schema.aiConversations, n: sql<number>`(SELECT COUNT(*) FROM ai_messages m WHERE m.conversation_id = ${schema.aiConversations.id})` })
      .from(schema.aiConversations)
      .where(and(...conds))
      .orderBy(desc(schema.aiConversations.updatedAt))
      .limit(PAGE + 1)
      .offset(page * PAGE),
    db()
      .select({ source: schema.aiConversations.source, n: sql<number>`COUNT(*)` })
      .from(schema.aiConversations)
      .where(eq(schema.aiConversations.userId, user.id))
      .groupBy(schema.aiConversations.source),
  ]);
  const more = rows.length > PAGE;
  const href = (p: Record<string, string | number | undefined>) => {
    const u = new URLSearchParams();
    const all = { q, origen, ...p };
    Object.entries(all).forEach(([k, v]) => {
      if (v !== undefined && String(v) !== "" && String(v) !== "0") u.set(k, String(v));
    });
    return `/ia/historial${u.size ? `?${u}` : ""}`;
  };
  return (
    <IaShell userId={user.id}>
      <div className="mx-auto w-full max-w-5xl overflow-y-auto px-4 py-5 md:px-6 md:py-6">
        <PageHeader title="Historial" description="Tus conversaciones de Matrix y las que importes de claude.ai, ChatGPT y Gemini, en un solo sitio. Puedes seguir cualquiera desde aquí." />
        <div className="grid gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Importar historial</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-xs text-muted-foreground">
              <ul className="grid gap-1">
                <li>
                  <b className="text-foreground">Claude:</b> claude.ai › Ajustes › Privacidad › Exportar datos. Te llega un enlace por correo con un .zip.
                </li>
                <li>
                  <b className="text-foreground">ChatGPT:</b> chatgpt.com › Ajustes › Controles de datos › Exportar datos. También llega un .zip por correo.
                </li>
                <li>
                  <b className="text-foreground">Gemini:</b> takeout.google.com › solo «Mi actividad» › formato JSON › Gemini Apps.
                </li>
              </ul>
              <HistoryImporter />
              <p>Si vuelves a importar más adelante, las conversaciones que ya estaban se actualizan; no se duplican.</p>
            </CardContent>
          </Card>
          <form action="/ia/historial" className="flex flex-wrap items-center gap-2">
            <Input name="q" defaultValue={q} placeholder="Buscar en títulos y mensajes…" className="h-9 min-w-56 flex-1" />
            {origen && <input type="hidden" name="origen" value={origen} />}
            <div className="flex flex-wrap gap-1 text-xs">
              {Object.entries(SOURCES).map(([k, l]) => {
                const n = k ? Number(counts.find((c) => c.source === k)?.n ?? 0) : counts.reduce((a, c) => a + Number(c.n), 0);
                return (
                  <Link key={k} href={href({ origen: k, pag: 0 })} className={cn("rounded-full border px-3 py-1", origen === k ? "border-primary bg-primary/10" : "border-border text-muted-foreground")}>
                    {l} {n ? <span className="tabular-nums opacity-70">{n.toLocaleString("es-DO")}</span> : null}
                  </Link>
                );
              })}
            </div>
          </form>
          <Card className="divide-y divide-border">
            {rows.slice(0, PAGE).map(({ c, n }) => (
              <Link key={c.id} href={`/ia/${c.id}`} className="flex items-center gap-3 px-4 py-2.5 text-[13px] hover:bg-accent/40">
                <span className="size-2 shrink-0 rounded-full" style={{ background: PROVIDERS[c.provider].color }} />
                <span className="min-w-0 flex-1 truncate">{c.title}</span>
                <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">{SOURCES[c.source]}</span>
                <span className="w-16 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{Number(n)} msj.</span>
                <span className="w-24 shrink-0 text-right text-xs text-muted-foreground">{c.updatedAt.toLocaleDateString("es-DO", { timeZone: "America/Santo_Domingo" })}</span>
              </Link>
            ))}
            {!rows.length && <p className="p-8 text-center text-sm text-muted-foreground">Nada por aquí todavía.</p>}
          </Card>
          <div className="flex justify-between text-xs">
            {page > 0 ? <Link href={href({ pag: page - 1 })}>← Más recientes</Link> : <span />}
            {more && <Link href={href({ pag: page + 1 })}>Más antiguas →</Link>}
          </div>
        </div>
      </div>
    </IaShell>
  );
}

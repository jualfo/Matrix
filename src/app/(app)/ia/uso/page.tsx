import { and, eq, gte, sql } from "drizzle-orm";
import { db, schema } from "@/db";
import { requireUser } from "@/lib/auth";
import { PROVIDERS } from "@/lib/ai/runner";
import { fmtReset, planQuotas } from "@/lib/ai/quota";
import { AI_PROVIDERS } from "@/db/schema";
import { addDays, todayLocal } from "@/lib/dates";
import { IaShell } from "@/components/ai/ia-shell";
import { PageHeader } from "@/components/ui/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export const metadata = { title: "Uso de IA" };

export default async function UsagePage() {
  const { user } = await requireUser();
  const from = addDays(todayLocal(), -29);
  const rows = await db()
    .select({
      day: sql<string>`DATE(${schema.aiMessages.createdAt})`,
      provider: schema.aiMessages.provider,
      msgs: sql<number>`COUNT(*)`,
      errors: sql<number>`SUM(CASE WHEN ${schema.aiMessages.error} IS NULL THEN 0 ELSE 1 END)`,
      input: sql<number>`COALESCE(SUM(${schema.aiMessages.inputTokens}),0)`,
      output: sql<number>`COALESCE(SUM(${schema.aiMessages.outputTokens}),0)`,
      cost: sql<number>`COALESCE(SUM(${schema.aiMessages.costUsd}),0)`,
      ms: sql<number>`COALESCE(AVG(${schema.aiMessages.durationMs}),0)`,
    })
    .from(schema.aiMessages)
    .innerJoin(schema.aiConversations, eq(schema.aiMessages.conversationId, schema.aiConversations.id))
    .where(and(eq(schema.aiConversations.userId, user.id), eq(schema.aiMessages.role, "assistant"), gte(schema.aiMessages.createdAt, new Date(`${from}T04:00:00Z`))))
    .groupBy(sql`DATE(${schema.aiMessages.createdAt})`, schema.aiMessages.provider);

  const days = Array.from({ length: 30 }, (_, i) => addDays(from, i));
  const byProv = AI_PROVIDERS.map((p) => {
    const r = rows.filter((x) => x.provider === p);
    const sum = (k: "msgs" | "errors" | "input" | "output" | "cost") => r.reduce((n, x) => n + Number(x[k] ?? 0), 0);
    return { p, msgs: sum("msgs"), errors: sum("errors"), input: sum("input"), output: sum("output"), cost: sum("cost"), avgMs: r.length ? r.reduce((n, x) => n + Number(x.ms), 0) / r.length : 0 };
  });
  const max = Math.max(1, ...days.map((d) => rows.filter((r) => String(r.day).slice(0, 10) === d).reduce((n, r) => n + Number(r.msgs), 0)));

  const quotas = await planQuotas();
  return (
    <IaShell userId={user.id}>
      <div className="mx-auto w-full max-w-5xl overflow-y-auto px-4 py-5 md:px-6 md:py-6">
        <PageHeader title="Uso de IA" description="Últimos 30 días. Con suscripción no pagas por token: el «coste equivalente» es lo que costaría por API, como referencia." />
        <div className="grid gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Límites de tus planes</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-5 md:grid-cols-3">
              {quotas.map((q) => (
                <div key={q.provider} className="grid content-start gap-2.5">
                  <p className="flex items-center gap-2 text-sm font-medium">
                    <span className="size-2.5 rounded-full" style={{ background: PROVIDERS[q.provider].color }} /> {PROVIDERS[q.provider].label}
                    {q.plan && <span className="rounded bg-muted px-1.5 py-px text-[11px] font-normal text-muted-foreground">{q.plan}</span>}
                  </p>
                  {q.account && <p className="-mt-1.5 truncate text-xs text-muted-foreground">{q.account}</p>}
                  {q.windows.map((w) => (
                    <div key={w.label} className="grid gap-1">
                      <div className="flex text-xs">
                        <span>{w.label}</span>
                        <span className="ml-auto tabular-nums text-muted-foreground">{Math.round(w.usedPercent)}% usado</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-muted">
                        <div className="h-full rounded-full" style={{ width: `${Math.min(100, w.usedPercent)}%`, background: w.usedPercent >= 90 ? "var(--destructive)" : w.usedPercent >= 70 ? "var(--warning)" : PROVIDERS[q.provider].color }} />
                      </div>
                      <span className="text-[11px] text-muted-foreground">{fmtReset(w.resetsAt)}</span>
                    </div>
                  ))}
                  {q.error && <p className="text-xs text-muted-foreground">{q.error}</p>}
                  {q.note && <p className="text-xs text-muted-foreground">{q.note}</p>}
                </div>
              ))}
            </CardContent>
          </Card>
          <div className="grid gap-3 sm:grid-cols-3">
            {byProv.map((b) => (
              <Card key={b.p} className="p-4">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <span className="size-2.5 rounded-full" style={{ background: PROVIDERS[b.p].color }} /> {PROVIDERS[b.p].label}
                </p>
                <p className="mt-2 text-2xl font-semibold tabular-nums">{b.msgs}</p>
                <p className="text-xs text-muted-foreground">respuestas{b.errors ? ` · ${b.errors} con error` : ""}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {b.input.toLocaleString("es-DO")} tokens de entrada · {b.output.toLocaleString("es-DO")} de salida
                </p>
                <p className="text-xs text-muted-foreground">
                  {b.avgMs ? `${(b.avgMs / 1000).toFixed(1)} s de media` : "—"}
                  {b.cost ? ` · equivale a US$${b.cost.toFixed(2)}` : ""}
                </p>
              </Card>
            ))}
          </div>
          <Card>
            <CardHeader>
              <CardTitle>Respuestas por día</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex h-40 items-end gap-1">
                {days.map((d) => {
                  const dayRows = rows.filter((r) => String(r.day).slice(0, 10) === d);
                  return (
                    <div key={d} className="flex flex-1 flex-col-reverse" title={`${d}: ${dayRows.map((r) => `${PROVIDERS[r.provider!]?.label} ${r.msgs}`).join(", ") || "0"}`}>
                      {AI_PROVIDERS.map((p) => {
                        const n = Number(dayRows.find((r) => r.provider === p)?.msgs ?? 0);
                        return n ? <div key={p} style={{ height: `${(n / max) * 150}px`, background: PROVIDERS[p].color }} className="w-full first:rounded-b last:rounded-t" /> : null;
                      })}
                    </div>
                  );
                })}
              </div>
              <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
                <span>{days[0]}</span>
                <span>{days.at(-1)}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </IaShell>
  );
}

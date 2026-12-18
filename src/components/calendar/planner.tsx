"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { AlertTriangle, CalendarCheck2, Clock, Loader2, Sparkles } from "lucide-react";
import { planCommit, planPreview, type PlanResult } from "@/lib/actions/planning";
import { Button } from "@/components/ui/button";
import { Field, Select } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const TZ = "America/Santo_Domingo";
const dayFmt = new Intl.DateTimeFormat("es-DO", { timeZone: TZ, weekday: "long", day: "numeric", month: "short" });
const timeFmt = new Intl.DateTimeFormat("es-DO", { timeZone: TZ, hour: "numeric", minute: "2-digit" });
const hrs = (ms: number) => Math.round((ms / 3_600_000) * 100) / 100;

export function Planner({ projects }: { projects: { id: string; name: string }[] }) {
  const [opts, setOpts] = useState({ days: 5, workStart: 9, workEnd: 18, projectId: "" });
  const [plan, setPlan] = useState<PlanResult | null>(null);
  const [off, setOff] = useState<Set<number>>(new Set());
  const [msg, setMsg] = useState("");
  const [pending, start] = useTransition();

  const run = () =>
    start(async () => {
      setMsg("");
      setOff(new Set());
      setPlan(await planPreview({ ...opts, projectId: opts.projectId || undefined }));
    });
  const commit = () =>
    start(async () => {
      const chosen = plan!.blocks.filter((_, i) => !off.has(i));
      const r = await planCommit(chosen.map(({ taskId, start, end }) => ({ taskId, start, end })));
      if (r && "error" in r && r.error) return setMsg(r.error);
      setMsg(`Listo: ${"created" in r ? r.created : chosen.length} bloques reservados en tu calendario.`);
      setPlan(null);
    });

  const byDay = new Map<string, { i: number; b: PlanResult["blocks"][number] }[]>();
  plan?.blocks.forEach((b, i) => {
    const k = dayFmt.format(b.start);
    if (!byDay.has(k)) byDay.set(k, []);
    byDay.get(k)!.push({ i, b });
  });
  const chosenHours = plan ? plan.blocks.reduce((n, b, i) => n + (off.has(i) ? 0 : hrs(b.end - b.start)), 0) : 0;

  return (
    <div className="grid gap-4">
      <div className="grid gap-3 rounded-xl border border-border p-4 grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] sm:items-end">
        <Field label="Días hábiles">
          <Select value={opts.days} onChange={(e) => setOpts({ ...opts, days: Number(e.target.value) })}>
            {[1, 2, 3, 5, 10].map((d) => (
              <option key={d} value={d}>
                {d === 1 ? "Solo hoy" : d === 5 ? "5 (una semana)" : d === 10 ? "10 (dos semanas)" : d}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Desde">
          <Select value={opts.workStart} onChange={(e) => setOpts({ ...opts, workStart: Number(e.target.value) })}>
            {[7, 8, 9, 10].map((h) => (
              <option key={h} value={h}>
                {h}:00
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Hasta">
          <Select value={opts.workEnd} onChange={(e) => setOpts({ ...opts, workEnd: Number(e.target.value) })}>
            {[16, 17, 18, 19, 20, 21, 22].map((h) => (
              <option key={h} value={h}>
                {h}:00
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Proyecto">
          <Select value={opts.projectId} onChange={(e) => setOpts({ ...opts, projectId: e.target.value })}>
            <option value="">Todos los activos</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
        </Field>
        <Button onClick={run} disabled={pending}>
          {pending && !plan ? <Loader2 className="animate-spin" /> : <Sparkles />} Proponer plan
        </Button>
      </div>

      {msg && <p className="text-sm text-success">{msg}</p>}

      {plan && (
        <>
          {plan.error && (
            <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warning" /> {plan.error}
            </p>
          )}
          {plan.blocks.length === 0 ? (
            <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
              No hay nada que reservar: ninguna tarea abierta tiene horas estimadas, o ya están en tu calendario.
            </p>
          ) : (
            <div className="grid gap-3">
              {[...byDay.entries()].map(([day, list]) => (
                <section key={day} className="rounded-xl border border-border">
                  <header className="flex items-center gap-2 border-b border-border px-4 py-2 text-xs font-medium capitalize">
                    {day}
                    <span className="ml-auto font-normal text-muted-foreground tabular-nums">{list.reduce((n, { b, i }) => n + (off.has(i) ? 0 : hrs(b.end - b.start)), 0)} h</span>
                  </header>
                  <ul className="divide-y divide-border">
                    {list.map(({ b, i }) => (
                      <li key={i} className={cn("flex items-center gap-3 px-4 py-2 text-[13px]", off.has(i) && "opacity-45")}>
                        <input
                          type="checkbox"
                          checked={!off.has(i)}
                          onChange={() =>
                            setOff((s) => {
                              const n = new Set(s);
                              if (n.has(i)) n.delete(i);
                              else n.add(i);
                              return n;
                            })
                          }
                          className="size-4"
                          aria-label={`Reservar ${b.label}`}
                        />
                        <span className="w-28 shrink-0 tabular-nums text-muted-foreground">
                          {timeFmt.format(b.start)}–{timeFmt.format(b.end)}
                        </span>
                        <span className="size-2 shrink-0 rounded-full" style={{ background: b.color }} />
                        <span className="font-mono text-[11px] text-muted-foreground">{b.label}</span>
                        <span className="min-w-0 flex-1 truncate">{b.title}</span>
                        {b.late && <span className="shrink-0 rounded bg-destructive/10 px-1.5 py-0.5 text-[10px] text-destructive">Después de la fecha límite</span>}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
              <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-muted/30 p-3">
                <span className="text-xs text-muted-foreground">
                  {plan.blocks.length - off.size} bloques · {Math.round(chosenHours * 10) / 10} h{plan.account ? ` · en ${plan.account}` : ""}
                </span>
                <Button className="ml-auto" onClick={commit} disabled={pending || !plan.account || off.size === plan.blocks.length}>
                  {pending ? <Loader2 className="animate-spin" /> : <CalendarCheck2 />} Reservar en Google Calendar
                </Button>
              </div>
            </div>
          )}
          {plan.unscheduled.length > 0 && (
            <section className="rounded-xl border border-warning/40 p-3 text-[13px]">
              <p className="mb-1.5 text-xs font-medium">No cabe en estos días</p>
              <ul className="grid gap-1">
                {plan.unscheduled.map((u) => (
                  <li key={u.taskId} className="flex gap-2">
                    <span className="font-mono text-[11px] text-muted-foreground">{u.label}</span>
                    <span className="flex-1 truncate">{u.title}</span>
                    <span className="text-muted-foreground tabular-nums">faltan {u.hoursLeft} h</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {plan.withoutEstimate.length > 0 && (
            <details className="rounded-xl border border-border p-3 text-[13px]">
              <summary className="flex cursor-pointer items-center gap-2 text-xs text-muted-foreground">
                <Clock className="size-3.5" /> {plan.withoutEstimate.length} tareas abiertas sin estimación (no se planifican)
              </summary>
              <ul className="mt-2 grid gap-1">
                {plan.withoutEstimate.map((t) => (
                  <li key={t.taskId}>
                    <Link href={`/proyectos/${t.slug}/tareas?t=${t.taskId}`} className="flex gap-2 hover:underline">
                      <span className="font-mono text-[11px] text-muted-foreground">{t.label}</span>
                      {t.title}
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}

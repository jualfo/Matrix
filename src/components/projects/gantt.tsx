"use client";
import Link from "next/link";
import { useMemo, useOptimistic, useRef, useState, useTransition } from "react";
import { CalendarRange, Diamond, ZoomIn, ZoomOut } from "lucide-react";
import { rescheduleTask } from "@/lib/actions/planning";
import { cn } from "@/lib/utils";

export type GanttTask = {
  id: string;
  label: string;
  title: string;
  status: "todo" | "doing" | "review" | "done";
  startDate: string | null;
  dueDate: string | null;
  estimateHours: number | null;
  color: string;
  href: string;
  group: string;
  parentId: string | null;
};
export type GanttMilestone = { id: string; name: string; dueDate: string; done: boolean; group: string; color: string };

const DAY = 86_400_000;
const toMs = (d: string) => Date.parse(`${d}T00:00:00Z`);
const toDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const todayStr = () => new Date(Date.now() - 4 * 3_600_000).toISOString().slice(0, 10);
const MONTHS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const WD = ["D", "L", "M", "X", "J", "V", "S"];

/** Fechas que dibuja la barra: inicio→límite; sin inicio, se estima por las horas (8 h por día). */
function span(t: GanttTask): [number, number] | null {
  if (!t.startDate && !t.dueDate) return null;
  const end = toMs(t.dueDate ?? t.startDate!);
  const start = t.startDate ? toMs(t.startDate) : end - Math.max(0, Math.ceil((t.estimateHours ?? 8) / 8) - 1) * DAY;
  return [Math.min(start, end), Math.max(start, end)];
}

type Drag = { id: string; mode: "move" | "start" | "end"; x0: number; s0: number; e0: number; dx: number };

export function Gantt({ tasks, milestones = [], canEdit = true }: { tasks: GanttTask[]; milestones?: GanttMilestone[]; canEdit?: boolean }) {
  const [zoom, setZoom] = useState(28);
  const [view, setView] = useOptimistic(tasks, (state: GanttTask[], p: { id: string; startDate: string | null; dueDate: string | null }) => state.map((t) => (t.id === p.id ? { ...t, ...p } : t)));
  const [, start] = useTransition();
  const [drag, setDrag] = useState<Drag | null>(null);
  const [error, setError] = useState("");
  const dragRef = useRef<Drag | null>(null);
  const today = todayStr();

  const dated = view.filter((t) => span(t));
  const undated = view.filter((t) => !span(t) && t.status !== "done");

  const [from, days] = useMemo(() => {
    const spans = dated.map((t) => span(t)!);
    const ms = milestones.map((m) => toMs(m.dueDate));
    const t0 = toMs(today);
    let lo = Math.min(t0 - 7 * DAY, ...spans.map((s) => s[0]), ...ms);
    let hi = Math.max(t0 + 35 * DAY, ...spans.map((s) => s[1]), ...ms);
    lo -= 3 * DAY;
    hi += 7 * DAY;
    // Empieza en lunes.
    const wd = new Date(lo).getUTCDay();
    lo -= ((wd + 6) % 7) * DAY;
    return [lo, Math.min(400, Math.round((hi - lo) / DAY) + 1)];
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se recalcula con las tareas, no con cada arrastre
  }, [tasks, milestones, today]);

  const groups = (() => {
    const map = new Map<string, { color: string; rows: GanttTask[]; milestones: GanttMilestone[] }>();
    const order = [...dated].sort((a, b) => span(a)![0] - span(b)![0]);
    // Subtareas justo debajo de su tarea.
    const parents = order.filter((t) => !t.parentId || !order.some((p) => p.id === t.parentId));
    const rows: GanttTask[] = [];
    for (const p of parents) {
      rows.push(p);
      rows.push(...order.filter((c) => c.parentId === p.id));
    }
    for (const r of rows) {
      if (!map.has(r.group)) map.set(r.group, { color: r.color, rows: [], milestones: [] });
      map.get(r.group)!.rows.push(r);
    }
    for (const m of milestones) {
      if (!map.has(m.group)) map.set(m.group, { color: m.color, rows: [], milestones: [] });
      map.get(m.group)!.milestones.push(m);
    }
    return [...map.entries()];
  })();

  const x = (ms: number) => ((ms - from) / DAY) * zoom;
  const width = days * zoom;

  const onDown = (e: React.PointerEvent, t: GanttTask, mode: Drag["mode"]) => {
    if (!canEdit || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const [s0, e0] = span(t)!;
    const d: Drag = { id: t.id, mode, x0: e.clientX, s0, e0, dx: 0 };
    dragRef.current = d;
    setDrag(d);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = Math.round((e.clientX - d.x0) / zoom);
    if (dx !== d.dx) {
      dragRef.current = { ...d, dx };
      setDrag(dragRef.current);
    }
  };
  const onUp = (t: GanttTask) => {
    const d = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!d || !d.dx) return;
    const [s, en] = shifted(d);
    const next = { id: t.id, startDate: toDay(s), dueDate: toDay(en) };
    start(async () => {
      setView(next);
      setError("");
      const r = await rescheduleTask(next);
      if (r && "error" in r && r.error) setError(r.error);
    });
  };
  const shifted = (d: Drag): [number, number] => {
    const off = d.dx * DAY;
    if (d.mode === "move") return [d.s0 + off, d.e0 + off];
    if (d.mode === "start") return [Math.min(d.s0 + off, d.e0), d.e0];
    return [d.s0, Math.max(d.e0 + off, d.s0)];
  };

  const months: { label: string; left: number; w: number }[] = [];
  for (let i = 0; i < days; i++) {
    const dt = new Date(from + i * DAY);
    if (i === 0 || dt.getUTCDate() === 1) months.push({ label: `${MONTHS[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`, left: i * zoom, w: 0 });
  }
  months.forEach((m, i) => (m.w = (months[i + 1]?.left ?? width) - m.left));
  const LABEL = "clamp(128px, 34vw, 240px)";

  if (!dated.length && !milestones.length)
    return (
      <div className="grid place-items-center gap-2 rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
        <CalendarRange className="size-6" />
        <p>Ponle fecha de inicio o fecha límite a las tareas para verlas en el cronograma.</p>
        {undated.length > 0 && <p className="text-xs">{undated.length} tareas abiertas sin fechas.</p>}
      </div>
    );

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <span>Arrastra una barra para moverla; sus bordes, para cambiar inicio o fin.</span>
        {error && <span className="text-destructive">{error}</span>}
        <div className="ml-auto flex items-center gap-1">
          <button className="rounded-md border border-border p-1.5 hover:bg-accent" onClick={() => setZoom((z) => Math.max(10, z - 6))} aria-label="Alejar">
            <ZoomOut className="size-3.5" />
          </button>
          <button className="rounded-md border border-border p-1.5 hover:bg-accent" onClick={() => setZoom((z) => Math.min(56, z + 6))} aria-label="Acercar">
            <ZoomIn className="size-3.5" />
          </button>
        </div>
      </div>
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <div style={{ width: `calc(${LABEL} + ${width}px)` }} className="relative">
          {/* Cabecera */}
          <div className="sticky top-0 z-20 flex border-b border-border bg-card">
            <div style={{ width: LABEL }} className="sticky left-0 z-30 shrink-0 border-r border-border bg-card px-3 py-2 text-[11px] font-medium text-muted-foreground">
              Tarea
            </div>
            <div className="relative" style={{ width }}>
              <div className="relative h-5 border-b border-border">
                {months.map((m) => (
                  <span key={m.left} className="absolute top-0.5 truncate px-1.5 text-[11px] font-medium capitalize" style={{ left: m.left, width: m.w }}>
                    {m.label}
                  </span>
                ))}
              </div>
              <div className="relative h-5">
                {Array.from({ length: days }, (_, i) => {
                  const dt = new Date(from + i * DAY);
                  const isToday = toDay(from + i * DAY) === today;
                  return (
                    <span key={i} className={cn("absolute top-0.5 text-center text-[10px] tabular-nums text-muted-foreground", isToday && "font-semibold text-foreground")} style={{ left: i * zoom, width: zoom }}>
                      {zoom >= 20 ? dt.getUTCDate() : dt.getUTCDay() === 1 ? dt.getUTCDate() : ""}
                      {zoom >= 40 ? ` ${WD[dt.getUTCDay()]}` : ""}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
          {/* Fondo: fines de semana y hoy */}
          <div className="pointer-events-none absolute bottom-0 top-10" style={{ left: LABEL, width }} aria-hidden>
            {Array.from({ length: days }, (_, i) => {
              const wd = new Date(from + i * DAY).getUTCDay();
              return wd === 0 || wd === 6 ? <div key={i} className="absolute inset-y-0 bg-muted/50" style={{ left: i * zoom, width: zoom }} /> : null;
            })}
            <div className="absolute inset-y-0 w-0.5 bg-destructive/70" style={{ left: x(toMs(today)) + zoom / 2 }} />
          </div>
          {groups.map(([name, g]) => (
            <div key={name}>
              <div className="relative flex border-b border-border bg-muted/30">
                <div style={{ width: LABEL }} className="sticky left-0 z-10 flex shrink-0 items-center gap-2 border-r border-border bg-muted/30 px-3 py-1.5 text-xs font-medium backdrop-blur">
                  <span className="size-2 rounded-full" style={{ background: g.color }} />
                  <span className="truncate">{name}</span>
                </div>
                <div className="relative h-7" style={{ width }}>
                  {g.milestones.map((m) => (
                    <span key={m.id} className="absolute top-1 flex items-center gap-1 whitespace-nowrap text-[10px]" style={{ left: x(toMs(m.dueDate)) + zoom / 2 - 6 }} title={`Hito: ${m.name} · ${m.dueDate}`}>
                      <Diamond className={cn("size-3", m.done ? "fill-success text-success" : "fill-current")} style={m.done ? undefined : { color: g.color }} />
                      <span className="text-muted-foreground">{m.name}</span>
                    </span>
                  ))}
                </div>
              </div>
              {g.rows.map((t) => {
                const d = drag?.id === t.id ? drag : null;
                const [s, en] = d ? shifted(d) : span(t)!;
                const late = t.status !== "done" && t.dueDate && t.dueDate < today;
                return (
                  <div key={t.id} className="relative flex border-b border-border/60 last:border-b-0 hover:bg-accent/30">
                    <Link href={t.href} style={{ width: LABEL }} className={cn("sticky left-0 z-10 flex shrink-0 items-center gap-2 border-r border-border bg-card px-3 py-1.5 text-[12px] hover:underline", t.parentId && "pl-7")}>
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">{t.label}</span>
                      <span className={cn("truncate", t.status === "done" && "text-muted-foreground line-through")}>{t.title}</span>
                    </Link>
                    <div className="relative h-8" style={{ width }}>
                      <div
                        role={canEdit ? "slider" : undefined}
                        aria-label={`${t.label} ${t.title}: ${toDay(s)} a ${toDay(en)}`}
                        aria-valuetext={`${toDay(s)} a ${toDay(en)}`}
                        onPointerDown={(e) => onDown(e, t, "move")}
                        onPointerMove={onMove}
                        onPointerUp={() => onUp(t)}
                        className={cn(
                          "group absolute top-1.5 flex h-5 items-center overflow-hidden rounded-md text-[10px] font-medium text-white shadow-sm",
                          canEdit && "cursor-grab active:cursor-grabbing",
                          t.status === "done" && "opacity-50",
                          late && "ring-2 ring-destructive",
                          d && "ring-2 ring-ring",
                        )}
                        style={{ left: x(s) + 2, width: Math.max(zoom - 4, x(en) - x(s) + zoom - 4), background: t.color }}
                        title={`${t.label} · ${t.title}\n${toDay(s)} → ${toDay(en)}${t.estimateHours ? ` · ${t.estimateHours} h` : ""}`}
                      >
                        {canEdit && <span onPointerDown={(e) => onDown(e, t, "start")} onPointerMove={onMove} onPointerUp={() => onUp(t)} className="absolute inset-y-0 left-0 w-2 cursor-ew-resize bg-black/0 group-hover:bg-black/20" />}
                        <span className="truncate px-2 drop-shadow-[0_1px_1px_rgba(0,0,0,.4)]">{zoom * ((en - s) / DAY + 1) > 60 ? t.title : ""}</span>
                        {canEdit && <span onPointerDown={(e) => onDown(e, t, "end")} onPointerMove={onMove} onPointerUp={() => onUp(t)} className="absolute inset-y-0 right-0 w-2 cursor-ew-resize bg-black/0 group-hover:bg-black/20" />}
                      </div>
                      {d && (
                        <span className="absolute -top-0.5 z-10 whitespace-nowrap rounded bg-popover px-1.5 py-0.5 text-[10px] shadow" style={{ left: x(s) + 2 }}>
                          {toDay(s)} → {toDay(en)}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
      {undated.length > 0 && (
        <details className="rounded-xl border border-border p-3 text-sm">
          <summary className="cursor-pointer text-xs text-muted-foreground">{undated.length} tareas abiertas sin fechas</summary>
          <ul className="mt-2 grid gap-1">
            {undated.map((t) => (
              <li key={t.id}>
                <Link href={t.href} className="flex gap-2 text-[13px] hover:underline">
                  <span className="font-mono text-[11px] text-muted-foreground">{t.label}</span>
                  {t.title}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
